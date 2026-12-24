/**
 * The companion operation recovery pass. On the elected GM's browser it reads this browser's copy
 * of the Run Authority ledger for actionable operations, then takes each under its own claim:
 * it rereads the record, settles a subwrite left `applying` from its kind's probe, and continues
 * the record as an equal resubmission would. It releases no claim.
 */
import { isPlainObject } from '../utils/scalars.js';

import { isExecutableCompanionRecord } from './companionOperationRecord.js';
import { listCompanionOperationPages } from './companionOperationStore.js';

/** The most actionable operations one pass takes; the rest wait for the next trigger. */
export const COMPANION_RECOVERY_PASS_MAX = 16;

const ACTIONABLE_STATES = new Set(['accepted', 'pending', 'reviewRequired']);

/** Never a replay reason: only `macroThrew` replays, so an unproven subwrite waits for review. */
const UNPROVEN = Object.freeze({ reason: 'recoveryUnproven', detail: null });

/**
 * The tail after an acceptance or a recovery settle: prove the claim, reread the stored record,
 * and invoke `executor` only for a record `isExecutableCompanionRecord` admits, with the claim
 * proven again. `observed` is the answer this extends; a throw retains the claim.
 */
export async function continueStoredRecord({ store, operationId, heldClaim, executor, observed }) {
  if (!(await heldClaim.claimStillHeld())) {
    return { ...observed, continued: false, reason: 'claim-lost' };
  }
  const stored = await store.read(operationId);
  if (stored.status !== 'found') {
    return { ...observed, continued: false, reason: 'record-unavailable' };
  }
  const current = { ...observed, record: stored.record };
  if (!isExecutableCompanionRecord(stored.record)) return { ...current, continued: false };
  if (!(await heldClaim.claimStillHeld())) {
    return { ...current, continued: false, reason: 'claim-lost' };
  }
  if (typeof executor !== 'function') return { ...current, continued: false };
  let ran;
  try {
    ran = await executor({ record: structuredClone(stored.record), heldClaim });
  } catch (error) {
    // Whatever the executor had begun is uncertain, so the claim is retained for reconciliation.
    return {
      ...current,
      continued: true,
      reason: 'executor-failed',
      message: error?.message ?? String(error),
      recoveryRequired: true,
    };
  }
  const after = await store.read(operationId);
  const settled = {
    ...current,
    record: after.status === 'found' ? after.record : current.record,
    continued: true,
  };
  // A claim lost after an intent was recorded leaves a write that may still land elsewhere.
  if (ran?.recoveryRequired === true) {
    return { ...settled, reason: ran.reason ?? 'claim-lost', recoveryRequired: true };
  }
  return settled;
}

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

const byAge = (left, right) =>
  left.updatedAt - right.updatedAt || (left.operationId < right.operationId ? -1 : 1);

/** The probe's receipt when it proves the subwrite applied, else `null`: a throw proves nothing. */
async function provenReceipt(executor, record, where) {
  try {
    const answer = await executor?.probe?.({ record: structuredClone(record), ...where });
    return answer?.status === 'applied' && isPlainObject(answer.receipt) ? answer.receipt : null;
  } catch {
    return null;
  }
}

