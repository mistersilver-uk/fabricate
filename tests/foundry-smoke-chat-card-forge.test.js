/**
 * The chat card forge seed: a throw at any of its creates rolls back everything it
 * made, with every id it made already registered, and a batch reply short of a document fails.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { seedChatCardForge } from '../scripts/foundry-smoke/pageOps/chatCardCrafts.mjs';
import { CREATED_BY_NAME_CODES } from '../scripts/foundry-smoke/pageOps/createdByName.mjs';

import { CHAT_ROUTED_FORGE } from './helpers/smokeForgeGoldenCases.js';
import {
  EMPTY,
  createShortReplyWorld,
  createSmokeWorld,
  createdIds,
  registered,
  seedFailingAt,
  seedIn,
} from './helpers/smokeForgeWorld.js';

const seed = (page, register) => seedChatCardForge(page, 'crafter', CHAT_ROUTED_FORGE, register);

for (const [op, nth] of [
  ['Item.createDocuments', 1],
  ['csm.createSystem', 1],
  ['csm.addItemFromUuid', 1],
  ['csm.addItemFromUuid', 2],
  ['csm.updateSystem', 1],
  ['rm.createRecipe', 1],
  ['actor.createEmbeddedDocuments', 1],
]) {
  test(`a chat card forge failing at ${op} #${nth} rolls back whole`, async () => {
    const { world, cleanup, error } = await seedFailingAt(seed, op, nth);
    assert.equal(error?.message, `${op} #${nth} failed`);
    assert.deepEqual(world.holdings(), EMPTY);
    assert.deepEqual(registered(cleanup), createdIds(world));
  });
}

test('a batch reply short of the charm fails naming it, and the token is rolled back', async () => {
  const world = createShortReplyWorld();
  const { cleanup, error } = await seedIn(world, seed);
  assert.equal(error.code, CREATED_BY_NAME_CODES.CREATED_NOT_ONE);
  assert.deepEqual(cleanup.executionItemIds, ['item-1']);
  assert.deepEqual(world.holdings(), EMPTY);
});

test('the seed registers its items, system and recipe, and answers the forge', async () => {
  const world = createSmokeWorld();
  const { cleanup, value } = await seedIn(world, seed);
  assert.deepEqual(registered(cleanup), {
    executionItemIds: ['item-1', 'item-2'],
    executionSystemIds: ['system-1'],
    recipeIds: ['recipe-1'],
  });
  assert.deepEqual(value, {
    systemId: 'system-1',
    recipeId: 'recipe-1',
    recipeName: CHAT_ROUTED_FORGE.charmName,
    itemIds: ['item-1', 'item-2'],
  });
  assert.equal(world.crafter.items.size, CHAT_ROUTED_FORGE.crafts);
});
