import { createJournalRunAuthority } from '../../src/systems/journalRunAuthority.js';

/**
 * A real Journal run authority for one elected GM over an in-memory ledger. `readable` collects
 * every document a replicated flag would carry, `state()` reads the ledger's current state and
 * `now` is the authority's clock. `electedGM` answers the elected GM on each read, for a suite in
 * which the election moves. `reconstructExecutions` is the recovery pass, which succeeds and changes
 * nothing unless a suite gives one.
 */
export function replicatedAuthorityFixture({
  now = () => Date.now(),
  electedGM = null,
  reconstructExecutions = async () => ({ success: true }),
} = {}) {
  let ledger = null;
  let sequence = 0;
  const readable = [];
  const gm = { id: 'gm', isGM: true };
  const elected = electedGM ?? (() => gm);
  const authority = createJournalRunAuthority({
    currentUser: elected,
    activeGM: elected,
    listLedgers: async () => (ledger ? [ledger] : []),
    listLedgerRecords: async () => (ledger ? [{ id: ledger.id, createdTime: 1 }] : []),
    createLedger: async (source) => {
      readable.push(structuredClone(source));
      ledger = { id: 'ledger', state: structuredClone(source.state), claim: null };
      return ledger;
    },
    readState: async () => structuredClone(ledger.state),
    writeState: async (_entry, state) => {
      readable.push(structuredClone(state));
      ledger.state = structuredClone(state);
    },
    createClaim: async (_entry, source) => {
      if (ledger.claim) throw new Error('claim-held');
      ledger.claim = structuredClone(source);
      return ledger.claim;
    },
    readClaim: async () => ledger.claim,
    deleteClaim: async (_entry, claimId) => {
      if (ledger.claim?.claimId !== claimId) return false;
      ledger.claim = null;
      return true;
    },
    reconstructExecutions,
    randomId: () => `private-${++sequence}`,
    now,
  });
  return { authority, readable, state: () => structuredClone(ledger.state) };
}

/**
 * Fire Foundry's document hooks over a `rewardWorld` as its own client does: synchronously inside
 * each write, before that write resolves. `fire(name, document, changes)` sees page creates and
 * deletes (the claim page's included), operation page updates and Run Authority state writes.
 * Install it after any `world.hooks.afterUpdate`, which it chains.
 */
export function withSynchronousHooks(world, fire) {
  const { pages, ledger, hooks } = world;
  const set = pages.set.bind(pages);
  const remove = pages.delete.bind(pages);
  pages.set = (id, page) => {
    set(id, page);
    fire('createJournalEntryPage', page, null);
    return pages;
  };
  pages.delete = (id) => {
    const page = pages.get(id);
    const removed = remove(id);
    if (removed) fire('deleteJournalEntryPage', page, null);
    return removed;
  };
  let state = ledger.state;
  Object.defineProperty(ledger, 'state', {
    get: () => state,
    set: (next) => {
      state = next;
      fire('updateJournalEntry', ledger, { state: next });
    },
  });
  const afterUpdate = hooks.afterUpdate;
  hooks.afterUpdate = (update, record) => {
    afterUpdate?.(update, record);
    fire('updateJournalEntryPage', pages.get(update._id), update);
  };
  return world;
}
