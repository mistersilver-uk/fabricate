/**
 * The smoke's final world cleanup deletes only items still in the world: Foundry's batch delete
 * resolves every id strictly, so one already-deleted id would throw and strand the rest (issue 3046).
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { deleteSmokeWorldDocuments } from '../scripts/foundry-smoke/pageOps/pageLifecycle.mjs';

const emptyCleanup = () => ({
  actorIds: [],
  itemIds: [],
  userIds: [],
  sceneIds: [],
  systemId: null,
  blockedSystemId: null,
  restrictedSystemId: null,
  recipeIds: [],
  executionSystemIds: [],
  executionItemIds: [],
});

/** Run the cleanup against a world holding `worldItemIds`, answering each batch it deletes. */
async function batchesFor(cleanupData, worldItemIds) {
  const batches = [];
  const world = new Set(worldItemIds);
  const saved = { game: globalThis.game, Item: globalThis.Item };
  // `Reflect.set`: the cleanup is written to run inside a page, so the test supplies its globals.
  Reflect.set(globalThis, 'game', { items: { has: (id) => world.has(id) } });
  Reflect.set(globalThis, 'Item', {
    deleteDocuments: async (ids) => {
      // Foundry's strict pre-delete: a missing id throws before anything is deleted.
      if (ids.some((id) => !world.has(id))) throw new Error('does not exist');
      batches.push([...ids]);
    },
  });
  try {
    await deleteSmokeWorldDocuments({ evaluate: (fn, data) => fn(data) }, cleanupData);
  } finally {
    Object.assign(globalThis, saved);
  }
  return batches;
}

test('an execution item another scenario already deleted does not strand the others', async () => {
  const cleanupData = { ...emptyCleanup(), executionItemIds: ['gone', 'forge-ingot', 'bar'] };
  assert.deepEqual(await batchesFor(cleanupData, ['forge-ingot', 'bar']), [['forge-ingot', 'bar']]);
});

test('the world items are filtered the same way, and an empty batch is never sent', async () => {
  const cleanupData = { ...emptyCleanup(), itemIds: ['gone', 'herb'], executionItemIds: ['gone'] };
  assert.deepEqual(await batchesFor(cleanupData, ['herb']), [['herb']]);
  assert.deepEqual(await batchesFor({ ...emptyCleanup(), itemIds: ['gone'] }, []), []);
});
