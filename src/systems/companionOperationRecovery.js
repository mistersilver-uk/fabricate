/**
 * The companion operation recovery pass. On the elected GM's browser it reads this browser's copy
 * of the Run Authority ledger for a releasable claim and actionable operations. It first releases
 * a companion operation's claim whose run returned `recoveryRequired`, then takes each operation
 * under its own claim: it rereads the record, settles a subwrite left `applying` from its kind's
 * probe, and continues the record as an equal resubmission would. A record waiting for a consumer
 * effect handler this browser has not registered is only listed, under no claim.
 */
import { isPlainObject } from '../utils/scalars.js';

import { companionReleaseReason } from './companionOperationContract.js';
import {
  hasReplayableCompanionMacro,
  isExecutableCompanionRecord,
} from './companionOperationRecord.js';
import { listCompanionOperationPages } from './companionOperationStore.js';
import {
  AUTHORITY_STATE_FLAG,
  JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS,
  JOURNAL_RUN_CLAIM_PAGE_ID,
} from './journalRunAuthority.js';
import { isCompanionRelease } from './journalRunLedger.js';

/** The most actionable operations one pass takes; the rest wait for the next trigger. */
export const COMPANION_RECOVERY_PASS_MAX = 16;

const ACTIONABLE_STATES = new Set(['accepted', 'pending', 'reviewRequired']);

/** Reads that went unanswered: nothing is remembered, and the pass ends as for a refused run. */
const UNREAD = new Set(['unavailable', 'record-unavailable', 'store-unavailable']);

/** Release refusals after which that claim id is not tried again: each wrote, or never will. */
const SPENT_RELEASES = new Set(['claim-mismatch', 'invalid-disposition', 'claim-release-failed']);

/** Never a replay reason: only a thrown macro or handler replays, so this waits for review. */
const UNPROVEN = Object.freeze({ reason: 'recoveryUnproven', detail: null });

function inFlightWithoutEvidence(record) {
  return record.effectStates.some(({ phase, evidence }) => phase === 'applying' && !evidence);
}

/** The one subwrite left `applying`, as `{ effectId, subwriteId }`, or `null`. */
function applyingSubwrite(record) {
  for (const { effectId, phase, evidence } of record.effectStates) {
    const subwrite = phase === 'applying' ? evidence?.subwrites.find(isApplying) : null;
    if (subwrite) return { effectId, subwriteId: subwrite.subwriteId };
  }
  return null;
}

const isApplying = ({ phase }) => phase === 'applying';

function actionable(record) {
  if (!ACTIONABLE_STATES.has(record.state) || inFlightWithoutEvidence(record)) return false;
  return applyingSubwrite(record) !== null || isExecutableCompanionRecord(record);
}

function replayCount(record) {
  const subwrites = record.effectStates.flatMap(({ evidence }) => evidence?.subwrites ?? []);
  return subwrites.reduce((count, { replays }) => count + replays.length, 0);
}

/** Work never started first, so stuck older records cannot hold it back; then oldest first. */
const started = ({ state }) => (state === 'accepted' ? 0 : 1);
const byAge = (left, right) =>
  started(left) - started(right) ||
  left.updatedAt - right.updatedAt ||
  (left.operationId < right.operationId ? -1 : 1);

/** The probe's receipt when it proves the subwrite applied, else `null`: a throw proves nothing. */
async function provenReceipt(executor, record, where) {
  try {
    const answer = await executor?.probe?.({ record: structuredClone(record), ...where });
    if (answer?.status === 'awaitingHandler') return { waiting: true };
    const applied = answer?.status === 'applied' && isPlainObject(answer.receipt);
    return { receipt: applied ? answer.receipt : null };
  } catch {
    return { receipt: null };
  }
}

/** Settle the subwrite at `where`, persisting only under a claim proven after the probe. */
async function settleApplying({ store, heldClaim, executor, record, where }) {
  const { waiting, receipt } = await provenReceipt(executor, record, where);
  // No handler here can prove it, so it stays applying, with nothing written.
  if (waiting) return { stop: 'awaitingHandler' };
  if (!(await heldClaim.claimStillHeld())) return { stop: 'claim-lost' };
  const change = receipt
    ? { type: 'applied', receipt }
    : { type: 'uncertain', failure: { ...UNPROVEN } };
  const answer = await store.transitionEffect(record.operationId, {
    ...where,
    expectedRevision: record.revision,
    change,
  });
  if (answer.status !== 'updated') return { stop: 'settle-unrecorded' };
  return { settled: change.type, record: answer.record };
}

/** The answer of an operation run under its claim; it carries no record. */
function recovered(operationId, fields) {
  const base = { settled: null, replayed: false, continued: false, reason: null };
  return { status: 'recovered', operationId, ...base, ...fields };
}

