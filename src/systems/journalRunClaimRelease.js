/**
 * The Foundry adapter's `deleteClaim(entry, claimId, confirmed, extra)` over `readServerClaim`;
 * `confirmed` is a server claim read already held, and `extra.origin` deletes only on an answer.
 * At most one release of a claim is in flight in this browser, up to `waitMs`: a later one waits
 * for it, since a socket call never times out, then asks the server again before it deletes.
 */
import { JOURNAL_RUN_CLAIM_PAGE_ID } from './journalRunHeldClaim.js';

/** How long a release waits for an earlier release of the same claim before it runs anyway. */
export const JOURNAL_RUN_RELEASE_WAIT_MS = 5000;

/** `earlier` settled, or `waitMs` passed, whichever comes first; it never rejects. */
function boundedWait(earlier, waitMs) {
  let timer = null;
  const expired = new Promise((resolve) => {
    timer = setTimeout(resolve, waitMs);
  });
  return Promise.race([earlier, expired]).finally(() => clearTimeout(timer));
}

export function createFoundryClaimRelease(
  readServerClaim,
  { waitMs = JOURNAL_RUN_RELEASE_WAIT_MS } = {}
) {
  const inFlight = new Map();
  const release = async (entry, claimId, confirmed, extra) => {
    const local = entry?.pages?.get?.(JOURNAL_RUN_CLAIM_PAGE_ID) ?? null;
    // A page some OTHER claim holds is never this caller's to delete, whoever asks.
    if (local && local.getFlag?.('fabricate', 'journalRunClaimId') !== claimId) return false;
    // Ask the server first: deleting a page it already removed throws, and `SocketInterface`
    // toasts unconditionally before rejecting. Absence is the goal state, as `reconcile` answers.
    const server = confirmed ?? (await readServerClaim(entry?.id ?? entry?._id));
    if (server) {
      if (!server.present) return true;
      if (server.claimId !== claimId) return false;
    } else if (extra?.origin) return false;
    // Core resolves each id locally before dispatching, so a page this realm lacks is undeletable.
    if (!local) return false;
    try {
      const deleted = await entry.deleteEmbeddedDocuments('JournalEntryPage', [local.id]);
      return Array.isArray(deleted) && deleted.some((document) => document?.id === local.id);
    } catch {
      // Confirmation narrows the window without closing it, and a rejected delete never prunes
      // `entry.pages`, so ask the server again.
      const after = await readServerClaim(entry?.id ?? entry?._id);
      return after !== null && !after.present;
    }
  };
  return (entry, claimId, confirmed, extra) => {
    const key = JSON.stringify([entry?.id ?? entry?._id ?? null, claimId]);
    const earlier = inFlight.get(key);
    // A read held from before the earlier release ended is stale, so a waiting caller reads again.
    // The map keeps only the latest turn, so a hung one is dropped once a later one starts.
    const turn = earlier
      ? boundedWait(earlier, waitMs).then(() => release(entry, claimId, undefined, extra))
      : release(entry, claimId, confirmed, extra);
    const settled = turn.then(
      () => {},
      () => {}
    );
    inFlight.set(key, settled);
    void settled.then(() => {
      if (inFlight.get(key) === settled) inFlight.delete(key);
    });
    return turn;
  };
}
