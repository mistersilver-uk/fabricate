/**
 * What a scenario asserts against: the server's copy of the Run Authority ledgers, read through
 * Foundry's database read on B's socket, the effect-marker changes counted at B's socket, the
 * writes a browser sent in a window, the rules that close a "did not happen" window, and the
 * submissions each page holds.
 */

import { JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS } from '../../src/systems/journalRunAuthority.js';
import {
  CLAIM_PAGE_ID,
  LEDGER_STATE_FLAG_KEY,
  RECORD_FLAG_KEY,
  markersOf,
  withDeadline,
} from '../lib/foundryWireGate.js';

/** The check cannot say whether the product is right: an infrastructure problem, exit 2. */
export class CannotCheck extends Error {
  constructor(message) {
    super(message);
    this.name = 'CannotCheck';
  }
}

/** How often a page-held submission is read while it is pending. */
const SUBMISSION_POLL_MS = 500;

/** The live window plus the margin a "nothing changed by itself" check waits out. */
export const LIVE_WINDOW_WITH_MARGIN_MS = JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 15_000;

const LEDGER_FLAG = 'journalRunAuthorityLedger';

/** One ledger's source as a view: its claim, request statuses and operation records. */
export function ledgerView(source) {
  const pages = source.pages ?? [];
  const claimPage = pages.find((page) => page._id === CLAIM_PAGE_ID) ?? null;
  const flags = claimPage?.flags?.fabricate ?? {};
  const state = source.flags?.fabricate?.[LEDGER_STATE_FLAG_KEY] ?? {};
  const requests = Object.fromEntries(
    Object.entries(state.requests ?? {}).map(([id, request]) => [
      id,
      { status: request?.status ?? null, operationId: request?.operationId ?? null },
    ])
  );
  const operations = Object.fromEntries(
    pages
      .filter((page) => page._id !== CLAIM_PAGE_ID && page.flags?.fabricate?.[RECORD_FLAG_KEY])
      .map((page) => [page._id, page.flags.fabricate[RECORD_FLAG_KEY]])
  );
  return {
    id: source._id,
    claim: claimPage
      ? { claimId: flags.journalRunClaimId ?? null, requestId: flags.journalRunRequestId ?? null }
      : null,
    requests,
    operations,
  };
}

/** The server's copy of every Run Authority ledger, read on `session`'s socket, never a cache. */
export async function readServerLedgers(session) {
  const sources = await session.page.evaluate(async (flag) => {
    const entries = await CONFIG.DatabaseBackend.get(globalThis.JournalEntry, { query: {} });
    return entries
      .filter((entry) => entry.flags?.fabricate?.[flag] === true)
      .map((entry) => entry.toObject());
  }, LEDGER_FLAG);
  return sources.map((source) => ledgerView(source));
}

/** The one ledger, or a thrown infrastructure problem when there is not exactly one. */
export async function readTheLedger(session) {
  const ledgers = await readServerLedgers(session);
  if (ledgers.length !== 1)
    throw new Error(`expected one Run Authority ledger, found ${ledgers.length}`);
  return ledgers[0];
}

/** Whether the server shows no claim and no `processing` request: the reset's clean state. */
export function ledgerIsIdle(ledger) {
  if (!ledger) return true;
  return !ledger.claim && Object.values(ledger.requests).every((r) => r.status !== 'processing');
}

const carriesMarkerOf = (operationId) => (entry) =>
  markersOf(entry).some((marker) => marker.operationId === operationId);

/** The documents a frame changed as the observer saw them: a broadcast's, or its own write's. */
function changedDocuments(entry) {
  const { frame } = entry;
  if (entry.direction === 'in' && frame.kind === 'broadcast') return frame.entries;
  if (frame.kind !== 'ack' || frame.error || entry.request?.frame.kind !== 'write') return [];
  return entry.request.frame.entries;
}

/**
 * The effect-marker changes for `operationId` seen at the observer's wire from `from`, one per
 * changed document: broadcasts of other browsers' writes, and the observer's own writes, which
 * reach it as acknowledgements. Two documents in one frame are two changes.
 */
export function markerChanges(wire, { operationId, from = 0 }) {
  const carries = carriesMarkerOf(operationId);
  return wire
    .select(() => true, from)
    .flatMap((entry) =>
      changedDocuments(entry)
        .filter((document) => carries(document))
        .map((document) => ({ seq: entry.seq, document }))
    );
}

/** A problem when the marker for `operationId` did not change exactly `expected` times. */
export function markerCountProblem(wire, { operationId, from, expected = 1 }) {
  const count = markerChanges(wire, { operationId, from }).length;
  return count === expected
    ? null
    : `the effect marker of ${operationId} changed ${count} times at the observer, not ${expected}`;
}