async function recoverOperation(args) {
  const { operationId, heldClaim, createStore, clock, executor, continueAccepted } = args;
  if (!heldClaim) return recovered(operationId, { reason: 'claim-context-unavailable' });
  let store;
  try {
    const { ledger, readAuthoritativeLedger } = heldClaim;
    store = createStore({ ledger, readAuthoritativeLedger, clock });
  } catch {
    return recovered(operationId, { reason: 'store-unavailable' });
  }
  const stored = await store.read(operationId);
  if (stored.status !== 'found') return recovered(operationId, { reason: stored.status });
  if (inFlightWithoutEvidence(stored.record)) return recovered(operationId, { reason: 'inFlight' });
  let { record } = stored;
  let settled = null;
  const where = applyingSubwrite(record);
  if (where) {
    const outcome = await settleApplying({ store, heldClaim, executor, record, where });
    if (outcome.stop) return recovered(operationId, { reason: outcome.stop });
    ({ settled, record } = outcome);
  }
  let stop = null;
  const run = executor && (async (args) => ((stop = await executor(args)), stop));
  const accepted = { status: 'recovered', record };
  const ran = await continueAccepted({ store, operationId, accepted, heldClaim, run });
  const { record: after, ...rest } = ran;
  return recovered(operationId, {
    ...rest,
    reason: rest.reason ?? (stop?.status === 'stopped' ? stop.reason : null),
    continued: rest.recoveryRequired === true || after.revision !== record.revision,
    settled,
    replayed: replayCount(after) > replayCount(record),
  });
}

/**
 * One operation under its own claim. An unexpected throw releases the claim, as an acceptance's
 * does: the stored record, not the claim, keeps any uncertainty.
 */
async function recoverUnderClaim(args) {
  try {
    return await recoverOperation(args);
  } catch {
    return recovered(args.operationId, { reason: 'recovery-failed' });
  }
}

function report(status, fields = {}) {
  const lists = {
    released: [],
    operations: [],
    invalidStored: [],
    replayed: [],
    stuck: [],
    awaitingHandler: [],
  };
  return { status, ...lists, more: false, refusedRelease: null, ...fields };
}

const pick = ({ operationId, reason }) => ({ operationId, reason });
const memoKey = ({ operationId, revision }) => `${operationId}:${revision}`;

/**
 * The claim this browser's copy shows retained for a companion operation, which a pass may
 * release, as `{ claimId, requestId, operationId }`, or `null`.
 */
function releasableClaim(ledger) {
  const page = ledger?.pages?.get?.(JOURNAL_RUN_CLAIM_PAGE_ID);
  if (!page) return null;
  const flag = (key) => page.getFlag?.('fabricate', key) ?? null;
  const claim = { claimId: flag('journalRunClaimId'), requestId: flag('journalRunRequestId') };
  const state = ledger.getFlag?.('fabricate', AUTHORITY_STATE_FLAG);
  if (!isCompanionRelease(claim, state)) return null;
  return { ...claim, operationId: state.requests[claim.requestId].operationId };
}

/** Whether the first effect not yet applied or waived is a consumer effect with no handler here. */
function awaitsHandler(record, unregistered) {
  const first = record.effectStates.find(({ phase }) => phase !== 'applied' && phase !== 'waived');
  const due = first?.phase === 'reviewRequired' && hasReplayableCompanionMacro(record);
  if (first?.phase !== 'pending' && first?.phase !== 'applying' && !due) return false;
  try {
    return unregistered(structuredClone(record))?.includes(first.effectId) === true;
  } catch {
    return false;
  }
}

/**
 * This browser's local work: a claim to release, invalid, in-flight and waiting records to report,
 * and the records to attempt. Nothing in `memo` is work.
 */
function findWork({ readLocalLedger, unregistered }, memo) {
  let pages;
  let release = null;
  try {
    const ledger = readLocalLedger?.() ?? null;
    pages = listCompanionOperationPages(ledger);
    release = releasableClaim(ledger);
  } catch {
    pages = [];
  }
  const records = pages.map(({ record }) => record).filter(Boolean);
  const inFlight = records.filter(
    (record) => ACTIONABLE_STATES.has(record.state) && inFlightWithoutEvidence(record)
  );
  const waiting = records.filter(
    (record) => ACTIONABLE_STATES.has(record.state) && awaitsHandler(record, unregistered)
  );
  return {
    release: release && !memo.claims.has(release.claimId) ? release : null,
    invalidStored: pages.filter(({ record }) => !record).map(({ operationId }) => operationId),
    inFlight: inFlight.map(({ operationId }) => operationId),
    awaitingHandler: waiting.map(({ operationId }) => operationId),
    candidates: records
      .filter(
        (record) =>
          !waiting.includes(record) && !memo.revisions.has(memoKey(record)) && actionable(record)
      )
      .sort(byAge),
  };
}

