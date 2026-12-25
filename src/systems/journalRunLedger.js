/**
 * Automatic provisioning and duplicate arbitration for the private run-authority ledger.
 *
 * `game.journal` is broadcast-fed, so re-listing it after a create is not a synchronisation
 * point: two GM sessions can each see only their own ledger. Convergence therefore comes from
 * an authoritative server read, a total order every session computes from the same stored
 * values, and a caller that retries after a relist when a racing session deleted its ledger.
 */

const RESOLUTION_PASSES = 3;

/**
 * A ledger no session committed anything to may be discarded. Any embedded page is evidence,
 * valid or malformed; `null` means the inspection did not answer and authorises no deletion.
 */
async function isPristine(ledger, { readState, readClaim, hasLedgerEvidence }) {
  if (await readClaim(ledger)) return false;
  const state = await readState(ledger);
  if (state && typeof state === 'object') {
    if (Object.keys(state.requests ?? {}).length > 0) return false;
    if (Object.values(state.prepareTokens ?? {}).some((token) => token?.status === 'active')) {
      return false;
    }
  }
  if (typeof hasLedgerEvidence !== 'function') return true;
  let evidence;
  try {
    evidence = await hasLedgerEvidence(ledger);
  } catch {
    return null;
  }
  if (evidence === null || evidence === undefined) return null;
  return evidence !== true;
}

/**
 * Deterministic total order every session converges on, not a claim about creation order:
 * `_stats.createdTime` is a server wall clock in whole milliseconds with no monotonicity
 * guarantee, so the random-but-shared `_id` resolves its realistic ties.
 */
function compareCandidates(left, right) {
  if (left.pristine !== right.pristine) return left.pristine ? 1 : -1;
  if (left.createdTime !== right.createdTime) return left.createdTime - right.createdTime;
  return left.id < right.id ? -1 : 1;
}

/**
 * Merge the broadcast-fed view with the authoritative server read.
 *
 * A read that did not ANSWER — it rejected, or the adapter could not perform it — is reported as
 * `null` rather than collapsed to `[]`, because `[]` is indistinguishable from "the server says
 * none exist" and would authorise a second ledger. Only an ABSENT `listLedgerRecords` means there
 * is no authoritative read to wait for.
 *
 * @returns {Promise<Array<{id: string, createdTime: number}>|null>} `null` when unanswered.
 */
async function mergedLedgerRecords(live, listLedgerRecords) {
  let authoritative = [];
  if (typeof listLedgerRecords === 'function') {
    try {
      authoritative = await listLedgerRecords();
    } catch {
      return null;
    }
    if (!Array.isArray(authoritative)) return null;
  }
  const merged = new Map(live.map((ledger) => [ledger.id, ledgerRecord(ledger)]));
  for (const record of authoritative) {
    if (record?.id) merged.set(record.id, { id: record.id, createdTime: record.createdTime ?? 0 });
  }
  return [...merged.values()];
}

function unsettled() {
  return { success: false, reason: 'ledger-unsettled' };
}

function ledgerRecord(ledger) {
  return { id: ledger?.id, createdTime: Number(ledger?.createdTime) || 0 };
}

/**
 * Build the retry seam for a ledger a racing session deleted mid-operation.
 * A ledger still listed when a write failed means the write itself failed and must not retry.
 * @param {Function} deps.listLedgers `async () => ledger[]`.
 * @param {Function} deps.writeState `async (ledger, state) => void`.
 * @returns {{replacementLedger: Function, writeLedgerState: Function}}
 */
export function createLedgerRetry({ listLedgers, writeState }) {
  async function replacementLedger(ledger) {
    const ledgers = (await listLedgers()) ?? [];
    if (ledgers.some((entry) => entry?.id === ledger?.id)) return null;
    return ledgers.length === 1 ? ledgers[0] : null;
  }

  /** Persist state and its `retention` plan, retrying once on a deleted ledger's replacement. */
  async function writeLedgerState(ledger, state, retention) {
    try {
      await writeState(ledger, state, retention);
      return ledger;
    } catch (error) {
      const replacement = await replacementLedger(ledger);
      if (!replacement) throw error;
      await writeState(replacement, state, retention);
      return replacement;
    }
  }

  return { replacementLedger, writeLedgerState };
}

/**
 * Build the active-GM ledger provisioner.
 * @param {Function} deps.listLedgers `async () => ledger[]` from this client's world collection.
 * @param {Function} [deps.listLedgerRecords] `async () => [{id, createdTime}]|null`, the
 *   authoritative server read; GM-side only, because the `get` action is not permission-filtered.
 * @param {Function} deps.createLedger `async (source) => ledger`.
 * @param {Function} deps.deleteLedger `async (ledger) => void`.
 * @param {Function} deps.readState `async (ledger) => state`.
 * @param {Function} deps.readClaim `async (ledger) => claim|null`.
 * @param {Function} deps.ledgerSource `() => source` for a newly provisioned ledger.
 * @param {Function} [deps.hasLedgerEvidence] `async (ledger) => boolean|null`, whether the ledger
 *   holds any embedded page on the live or authoritative copy; `null` when unanswered.
 * @param {Function} [deps.canCreateLedger] `() => boolean`; `JOURNAL_CREATE` is revocable.
 * @returns {{ensureSingleLedger: Function}}
 */
