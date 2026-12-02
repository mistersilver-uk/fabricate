/**
 * The iterative smoke's seed finds the crafter's held Coal by name: Foundry may answer
 * `createEmbeddedDocuments` in any order, and a positional pick hands the run the Ingot instead.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { seedForge } from '../scripts/foundry-smoke/scenarios/phase-e-iterative-attempts.mjs';

/** Seed against a stubbed world whose crafter answers each embedded create with `reply(created)`. */
async function seedWith(reply) {
  const saved = { game: globalThis.game, Item: globalThis.Item };
  let worldCount = 0;
  const crafter = {
    createEmbeddedDocuments: async (_type, data) =>
      reply(data.map((entry, index) => ({ ...entry, id: `held-${entry.name}-${index}` }))),
  };
  const csm = {
    createSystem: async () => ({ id: 'system-id' }),
    addItemFromUuid: async (_systemId, uuid) => ({ item: { id: `component-${uuid}` } }),
    getSystem: async () => ({ features: {}, craftingCheck: {} }),
    updateSystem: async () => {},
  };
  // `Reflect.set`: the seed is written to run inside a page, so the test supplies its globals.
  Reflect.set(globalThis, 'game', {
    documentTypes: { Item: ['loot'] },
    actors: { get: (id) => (id === 'crafter-id' ? crafter : null) },
    fabricate: {
      getCraftingSystemManager: () => csm,
      getRecipeManager: () => ({ createRecipe: async () => ({ id: 'recipe-id' }) }),
    },
  });
  Reflect.set(globalThis, 'Item', {
    createDocuments: async ([data]) => {
      worldCount += 1;
      const id = `world-${worldCount}`;
      return [{ ...data, id, uuid: `Item.${id}` }];
    },
  });
  try {
    return await seedForge({ evaluate: (fn, arg) => fn(arg) }, 'crafter-id');
  } finally {
    Object.assign(globalThis, saved);
  }
}

const coalOf = (created) => created.find((item) => item.name === 'Smoke Iterative Coal');

test('the held Coal is returned when Foundry answers Ingot then Coal', async () => {
  const forge = await seedWith((created) => created);
  assert.equal(forge.coalItemId, 'held-Smoke Iterative Coal-1');
});

test('the held Coal is returned when Foundry answers Coal then Ingot', async () => {
  const forge = await seedWith((created) => created.toReversed());
  assert.equal(forge.coalItemId, 'held-Smoke Iterative Coal-1');
});

test('the world Ingot and Coal are the items handed to cleanup', async () => {
  const forge = await seedWith((created) => created);
  assert.deepEqual(forge.itemIds, ['world-1', 'world-2']);
});

test('a reply holding no Coal fails naming the count', async () => {
  await assert.rejects(
    seedWith((created) => created.filter((item) => item !== coalOf(created))),
    /found 0/
  );
});

test('a reply holding two Coals fails naming the count', async () => {
  await assert.rejects(
    seedWith((created) => [...created, { ...coalOf(created), id: 'second-coal' }]),
    /found 2/
  );
});