/** One warning per pass that needs a GM; invalid or in-flight records are named once each. */
function warnOnce({ warned, warn }, result, work) {
  const unwarned = [...work.invalidStored, ...work.inFlight].filter((id) => !warned.has(id));
  const unproven = result.operations.some(({ settled }) => settled === 'uncertain');
  const noted =
    result.replayed.length > 0 || result.stuck.length > 0 || result.more || result.refusedRelease;
  if (unwarned.length === 0 && !unproven && !noted) return;
  for (const id of unwarned) warned.add(id);
  warn('Fabricate | Companion operation recovery needs a GM', {
    ...result,
    inFlight: work.inFlight,
  });
}

/**
 * One wake-up for the claim a release found live in another browser's hands: a check once a whole
 * live window has passed, cleared when that claim is gone or the election is lost.
 */
function createWaker() {
  let pending = null;
  const stop = () => {
    pending?.cancel();
    pending = null;
  };
  const arm = (claimId, check) => {
    if (pending?.claimId === claimId) return;
    stop();
    const timer = setTimeout(() => {
      pending = null;
      void check().catch(() => null);
    }, JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    timer?.unref?.();
    pending = { claimId, cancel: () => clearTimeout(timer) };
  };
  return { stop, arm, keep: (claimId) => pending?.claimId === claimId || stop() };
}

/**
 * Release the claim `work` names, if any, through the GM's reconciliation step marked as this
 * pass's, noting it in `result`; answers whether the pass may go on. A refusal before any write
 * leaves the claim id unremembered, so a later check retries it, and a live claim another browser
 * issued arms the wake-up; one that wrote, or never will succeed, is not tried again.
 */
async function releaseInto({ authority, memo, waker, recover }, work, result) {
  if (!work.release) return true;
  const { claimId } = work.release;
  let answer;
  try {
    const disposition = { claimId, disposition: 'reconciled' };
    answer = await authority.reconcile(disposition, { origin: 'companionRecovery' });
  } catch {
    answer = { success: false, reason: 'authority-failed' };
  }
  if (answer?.success === true || SPENT_RELEASES.has(answer?.reason)) memo.claims.add(claimId);
  if (answer?.success === true && !answer.alreadyReleased) {
    Object.assign(result, { status: 'recovered', released: [claimId] });
  }
  if (answer?.success === true) return true;
  if (answer?.reason === 'claim-held') waker.arm(claimId, recover);
  const refusedRelease = { claimId, reason: answer?.reason ?? null };
  Object.assign(result, { status: 'blocked', reason: refusedRelease.reason, refusedRelease });
  return false;
}

/** One operation in its own `authority.run`; a throw there ends the pass, remembering nothing. */
async function runUnderClaim(deps, operationId) {
  const { authority, randomId, currentUserId, sessionId, ...claimed } = deps;
  const request = { requestId: randomId(), operationId, senderId: currentUserId(), sessionId };
  try {
    return await authority.run(request, ({ heldClaim } = {}) =>
      recoverUnderClaim({ operationId, heldClaim, ...claimed })
    );
  } catch {
    return { success: false, reason: 'authority-failed' };
  }
}

function openTurn() {
  let finish;
  const done = new Promise((resolve) => (finish = resolve));
  return { done, finish: (next) => finish(next) };
}

/** Remember an attempt; one whose claim was retained is tried once more, after its release. */
function remember(memo, record, answer) {
  const key = memoKey(record);
  if (answer.recoveryRequired === true && !memo.retried.has(key)) memo.retried.add(key);
  else memo.revisions.add(key);
}

/**
 * One browser's passes, with what they remember: each claim id and (operation, revision) is
 * attempted once without progress until `forget()`, and the last refused release is kept with
 * its claim and operation until a release succeeds, reported only while that claim is retained.
 */
function createRecoveryPass(deps) {
  const { authority, readLocalLedger, warn, runOne, recover, onRetained } = deps;
  const unregistered = deps.unregistered ?? (() => []);
  const memo = { revisions: new Set(), claims: new Set(), retried: new Set() };
  const warned = new Set();
  const waker = createWaker();
  let refused = null;

  async function pass() {
    const work = findWork({ readLocalLedger, unregistered }, memo);
    waker.keep(work.release?.claimId);
    const more = work.candidates.length > COMPANION_RECOVERY_PASS_MAX;
    const { invalidStored, awaitingHandler } = work;
    const result = report('idle', { invalidStored, awaitingHandler, more });
    const going = await releaseInto({ authority, memo, waker, recover }, work, result);
    if (work.release) {
      const { claimId, operationId } = work.release;
      refused = going ? null : { claimId, operationId, reason: result.reason };
    }
    for (const record of going ? work.candidates.slice(0, COMPANION_RECOVERY_PASS_MAX) : []) {
      const answer = await runOne(record);
      // A refused run or an unanswered read wrote nothing, so nothing is remembered and it ends.
      if (answer?.status !== 'recovered' || UNREAD.has(answer.reason)) {
        Object.assign(result, { status: 'blocked', reason: answer?.reason ?? null });
        break;
      }
      // A run that waits for a handler is tried again once one registers.
      const waits = answer.reason === 'awaitingHandler';
      if (!waits) remember(memo, record, answer);
      result.status = 'recovered';
      result.operations.push(answer);
      if (answer.replayed) result.replayed.push(answer.operationId);
      if (!answer.settled && !answer.continued && !waits) result.stuck.push(pick(answer));
      // Its claim was retained, so nothing else can run: the rerun releases it first.
      if (answer.recoveryRequired === true) {
        onRetained();
        break;
      }
    }
    warnOnce({ warned, warn }, result, work);
    return result;
  }

  /**
   * `{ retained, refusedRelease }`, fresh each call: the operation this browser's copy shows a
   * claim retained for, and the last refused release while that same claim is still retained,
   * its reason public (`companionReleaseReason`).
   */
  function status(ledger) {
    let claim;
    try {
      claim = releasableClaim(ledger ?? readLocalLedger?.());
    } catch {
      claim = null;
    }
    const still = refused !== null && refused.claimId === claim?.claimId;
    const refusedRelease = still
      ? { operationId: refused.operationId, reason: companionReleaseReason(refused.reason) }
      : null;
    return { retained: claim?.operationId ?? null, refusedRelease };
  }

  const forget = () => {
    for (const seen of Object.values(memo)) seen.clear();
  };
  return { pass, status, forget, stopWaking: () => waker.stop() };
}

/**
 * Create the pass, `recover() => Promise<report>`, for one browser. `readLocalLedger` answers this
 * browser's copy of the ledger with no server call; `isElected` reads Foundry's `activeGM`.
 * A trigger during a pass, or during a task run through `recover.during` (this browser's own
 * submission), marks one rerun after that turn. Each claim id and (operation, revision) is
 * attempted once without progress per election this browser holds, so a pass that makes no
 * progress ends; gaining the election, judged against the last check, starts afresh.
 * `recover.status(ledger?)` reads, with no I/O, what `createRecoveryPass` answers as `status`.
 */
export function createCompanionOperationRecovery({
  authority,
  createStore,
  clock,
  executor,
  continueAccepted,
  randomId,
  sessionId,
  readLocalLedger,
  isElected,
  currentUserId,
  warn = (...args) => console.warn(...args),
}) {
  let busy = false;
  let rerun = false;
  let own = 0;
  let wasElected = false;
  let draining = Promise.resolve();
  let ownTurn = null;

  const runDeps = { authority, randomId, currentUserId, sessionId, createStore, clock, executor };
  const runOne = ({ operationId }) => runUnderClaim({ ...runDeps, continueAccepted }, operationId);
  const onRetained = () => {
    rerun = true;
  };
  const passes = createRecoveryPass({
    authority,
    readLocalLedger,
    warn,
    runOne,
    recover,
    onRetained,
    unregistered: (record) => executor?.unregistered?.(record) ?? [],
  });

  async function drain() {
    try {
      rerun = false;
      const result = await passes.pass();
      while (rerun && isElected()) {
        rerun = false;
        await passes.pass();
      }
      return result;
    } finally {
      busy = false;
    }
  }

  function recover() {
    const elected = isElected();
    if (elected && !wasElected) passes.forget();
    wasElected = elected;
    if (!elected) passes.stopWaking();
    if (!elected) return Promise.resolve(report('skipped'));
    if (busy || own > 0) {
      // Marks the one rerun, and answers once the turn that runs it has ended.
      rerun = true;
      const deferred = () => report('deferred');
      return (busy ? draining : ownTurn.done).then(deferred, deferred);
    }
    busy = true;
    draining = drain();
    return draining;
  }

  /** Run `task`, this browser's own submission, holding every check until it ends. */
  recover.during = async (task) => {
    if (++own === 1) ownTurn = openTurn();
    try {
      return await task();
    } finally {
      if (--own === 0) ownTurn.finish((rerun && !busy ? recover() : draining).catch(() => null));
    }
  };
  recover.status = passes.status;
  return recover;
}
