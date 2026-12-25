/**
 * A Foundry-shaped world for `createFoundryJournalRunAuthority`: ledgers whose flag writes
 * deep-merge as core's do, and whose claim pages are held twice, on the server and in the
 * broadcast-fed local mirror, so a test can drive them apart.
 */
import { createFoundryJournalRunAuthority } from '../../src/systems/journalRunAuthority.js';

import { deletedKey, isForcedDeletion } from './forcedDeletion.js';

const isMergeable = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !isForcedDeletion(value);

/** `mergeObject` as `Document#update` applies it: a deep merge honouring both deletion forms. */
function mergeUpdate(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    const deleted = deletedKey(key, value);
    if (deleted !== null) delete target[deleted];
    else if (isMergeable(value) && isMergeable(target[key])) mergeUpdate(target[key], value);
    else target[key] = isMergeable(value) ? mergeUpdate({}, value) : structuredClone(value);
  }
  return target;
}

/** A dotted `Document#update` payload: each key is expanded, then merged, never replaced. */
function applyDocumentUpdate(document, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const segments = path.split('.');
    const leaf = segments.pop();
    const parent = segments.reduce((node, segment) => (node[segment] ??= {}), document);
    mergeUpdate(parent, { [leaf]: value });
  }
}

/**
 * Models the V13.351/V14.365 server rules the arbitration rests on: `keepId` is what preserves a
 * requested embedded `_id` (without it the id is silently replaced by a fresh one), and only then
 * does the parent collection's duplicate-`_id` check reject the second create.
 */
export function foundryAuthorityFixture(crypto, { failServerRead = () => false, onProgress } = {}) {
  const journal = [];
  const claimCalls = [];
  // Every message the real `SocketInterface.#handleError` would have shown the user.
  const serverRejections = [];
  const getCalls = [];
  let generatedPageIds = 0;
  let ledgerSeq = 0;
  const makeEntry = (source) => {
    const document = { flags: structuredClone(source.flags) };
    const updates = [];
    // The SERVER's pages, and the broadcast-fed LOCAL mirror of them, kept as two collections so
    // a test can drive them apart the way a missed delete broadcast does in a real world.
    const serverPages = new Map();
    const pages = new Map();
    ledgerSeq += 1;
    const entryId = ledgerSeq === 1 ? 'ledger' : `ledger-${ledgerSeq}`;
    return {
      id: entryId,
      _id: entryId,
      _stats: { createdTime: 5000 },
      pages,
      serverPages,
      flags: document.flags,
      updates,
      getFlag: (scope, key) => document.flags?.[scope]?.[key],
      // A flag write DEEP-MERGES, as core's does: a key omitted from it survives.
      update: async (changes) => {
        updates.push(changes);
        applyDocumentUpdate(document, changes);
      },
      get state() {
        return document.flags.fabricate.journalRunAuthorityState;
      },
      createEmbeddedDocuments: async (_type, [pageSource], options = {}) => {
        claimCalls.push({ source: pageSource, options });
        generatedPageIds += 1;
        const id =
          options.keepId && pageSource._id ? pageSource._id : `generated-${generatedPageIds}`;
        if (serverPages.has(id)) {
          // `_createDocuments` throws this inside the database semaphore, which is what makes
          // the fixed-`_id` claim an atomic compare-and-set.
          const message = `The _id [${id}] already exists within the parent collection`;
          serverRejections.push(message);
          throw new Error(message);
        }
        const page = { id, getFlag: (scope, key) => pageSource.flags?.[scope]?.[key] };
        serverPages.set(page.id, page);
        pages.set(page.id, page);
        return [page];
      },
      // Core resolves the DELETED DOCUMENTS, not their ids. A looser double answering ids kept the
      // adapter's `item === page.id` fallback alive and hid the fall-open branch beside it. It also
      // never REFUSED, which is how a vacuous absence guard came to ship beside it.
      deleteEmbeddedDocuments: async (type, ids) => {
        for (const id of ids) {
          if (!pages.has(id)) {
            throw new Error(`${type} id [${id}] does not exist in the EmbeddedCollection`);
          }
        }
        for (const id of ids) {
          if (!serverPages.has(id)) {
            const message = `${type} "${id}" does not exist!`;
            serverRejections.push(message);
            throw new Error(message);
          }
        }
        const removed = ids.map((id) => serverPages.get(id));
        for (const id of ids) {
          serverPages.delete(id);
          pages.delete(id);
        }
        return removed;
      },
      /** Another realm's delete, whose broadcast this client never received. */
      dropServerPage: (id) => serverPages.delete(id),
    };
  };
  const game = {
    journal,
    user: { id: 'gm', isGM: true },
    users: { activeGM: { id: 'gm', isGM: true } },
  };
  const JournalEntry = {
    create: async (source) => {
      const entry = makeEntry(source);
      journal.push(entry);
      return entry;
    },
  };
  // The authoritative server read the provisioner and the claim release both rest on.
  const CONFIG = {
    DatabaseBackend: {
      get: async (_documentClass, { query = {} } = {}) => {
        getCalls.push(query);
        // `get` dispatches through `SocketInterface`, whose `#handleError` toasts and THEN
        // rejects, so the read is a rejecting seam exactly like the writes beside it.
        if (failServerRead(query)) {
          const message = 'You do not have permission to browse this Journal';
          serverRejections.push(message);
          throw new Error(message);
        }
        return journal
          .filter((entry) => Object.entries(query).every(([key, value]) => entry[key] === value))
          .map((entry) => ({
            _id: entry._id,
            id: entry.id,
            _stats: entry._stats,
            pages: new Map(entry.serverPages),
            getFlag: entry.getFlag,
          }));
      },
    },
  };
  const authority = createFoundryJournalRunAuthority({
    game,
    JournalEntry,
    CONFIG,
    crypto,
    reconstructExecutions: async () => ({ success: true, reconstructed: 0 }),
    onProgress,
  });
  return Object.assign(authority, { claimCalls, journal, makeEntry, serverRejections, getCalls });
}