export function createJournalRunLedgerProvisioner({
  listLedgers,
  listLedgerRecords = null,
  createLedger,
  deleteLedger,
  readState,
  readClaim,
  ledgerSource,
  hasLedgerEvidence = null,
  canCreateLedger = () => true,
}) {
  const liveLedgers = async () => ((await listLedgers()) ?? []).filter((entry) => entry?.id);

  async function provision() {
    if (canCreateLedger() !== true) return { success: false, reason: 'ledger-create-denied' };
    try {
      await createLedger(ledgerSource());
    } catch {
      return { success: false, reason: 'ledger-create-failed' };
    }
    return { ...unsettled(), provisioned: true };
  }

  async function arbitrate(candidates) {
    const ranked = [...candidates].sort(compareCandidates);
    const [winner, ...losers] = ranked;
    // Never silently elect against durable evidence: two used ledgers need a person.
    if (losers.some((candidate) => !candidate.pristine)) {
      return { success: false, reason: 'ledger-ambiguous' };
    }
    for (const loser of losers) {
      try {
        await deleteLedger(loser.ledger);
      } catch {
        return { success: false, reason: 'ledger-ambiguous' };
      }
    }
    return { success: true, ledger: winner.ledger };
  }

  async function resolve() {
    const live = await liveLedgers();
    const byId = new Map(live.map((ledger) => [ledger.id, ledger]));
    const observed = await mergedLedgerRecords(live, listLedgerRecords);
    // A read that did not answer authorises nothing, least of all a create.
    if (observed === null) return unsettled();
    if (observed.length === 0) return provision();
    if (observed.length === 1) {
      const ledger = byId.get(observed[0].id);
      // The winner exists on the server but its broadcast has not reached this client yet.
      return ledger ? { success: true, ledger } : unsettled();
    }
    const candidates = [];
    for (const record of observed) {
      const ledger = byId.get(record.id);
      if (!ledger) return unsettled();
      const pristine = await isPristine(ledger, { readState, readClaim, hasLedgerEvidence });
      if (pristine === null) return unsettled();
      candidates.push({ ...record, ledger, pristine });
    }
    return arbitrate(candidates);
  }

  /**
   * Resolve this world to exactly one ledger, creating one when none exists.
   * @returns {Promise<{success: boolean, ledger?: object, reason?: string, provisioned?: boolean}>}
   */
  async function ensureSingleLedger() {
    const settled = await liveLedgers();
    if (settled.length === 1) return { success: true, ledger: settled[0] };
    let provisioned = false;
    for (let pass = 0; pass < RESOLUTION_PASSES; pass += 1) {
      const outcome = await resolve();
      provisioned ||= outcome.provisioned === true;
      if (outcome.success) return { ...outcome, provisioned };
      if (outcome.reason !== 'ledger-unsettled') return { ...outcome, provisioned };
    }
    // Exhausting the passes proves only that this client never settled — nothing here has
    // established that two ledgers exist, which is what `ledger-ambiguous` asserts.
    return { ...unsettled(), provisioned };
  }

  return { ensureSingleLedger };
}

/**
 * Name a RETAINED claim well enough for a GM to decide about it: the exact token
 * `reconcileJournalRunAuthority` requires, and the recorded refusal that left it behind. The
 * request id is opaque, so the recorded response is the only thing that says what was
 * interrupted.
 *
 * @param {{claimId?: unknown, requestId?: unknown, acquiredAt?: unknown}} claim
 * @param {{requests: Record<string, object>}} state The normalised ledger state.
 * @returns {{claimId: string, requestId: string, requestKind: string|null,
 *   requestStatus: string|null, failureReason: string|null, failureMessage: string|null,
 *   claimedAt: number|null}|null} `null` when the claim carries no usable token.
 */
export function retainedClaimIdentity(claim, state) {
  const claimId = typeof claim?.claimId === 'string' ? claim.claimId : '';
  if (!claimId) return null;
  const requestId = typeof claim?.requestId === 'string' ? claim.requestId : '';
  const request = state.requests[requestId];
  const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const claimedAt = Number(claim?.acquiredAt);
  return {
    claimId,
    requestId,
    requestKind: text(request?.kind),
    requestStatus: text(request?.status),
    failureReason: text(request?.response?.reason),
    failureMessage: text(request?.response?.message),
    claimedAt: Number.isFinite(claimedAt) ? claimedAt : null,
  };
}

/** A companion operation's request: a command whose `operationId` is not its own request id. */
export function isCompanionRequest(request, requestId) {
  const operationId = request?.operationId;
  if (request?.kind !== 'command' || typeof operationId !== 'string') return false;
  return operationId !== '' && operationId !== requestId;
}

/**
 * Whether a recovery pass may release `claim`: a companion operation's request that settled
 * `recoveryRequired` under this very claim, written only after its handler returned, so no write
 * of that run can still be in flight. Every other claim is left for a GM.
 */
export function isCompanionRelease(claim, state) {
  const { claimId, requestId } = claim ?? {};
  const requests = state?.requests ?? {};
  if (typeof claimId !== 'string' || claimId === '' || !Object.hasOwn(requests, requestId)) {
    return false;
  }
  const request = requests[requestId];
  if (request?.status !== 'recoveryRequired' || request.claimId !== claimId) return false;
  return isCompanionRequest(request, requestId);
}

/**
 * Why a recovery pass of `by` ({gmId, instanceId, live}) may not release `claim` now, else `null`:
 * the issuing browser, or one of another GM, releases at once; any other browser waits out `live`.
 */
export function companionReleaseRefusal(claim, state, { gmId, instanceId, live }) {
  if (!isCompanionRelease(claim, state)) return 'claim-mismatch';
  const { issuerGMId, issuerInstanceId } = state.requests[claim.requestId];
  if (typeof instanceId === 'string' && issuerInstanceId === instanceId) return null;
  if (typeof issuerGMId === 'string' && issuerGMId !== gmId) return null;
  return live ? 'claim-held' : null;
}
