/**
 * GM adjustments to characters' Session Supply (`recipes-and-steps` § Session Supply on Crafting
 * Sessions), routed as companion operations are: the elected GM's browser applies a request under
 * the shared Journal authority's claim, any other GM relays it over the module socket, and a
 * repeated `requestId` is answered from the ledger instead of being applied again.
 */
import { isWritableFlagKeySegment } from '../config/flags.js';
import { isPlainObject } from '../utils/scalars.js';

import { actorSupplyRead, adjustPatch } from './iterative/sessionSupply.js';
import { JOURNAL_RUN_COMMAND_TIMEOUT_MS } from './journalRunCommands.js';
import { requireDocumentAcknowledgment } from './runHistoryEvidence.js';

/** Request and reply discriminators on the module socket, distinct from runs and companions. */
export const SESSION_ADJUST_SOCKET_KIND = Object.freeze({
  REQUEST: 'fabricate.sessionAdjust.request',
  REPLY: 'fabricate.sessionAdjust.reply',
});

/** Claim contention a second browser of the elected GM answers with silence. */
const SILENT_ON = new Set(['claim-held', 'recovery-pending']);

const failure = (reason) => ({ success: false, reason });

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** The longest `requestId` accepted; it is a key of the ledger's `requests` map, one flag segment. */
const REQUEST_ID_LIMIT = 64;

const isRequestId = (value) => isWritableFlagKeySegment(value) && value.length <= REQUEST_ID_LIMIT;

function wellFormed({ systemId, requestId, sessionId, adjustments }) {
  return (
    [systemId, sessionId].every(isText) &&
    isRequestId(requestId) &&
    Array.isArray(adjustments) &&
    adjustments.length > 0 &&
    adjustments.every((row) => isPlainObject(row) && isText(row.actorId))
  );
}

/** Whether the stored `raw` already is `entry`; an absent entry never is, so a first write lands. */
const sameEntry = (raw, entry) =>
  isPlainObject(raw) &&
  raw.available === entry.available &&
  raw.accruedThrough === entry.accruedThrough;

/** One row's outcome; a throw answers `operation-failed` for this row alone. */
async function adjustRow({ actorId, delta }, { systemId, now, getActor, readPolicy }) {
  try {
    const actor = getActor(actorId);
    if (!actor) return { actorId, success: false, reason: 'actor-not-found' };
    const { raw, derived } = actorSupplyRead(actor, systemId);
    const patch = adjustPatch(raw, readPolicy(systemId), now, systemId, delta, derived);
    if (!patch.ok) return { actorId, success: false, reason: patch.reason };
    // Foundry resolves `undefined` for an empty diff, so a write that changes nothing is skipped.
    if (!sameEntry(raw, patch.entry)) {
      requireDocumentAcknowledgment(actor, await actor.update({ [patch.path]: patch.entry }));
    }
    return { actorId, success: true, available: patch.entry.available };
  } catch {
    return { actorId, success: false, reason: 'operation-failed' };
  }
}

/**
 * Applies each `{ actorId, delta }` to the accrued count, one `actor.update` per row, under the
 * system's live policy (`readPolicy(systemId)`) and one world time. Answers `{ success, results }`,
 * `success` only when every row applied; one row's failure never blocks another.
 */
export async function applySessionAdjustments({ systemId, adjustments }, deps) {
  const context = { ...deps, systemId, now: deps.now() };
  const results = [];
  for (const row of adjustments) results.push(await adjustRow(row, context));
  return { success: results.every((row) => row.success), results };
}

/**
 * The request a Retry of `request` sends after `answer`: `null` once every row applied; the same
 * request, `requestId` included, when no row was answered, so a request that did apply is replayed
 * from the ledger; else only the failed rows under a fresh `requestId`, since a settled one replays
 * its recorded answer. A handler that threw before any row (`operation-failed`, no `results`)
 * settled that failure, so it too takes a fresh `requestId`.
 */
export function adjustmentRetry(request, answer, randomId) {
  if (answer?.success === true) return null;
  if (answer?.reason === 'operation-failed' && !Array.isArray(answer.results)) {
    return { ...request, requestId: randomId() };
  }
  if (!Array.isArray(answer?.results)) return request;
  const adjustments = request.adjustments.filter((_, index) => !answer.results[index]?.success);
  return { ...request, requestId: randomId(), adjustments };
}

/**
 * The relaying side: `relayTo(gmId, submission)` sends to the elected GM and waits for its
 * correlated reply, a missing reply answering `command-timeout`; `settleReply` accepts only the
 * elected GM's reply addressed to this page.
 */
