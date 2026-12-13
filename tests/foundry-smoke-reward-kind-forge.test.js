/**
 * The reward-kind forge seed: a throw at any create after the gp ladder rolls back
 * every document it made, with every id it made already registered, and writes the prior currency
 * config and the crafter's learned recipes back.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { CREATED_BY_NAME_CODES } from '../scripts/foundry-smoke/pageOps/createdByName.mjs';
import { seedRewardForge } from '../scripts/foundry-smoke/scenarios/phase-e-reward-kind-cards.mjs';

import { REWARD_FORGE } from './helpers/smokeForgeGoldenCases.js';
import {
  EMPTY,
  createShortReplyWorld,
  createSmokeWorld,
  createdIds,
  currencyRollbackCases,
  learnedRollbackCases,
  registered,
  seedFailingAt,
  seedIn,
} from './helpers/smokeForgeWorld.js';

const seed = (page, register) => seedRewardForge(page, 'crafter', REWARD_FORGE, register);

for (const [op, nth] of [
  ['Item.createDocuments', 1],
  ['csm.createSystem', 1],
  ['csm.addItemFromUuid', 1],
  ['csm.updateSystem', 1],
  ['rm.createRecipe', 1],
  ['rm.createRecipe', 3],
  ['fabricate.grantRecipeKnowledge', 2],
  ['actor.createEmbeddedDocuments', 1],
]) {
  test(`a reward forge failing at ${op} #${nth} rolls back whole`, async () => {
    const { world, cleanup, error } = await seedFailingAt(seed, op, nth);
    assert.equal(error?.message, `${op} #${nth} failed`);
    assert.deepEqual(world.holdings(), EMPTY);
    assert.deepEqual(registered(cleanup), createdIds(world));
  });
}

test('a reply holding no token fails, leaving nothing behind', async () => {
  const world = createShortReplyWorld();
  const { cleanup, error } = await seedIn(world, seed);
  assert.equal(error.code, CREATED_BY_NAME_CODES.CREATED_NOT_ONE);
  assert.equal(cleanup.executionSystemIds, undefined);
  assert.deepEqual(world.holdings(), EMPTY);
});

test('the seed registers its token, system and four recipes in creation order', async () => {
  const world = createSmokeWorld();
  const { cleanup, value } = await seedIn(world, seed);
  assert.deepEqual(registered(cleanup), {
    executionItemIds: ['item-1'],
    executionSystemIds: ['system-1'],
    recipeIds: ['recipe-1', 'recipe-2', 'recipe-3', 'recipe-4'],
  });
  assert.deepEqual(value.paths.versioned, {
    recipeId: 'recipe-2',
    recipeName: 'Smoke versioned reward',
    loreId: 'recipe-1',
  });
});

for (const { name, run } of currencyRollbackCases(seed)) {
  test(`${name} restores the prior currency config and rethrows`, () => run(assert));
}

const AFTER_GRANT = [
  ['fabricate.grantRecipeKnowledge', 2],
  ['actor.createEmbeddedDocuments', 1],
  ['fabricate.grantRecipeKnowledge', 1, { afterLanding: true }],
];

for (const { name, run } of learnedRollbackCases(seed, AFTER_GRANT)) {
  test(`${name} restores the prior learned recipes and rethrows`, () => run(assert));
}

for (const forcedDeletion of [false, true]) {
  test(`a crafter with no learned flag has none after a rollback (${forcedDeletion ? 'V14 operator' : 'V13 -= key'})`, async () => {
    const world = createSmokeWorld({ learned: null, forcedDeletion });
    world.failAt('actor.createEmbeddedDocuments', 1);
    const { error } = await seedIn(world, seed);
    assert.equal(error.message, 'actor.createEmbeddedDocuments #1 failed');
    assert.equal(Object.hasOwn(world.crafter.flags.fabricate.fabricate, 'learnedRecipes'), false);
    const deletion = world.worldOps().find((entry) => entry.op === 'actor.update');
    const [key] = Object.keys(deletion.args[0]);
    assert.equal(key.endsWith('.-=learnedRecipes'), !forcedDeletion);
    assert.ok(world.worldOps().every((entry) => entry.op !== 'actor.setFlag'));
  });
}