/** Settle the subwrite at `where`, persisting only under a claim proven after the probe. */
async function settleApplying({ store, heldClaim, executor, record, where }) {
  const receipt = await provenReceipt(executor, record, where);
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

async function recoverOperation({ operationId, heldClaim, createStore, clock, executor }) {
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
  const observed = { status: 'recovered', operationId, record };
  const ran = await continueStoredRecord({ store, operationId, heldClaim, executor, observed });
  const { record: after, ...rest } = ran;
  return recovered(operationId, {
    ...rest,
    settled,
    replayed: replayCount(after) > replayCount(record),
  });
}

/** One operation under its own claim; an unexpected throw retains the claim, as a run's does. */
async function recoverUnderClaim(args) {
  try {
    return await recoverOperation(args);
  } catch {
    return recovered(args.operationId, { reason: 'recovery-failed', recoveryRequired: true });
  }
}

function report(status, fields = {}) {
  const empty = { released: [], operations: [], invalidStored: [], replayed: [], more: false };
  return { status, ...empty, ...fields };
}

const memoKey = ({ operationId, revision }) => `${operationId}:${revision}`;

/** This browser's local work: invalid and in-flight records to report, and those to attempt. */
function findWork(readLocalLedger, attempted) {
  let pages;
  try {
    pages = listCompanionOperationPages(readLocalLedger?.() ?? null);
  } catch {
    pages = [];
  }
  const records = pages.map(({ record }) => record).filter(Boolean);
  const inFlight = records.filter(
    (record) => ACTIONABLE_STATES.has(record.state) && inFlightWithoutEvidence(record)
  );
  return {
    invalidStored: pages.filter(({ record }) => !record).map(({ operationId }) => operationId),
    inFlight: inFlight.map(({ operationId }) => operationId),
    candidates: records
      .filter((record) => !attempted.has(memoKey(record)) && actionable(record))
      .sort(byAge),
  };
}

/** One warning per pass that needs a GM; invalid or in-flight records are named once each. */
function warnOnce({ warned, warn }, result, work) {
  const unwarned = [...work.invalidStored, ...work.inFlight].filter((id) => !warned.has(id));
  const unproven = result.operations.some(({ settled }) => settled === 'uncertain');
  if (unwarned.length === 0 && !unproven && result.replayed.length === 0 && !result.more) return;
  for (const id of unwarned) warned.add(id);
  warn('Fabricate | Companion operation recovery needs a GM', {
    ...result,
    inFlight: work.inFlight,
  });
}

/**
 * Create the pass, `recover() => Promise<report>`, for one browser. `readLocalLedger` answers this
 * browser's copy of the ledger with no server call; `isElected` reads Foundry's `activeGM`.
 * A trigger during a pass marks one rerun, and each (operation, revision) is attempted once per
 * session, so a pass that makes no progress ends.
 */
export function createCompanionOperationRecovery({
  authority,
  createStore,
  clock,
  executor,
  randomId,
  sessionId,
  readLocalLedger,
  isElected,
  currentUserId,
  warn = (...args) => console.warn(...args),
}) {
  const attempted = new Set();
  const warned = new Set();
  let busy = false;
  let rerun = false;

  async function runOne({ operationId }) {
    const request = { requestId: randomId(), operationId, senderId: currentUserId(), sessionId };
    try {
      return await authority.run(request, ({ heldClaim } = {}) =>
        recoverUnderClaim({ operationId, heldClaim, createStore, clock, executor })
      );
    } catch {
      return { success: false, reason: 'authority-failed' };
    }
  }

  async function pass() {
    const work = findWork(readLocalLedger, attempted);
    const more = work.candidates.length > COMPANION_RECOVERY_PASS_MAX;
    const result = report('idle', { invalidStored: work.invalidStored, more });
    for (const record of work.candidates.slice(0, COMPANION_RECOVERY_PASS_MAX)) {
      const answer = await runOne(record);
      // A refused run wrote nothing, so nothing is remembered and the pass ends.
      if (answer?.status !== 'recovered') {
        Object.assign(result, { status: 'blocked', reason: answer?.reason ?? null });
        break;
      }
      attempted.add(memoKey(record));
      result.status = 'recovered';
      result.operations.push(answer);
      if (answer.replayed) result.replayed.push(answer.operationId);
    }
    warnOnce({ warned, warn }, result, work);
    return result;
  }

  async function drain() {
    try {
      rerun = false;
      const result = await pass();
      while (rerun && isElected()) {
        rerun = false;
        await pass();
      }
      return result;
    } finally {
      busy = false;
    }
  }

  return function recover() {
    if (!isElected()) return Promise.resolve(report('skipped'));
    if (busy) {
      rerun = true;
      return Promise.resolve(report('deferred'));
    }
    busy = true;
    return drain();
  };
}
