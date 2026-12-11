/**
 * Pack Reconciliation (`system-publication/spec.md`): a module pack is in sync when its id set and
 * every `flags.fabricate.publication.hash` equal the bundled documents'. An out-of-sync pack is
 * unlocked, its stray and changed documents deleted, its missing and changed documents created
 * with `keepId`, and its raw prior `config.locked` restored in a `finally`: an unset value is
 * passed back as `undefined`, which deletes the override so the pack's default lock returns.
 * Only a GM client reconciles.
 */

/** How many documents one reconciliation delete or create call carries. */
export const RECONCILE_BATCH_SIZE = 100;

const HASH_FIELD = 'flags.fabricate.publication.hash';

const hashOf = (document) => document?.flags?.fabricate?.publication?.hash ?? null;

function batches(list) {
  const result = [];
  for (let start = 0; start < list.length; start += RECONCILE_BATCH_SIZE) {
    result.push(list.slice(start, start + RECONCILE_BATCH_SIZE));
  }
  return result;
}

/** The ids to delete and the bundled documents to create so `entries` matches `bundled`. */
export function planPackReconciliation(entries, bundled) {
  const indexed = new Map(entries.map((entry) => [entry?._id, hashOf(entry)]));
  const bundledHashes = new Map(bundled.map((document) => [document._id, hashOf(document)]));
  const remove = [...indexed]
    .filter(([id, hash]) => !bundledHashes.has(id) || bundledHashes.get(id) !== hash)
    .map(([id]) => id);
  const removed = new Set(remove);
  const create = bundled.filter(
    (document) => !indexed.has(document._id) || removed.has(document._id)
  );
  return { remove, create };
}

async function indexEntries(pack) {
  const index = await pack.getIndex({ fields: [HASH_FIELD] });
  if (typeof index?.values === 'function') return [...index.values()];
  return [...(index ?? [])];
}

/**
 * Reconcile `pack` with its `bundled` documents through `deleteItems(ids, { pack })` and
 * `createItems(documents, { pack, keepId: true })`, answering how many documents it deleted and
 * created; an in-sync pack, or a client for which `isGM()` is not `true`, writes nothing.
 */
export async function reconcilePublicationPack({ pack, bundled, isGM, deleteItems, createItems }) {
  if (isGM() !== true) return 0;
  const { remove, create } = planPackReconciliation(await indexEntries(pack), bundled);
  if (remove.length === 0 && create.length === 0) return 0;
  const priorLocked = pack.config?.locked;
  await pack.configure({ locked: false });
  try {
    for (const ids of batches(remove)) await deleteItems(ids, { pack: pack.collection });
    for (const documents of batches(create)) {
      await createItems(structuredClone(documents), { pack: pack.collection, keepId: true });
    }
  } finally {
    await pack.configure({ locked: priorLocked });
  }
  return remove.length + create.length;
}
