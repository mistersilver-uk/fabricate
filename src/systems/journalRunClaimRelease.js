/**
 * The Foundry adapter's `deleteClaim(entry, claimId, confirmed, extra)` over `readServerClaim`;
 * `confirmed` is a server claim read already held, and `extra.origin` deletes only on an answer.
 */
import { JOURNAL_RUN_CLAIM_PAGE_ID } from './journalRunHeldClaim.js';

export function createFoundryClaimRelease(readServerClaim) {
  return async (entry, claimId, confirmed, extra) => {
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
}
