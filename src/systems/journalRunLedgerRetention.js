/**
 * Retention for the run-authority ledger: which finished request records and spent
 * prepare tokens a settled-state write drops, and the payload that drops them inside the write's
 * own value tree, so pruning adds no server round trip.
 */
import { markForcedDeletion } from '../config/flags.js';

import { isCompanionRequest } from './journalRunLedger.js';

/** How long a settled request or a spent prepare token is kept after it finished. */
export const JOURNAL_RUN_REQUEST_RETENTION_MS = 24 * 60 * 60 * 1000;

/** The newest settled request records kept regardless of age. */
export const JOURNAL_RUN_REQUEST_RETENTION_COUNT = 200;

/** The newest reconciliation entries kept. */
export const JOURNAL_RUN_RECONCILIATION_RETENTION_COUNT = 50;

/**
 * How long a requester still accepts a reply after it stopped waiting, and so the youngest a
 * settled record beyond the retained count may be when it is dropped.
 */
export const JOURNAL_RUN_LATE_REPLY_WINDOW_MS = 120_000;

const SPENT_TOKEN_STATUSES = new Set(['consumed', 'released']);

/** Whether `markForcedDeletion` would address `key`; a refused key is never pruned. */
function isDeletableKey(key) {
  try {
    return markForcedDeletion({}, key) !== null;
  } catch {
    return false;
  }
}

/**
 * When a request finished for retention: a settled one at `settledAt`, and a companion operation's
 * `reconciled` one at `reconciledAt`, so automatic releases do not grow the ledger. A Journal
 * run's `reconciled` request, and every other status, is kept.
 */
function finishedAt(id, record) {
  if (record?.status === 'settled') return Number(record.settledAt);
  return record?.status === 'reconciled' && isCompanionRequest(record, id)
    ? Number(record.reconciledAt)
    : NaN;
}

function prunableRequests(requests, nowMs, keepRequestId) {
  const settled = Object.entries(requests ?? {})
    .map(([id, record]) => [id, finishedAt(id, record)])
    .filter(([, settledAt]) => Number.isFinite(settledAt))
    .sort(([, left], [, right]) => right - left);
  return settled
    .filter(([, settledAt], rank) => {
      const age = nowMs - settledAt;
      if (age > JOURNAL_RUN_REQUEST_RETENTION_MS) return true;
      return rank >= JOURNAL_RUN_REQUEST_RETENTION_COUNT && age > JOURNAL_RUN_LATE_REPLY_WINDOW_MS;
    })
    .map(([id]) => id)
    .filter((id) => id !== keepRequestId && isDeletableKey(id));
}

function prunableTokens(tokens, nowMs) {
  return Object.entries(tokens ?? {})
    .filter(([, record]) => {
      if (!SPENT_TOKEN_STATUSES.has(record?.status)) return false;
      const expiresAt = Number(record.expiresAt);
      return Number.isFinite(expiresAt) && nowMs - expiresAt > JOURNAL_RUN_REQUEST_RETENTION_MS;
    })
    .map(([token]) => token)
    .filter(isDeletableKey);
}

/**
 * The retention plan for a normalized ledger `state` at `nowMs`, never naming `keepRequestId`.
 * `reconciliations` is the trimmed array to write, or `null` when nothing is trimmed.
 * @returns {{requests: string[], prepareTokens: string[], reconciliations: ?Array}}
 */
export function pruneJournalRunAuthorityState(state, nowMs, { keepRequestId = null } = {}) {
  const reconciliations = Array.isArray(state?.reconciliations) ? state.reconciliations : [];
  return {
    requests: prunableRequests(state?.requests, nowMs, keepRequestId),
    prepareTokens: prunableTokens(state?.prepareTokens, nowMs),
    reconciliations:
      reconciliations.length > JOURNAL_RUN_RECONCILIATION_RETENTION_COUNT
        ? reconciliations.slice(-JOURNAL_RUN_RECONCILIATION_RETENTION_COUNT)
        : null,
  };
}

/** Removes a plan's keys from the in-memory `state` and trims its reconciliations. */
export function applyJournalRunRetention(state, plan) {
  for (const id of plan.requests) delete state.requests[id];
  for (const token of plan.prepareTokens) delete state.prepareTokens[token];
  if (plan.reconciliations) state.reconciliations = plan.reconciliations;
}

function markStoredDeletions(node, stored, keys) {
  if (!node || !stored || typeof stored !== 'object') return;
  for (const key of keys ?? []) {
    if (!Object.hasOwn(stored, key) || Object.hasOwn(node, key) || !isDeletableKey(key)) continue;
    markForcedDeletion(node, key);
  }
}

/**
 * A clone of `state` to write over `stored`, the flag of the entry actually written, carrying a
 * forced deletion for each planned key `stored` holds. Marked after the clone, which would destroy
 * a V14 operator; a deletion under a parent `stored` lacks would write that parent as `{}`.
 */
export function retainedStatePayload(state, stored, plan = null) {
  const payload = structuredClone(state);
  if (!plan) return payload;
  markStoredDeletions(payload.requests, stored?.requests, plan.requests);
  markStoredDeletions(payload.prepareTokens, stored?.prepareTokens, plan.prepareTokens);
  return payload;
}

/**
 * The state payload one write sends: `retainedStatePayload`, carrying `reconciliations` only when
 * the plan names them, so a write that did not change them cannot replace another GM's entries.
 */
export function ledgerStatePayload(state, stored, plan = null) {
  const payload = retainedStatePayload(state, stored, plan);
  if (!plan?.reconciliations) delete payload.reconciliations;
  return payload;
}

/** The plan of a write that added to `reconciliations`, as a reconciliation does, and no more. */
export function reconciliationsWritten(state) {
  return { requests: [], prepareTokens: [], reconciliations: state.reconciliations };
}
