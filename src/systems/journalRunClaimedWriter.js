/**
 * The ledger ONE command holds its claim on, and the only thing allowed to move it.
 * The claim page lives INSIDE its ledger, so a racing deletion takes the lock with it while
 * `writeLedgerState` silently retries onto the replacement. `persist` re-claims there rather than
 * letting the command finish holding no lock on the ledger it is writing to; a re-claim that
 * loses the race sets `lockLost`, which the caller turns into a refusal or into recovery.
 * Split from `journalRunAuthority.js`.
 */

import { readLedgerAuthoritatively } from './journalRunHeldClaim.js';

/**
 * The writer of one command's Run Authority state. `verify` checks this browser's copy of the claim
 * page, a free read, and asks the server only when that copy never showed the page or `confirm`
 * asks, as before a write that would leave the request `recoveryRequired`. A claim found gone sets
 * `claimGone`, and no write follows: `persist` is `verify`, then `write`.
 * @returns {{ledger: object, held: boolean, lockLost: boolean, claimGone: boolean,
 *   verify: Function, write: Function, persist: Function}}
 */
export function claimedLedgerWriter({
  ledger,
  claimId,
  requestId,
  writeLedgerState,
  claimOn,
  readClaim,
  listLedgers,
  readAuthoritativeLedger,
}) {
  let current = ledger;
  let held = true;
  let lost = false;
  let gone = false;
  let seen = false;
  /** `{ claim }` as the server holds it, `claim` null for none, or `null` when it was not read. */
  async function serverClaim() {
    const id = current?.id ?? current?._id;
    const answer = await readLedgerAuthoritatively(readAuthoritativeLedger, id);
    if (answer.status !== 'available') return null;
    return { claim: await readClaim(answer.ledger) };
  }
  const listed = async () =>
    ((await listLedgers()) ?? []).some((entry) => entry?.id === current?.id);
  async function pageGone(confirm) {
    const local = await readClaim(current);
    if (local && local.claimId !== claimId) return true;
    if (local) seen = true;
    if (local && !confirm) return false;
    // A page this copy showed and lost is gone; one it never showed may only lag the server.
    if (!local && seen && !confirm) return listed();
    const server = await serverClaim();
    if (server) return server.claim?.claimId !== claimId;
    return !local && seen && listed();
  }
  const writer = {
    get ledger() {
      return current;
    },
    get held() {
      return held;
    },
    get lockLost() {
      return lost;
    },
    get claimGone() {
      return gone;
    },
    /** Whether this writer may still write; a read that does not answer proves nothing. */
    async verify({ confirm = false } = {}) {
      if (!gone && held) gone = await pageGone(confirm).catch(() => false);
      return !gone;
    },
    async write(state, retention) {
      const next = await writeLedgerState(current, state, retention);
      if (next === current) return;
      current = next;
      seen = false;
      held = (await claimOn(next, claimId, requestId)) !== null;
      if (!held) lost = true;
    },
    async persist(state, retention, options) {
      if (await writer.verify(options)) await writer.write(state, retention);
    },
  };
  return writer;
}
