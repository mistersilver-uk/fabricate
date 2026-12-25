/**
 * The settle-and-release tail of one Journal run command: the durable settled record, the
 * settled-state write overlapped with the server claim confirmation, and the progress hook.
 * Split from `journalRunAuthority.js`, which owns the queue, the claim and the ledger.
 */
import {
  applyJournalRunRetention,
  pruneJournalRunAuthorityState,
} from './journalRunLedgerRetention.js';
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
 * `undefined`, so `deleteClaim` confirms afresh; a rejected write rejects. A writer whose claim
 * is gone writes nothing.
 */
export async function persistConfirmingClaim(writer, state, { retention, readServerClaim }) {
  if (!(await writer.verify())) return;
  const ledger = writer.ledger;
  const confirming = writer.held && typeof readServerClaim === 'function';
  const [written, confirmed] = await Promise.allSettled([
    writer.write(state, retention),
    confirming ? (async () => readServerClaim(ledger))() : undefined,
  ]);
  if (written.status === 'rejected') throw written.reason;
  const current = confirmed.status === 'fulfilled' && writer.held && writer.ledger === ledger;
  return current && confirmed.value ? confirmed.value : undefined;
}

/** Trim the settled `state` by the ledger's retention plan, then persist it confirming the claim. */
export function persistSettledState(writer, state, { requestId, nowMs, readServerClaim }) {
  const retention = pruneJournalRunAuthorityState(state, nowMs, { keepRequestId: requestId });
  applyJournalRunRetention(state, retention);
  return persistConfirmingClaim(writer, state, { retention, readServerClaim });
}

/**
 * Publish what a settled command leaves: the ledger's own availability once its claim is gone,
 * since nothing was written and nothing is left to delete; recovery required for a kept claim;
 * else the release of the claim, confirmed by `confirmed` when the write read it.
 */
export async function publishSettled({ writer, claimId, confirmed, mustRecover }, authority) {
  const { deleteClaim, publishAvailability, refreshAvailability } = authority;
  if (writer.claimGone) return refreshAvailability();
  if (mustRecover) return publishAvailability({ available: false, reason: 'recovery-required' });
  const released = writer.held ? await deleteClaim(writer.ledger, claimId, confirmed) : true;
  return publishAvailability(
    released
      ? { available: true, reason: null }
      : { available: false, reason: 'claim-release-failed' }
  );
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