function createRelay({ currentUser, activeGM, getUser, emit, sessionId, timeoutMs }) {
  const awaiting = new Map();
  function relayTo(gmId, submission) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        awaiting.delete(submission.requestId);
        resolve(failure('command-timeout'));
      }, timeoutMs);
      awaiting.set(submission.requestId, (response) => {
        clearTimeout(timer);
        resolve(response);
      });
      try {
        emit({ kind: SESSION_ADJUST_SOCKET_KIND.REQUEST, ...submission }, { recipients: [gmId] });
      } catch {
        // The request may still have reached the server, so the wait goes on.
      }
    });
  }

  function settleReply(payload, senderId) {
    const fromElected = senderId === activeGM?.()?.id && getUser?.(senderId)?.isGM === true;
    const forThisPage =
      payload.recipientId === currentUser?.()?.id && payload.sessionId === sessionId;
    const settle = awaiting.get(payload.requestId);
    if (!fromElected || !forThisPage || !settle) return false;
    awaiting.delete(payload.requestId);
    settle(payload.response);
    return true;
  }

  return { relayTo, settleReply };
}

/**
 * The adjustment service. `adjust(request)` applies a request on the elected GM's browser, inside
 * `authority.run`; `emit(message, options)` is the module-socket adapter and `randomId` mints
 * request and session ids.
 * @returns {{ submit: Function, handleSocketMessage: Function, sessionId: string }}
 */
export function createSessionAdjustAuthority({
  authority,
  currentUser,
  activeGM,
  getUser,
  emit,
  randomId,
  adjust,
  timeoutMs = JOURNAL_RUN_COMMAND_TIMEOUT_MS,
}) {
  const sessionId = randomId();
  const relayDeps = { currentUser, activeGM, getUser, emit, sessionId, timeoutMs };
  const { relayTo, settleReply } = createRelay(relayDeps);

  const elected = () => {
    const user = currentUser?.();
    return user?.isGM === true && isText(user.id) && user.id === activeGM?.()?.id;
  };

  /** Applies on this, the elected GM's, browser for a server-attested GM sender. */
  async function apply(submission, senderId) {
    if (getUser?.(senderId)?.isGM !== true) return failure('gm-required');
    if (!wellFormed(submission)) return failure('invalid-command');
    if (!elected()) return failure('active-gm-required');
    const { requestId } = submission;
    const request = { requestId, senderId, sessionId: submission.sessionId };
    const { systemId, adjustments } = submission;
    const response = await authority.run(request, () => adjust({ systemId, adjustments }));
    return response ?? failure('authority-unavailable');
  }

  async function handleSocketMessage(payload, senderId) {
    if (payload?.kind === SESSION_ADJUST_SOCKET_KIND.REPLY) return settleReply(payload, senderId);
    if (payload?.kind !== SESSION_ADJUST_SOCKET_KIND.REQUEST || !elected()) return null;
    const response = await apply(payload, senderId);
    if (SILENT_ON.has(response?.reason)) return null;
    const reply = {
      kind: SESSION_ADJUST_SOCKET_KIND.REPLY,
      recipientId: senderId,
      requestId: payload.requestId,
      sessionId: payload.sessionId,
      response,
    };
    emit(reply, { recipients: [senderId] });
    return reply;
  }

  /**
   * Submit `{ systemId, requestId?, adjustments }` from this browser: a non-GM is refused before
   * anything is sent, the elected GM applies it here and any other GM relays it. An answer carries
   * its `requestId` and the `retry` request ({@link adjustmentRetry}).
   */
  async function submit({ systemId, requestId, adjustments } = {}) {
    const user = currentUser?.();
    if (user?.isGM !== true) return failure('gm-required');
    const request = { systemId, requestId: requestId ?? randomId(), adjustments };
    const submission = { ...request, sessionId };
    if (!wellFormed(submission)) return failure('invalid-command');
    const gmId = activeGM?.()?.id;
    let answer;
    if (!gmId) answer = failure('active-gm-missing');
    else if (elected()) {
      try {
        answer = await apply(submission, user.id);
      } catch {
        // The settle write rejected after rows may have applied: only the same `requestId` is safe.
        return { ...failure('operation-failed'), requestId: request.requestId, retry: request };
      }
    } else answer = await relayTo(gmId, submission);
    return {
      ...answer,
      requestId: request.requestId,
      retry: adjustmentRetry(request, answer, randomId),
    };
  }

  return Object.freeze({ submit, handleSocketMessage, sessionId });
}