/**
 * The writes a browser sent from `from` that touch an operation record or one of `targets`
 * (document uuids an effect writes to, or their parents).
 */
export function writesTouching(wire, { from = 0, operationIds = [], targets = [] }) {
  return wire.select((entry) => {
    const { frame } = entry;
    if (entry.direction !== 'out' || frame.kind !== 'write') return false;
    if (frame.flagKeys.includes(RECORD_FLAG_KEY)) return true;
    if (
      frame.documentType === 'JournalEntryPage' &&
      frame.ids.some((id) => operationIds.includes(id))
    ) {
      return true;
    }
    return targets.includes(frame.parentUuid) || frame.ids.some((id) => targets.includes(id));
  }, from);
}

/**
 * Which pages a "did not happen" window still needs: a forced recovery pass on every GM page
 * whose own submission settled, the hung ones left out and recorded, and the live window when a
 * claim was live.
 */
export function windowPlan({ submissions, gmLabels, claimWasLive }) {
  const hung = submissions.filter((s) => s.state === 'hung').map((s) => s.label);
  return {
    passOn: gmLabels.filter((label) => !hung.includes(label)),
    hung,
    waitLiveWindowMs: claimWasLive ? LIVE_WINDOW_WITH_MARGIN_MS : 0,
  };
}

/** Wait for each submission, declaring one hung when it has not settled by `hungAfterMs`. */
export async function settleSubmissions(submissions, hungAfterMs) {
  return Promise.all(
    submissions.map(async ({ label, promise }) => {
      try {
        const answer = await withDeadline(promise, hungAfterMs, { what: `${label}'s submission` });
        return { label, state: 'settled', answer };
      } catch (error) {
        if (error?.name === 'BarrierTimeout') return { label, state: 'hung', answer: null };
        return { label, state: 'settled', answer: { thrown: String(error?.message ?? error) } };
      }
    })
  );
}

/**
 * One recovery pass on a GM page, awaited to its end, through the module's internal recovery
 * entry. Answers the pass's status; a page without that entry, or a pass that answers nothing,
 * cannot close a window, so it is a `CannotCheck`.
 */
export async function forceRecoveryPass(session) {
  const status = await session.page.evaluate(async () => {
    const recover = globalThis.game.fabricate.companionOperations?.recover;
    if (typeof recover !== 'function') return { missing: true };
    const report = await recover();
    return report?.status ?? null;
  });
  if (status?.missing) {
    throw new CannotCheck(`${session.label ?? 'a page'} has no recovery pass to run`);
  }
  if (typeof status !== 'string') {
    throw new CannotCheck(`the recovery pass on ${session.label ?? 'a page'} answered nothing`);
  }
  return status;
}

/** Close a "did not happen" window as `windowPlan` says; answers what it did, for the summary. */
export async function closeWindow({ submissions, sessions, claimWasLive, hungAfterMs, sleep }) {
  const settled = await settleSubmissions(submissions, hungAfterMs);
  const plan = windowPlan({ submissions: settled, gmLabels: Object.keys(sessions), claimWasLive });
  const passes = {};
  for (const label of plan.passOn) passes[label] = await forceRecoveryPass(sessions[label]);
  if (plan.waitLiveWindowMs > 0) await sleep(plan.waitLiveWindowMs);
  return { settled, hung: plan.hung, passes };
}

/** The page-held submission `operationId` on `page`, as `{ settled, answer }`, or `null`. */
export function heldSubmission(page, operationId) {
  return page.evaluate(
    (id) => Reflect.get(globalThis, '__operationsCheck')?.[id] ?? null,
    operationId
  );
}

/**
 * Submit from `page`, holding the call in the page so no pending page call spans a reconnect or
 * a closed page. Answers when it settles and never rejects: a page that closes, reloads or stops
 * answering settles it as `{ thrown }` or `{ lost: true }`.
 */
export async function submitFromPage(page, input, { pollMs = SUBMISSION_POLL_MS } = {}) {
  try {
    await page.evaluate((value) => {
      if (!Reflect.has(globalThis, '__operationsCheck')) {
        Reflect.set(globalThis, '__operationsCheck', {});
      }
      const entry = { settled: false, answer: null };
      Reflect.get(globalThis, '__operationsCheck')[value.operationId] = entry;
      Promise.resolve(game.fabricate.submitCompanionOperation(value)).then(
        (answer) => Object.assign(entry, { settled: true, answer }),
        (error) => Object.assign(entry, { settled: true, answer: { thrown: String(error) } })
      );
    }, input);
    for (;;) {
      const state = await heldSubmission(page, input.operationId);
      if (!state) return { lost: true };
      if (state.settled) return state.answer;
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
  } catch (error) {
    return { thrown: String(error?.message ?? error) };
  }
}
