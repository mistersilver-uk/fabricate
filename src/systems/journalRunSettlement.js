/**
 * The settle-and-release tail of one Journal run command: the durable settled record, the
 * settled-state write overlapped with the server claim confirmation, and the progress hook.
 * Split from `journalRunAuthority.js`, which owns the queue, the claim and the ledger.
 */
import { safeJournalRunResponse } from './journalRunPrivatePreparation.js';

const NON_MUTATING_GRANTS = new Set(['describeCheck', 'prepareAlchemyStart']);

export function unavailable(reason, extras = {}) {
  return { success: false, reason, ...extras };
}

/** A throwing handler's reply, recovery-required once it consumed a mutating grant. */
export function failedHandlerResponse(error, requestId, grantRecords) {
  const response = unavailable('operation-failed', { message: error?.message ?? String(error) });
  const consumed = [...grantRecords].some(
    (record) =>
      record.requestId === requestId &&
      !NON_MUTATING_GRANTS.has(record.binding.operation) &&
      record.consumed
  );
  if (consumed) response.recoveryRequired = true;
  return response;
}

/**
 * Record `response` as the request's settled or recovery-required outcome in `state`.
 * A lost lock is genuinely uncertain: the handler ran on to completion against a ledger this
 * command no longer held, so its effect is exactly what reconciliation is for.
 * @returns {{response: object, mustRecover: boolean}} The reply to return to the caller.
 */
export function recordSettlement(state, requestId, response, { claimId, lockLost, settledAt }) {
  let reply = response;
  let durableResponse;
  try {
    durableResponse = safeJournalRunResponse(structuredClone(reply));
  } catch {
    reply = unavailable('response-not-serializable', { recoveryRequired: true });
    durableResponse = structuredClone(reply);
  }
  const mustRecover =
    response?.recoveryRequired === true || reply.recoveryRequired === true || lockLost;
  state.requests[requestId] = {
    ...state.requests[requestId],
    status: mustRecover ? 'recoveryRequired' : 'settled',
    settledAt,
    response: durableResponse,
    claimId: mustRecover ? claimId : null,
  };
  return { response: reply, mustRecover };
}

/**
 * Persist the settled `state` while the server confirms the claim, answering once both have.
 * The confirmation is returned only for the ledger the write landed on while still held, else
 * `undefined`, so `deleteClaim` confirms afresh; a rejected write rejects (issue 3072).
 */
export async function persistConfirmingClaim(writer, state, { retention, readServerClaim }) {
  const ledger = writer.ledger;
  const confirming = writer.held && typeof readServerClaim === 'function';
  const [written, confirmed] = await Promise.allSettled([
    writer.persist(state, retention),
    confirming ? (async () => readServerClaim(ledger))() : undefined,
  ]);
  if (written.status === 'rejected') throw written.reason;
  const current = confirmed.status === 'fulfilled' && writer.held && writer.ledger === ledger;
  return current && confirmed.value ? confirmed.value : undefined;
}

/**
 * `onProgress(request)` guarded so a throw or a rejection never fails the command, and inert once
 * closed, so no progress follows the command's settled-state write.
 */
export function commandProgress(onProgress, request) {
  let open = typeof onProgress === 'function';
  return {
    report() {
      if (!open) return;
      try {
        Promise.resolve(onProgress(request)).catch(() => {});
      } catch {
        // A progress consumer that throws must not fail the command it reports on.
      }
    },
    close() {
      open = false;
    },
  };
}
