/**
 * The pooled holdings smoke runner's seed rolls back: a seed failing at its last create deletes
 * the system and item it made, leaves them registered for Phase F, and reports its seed step
 * failed without joining a client.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { runPooledHoldingsOwner } from '../scripts/foundry-smoke/scenarios/phase-e-pooled-holdings.mjs';

import { EMPTY, createSmokeWorld, createStubPage, createdIds } from './helpers/smokeForgeWorld.js';

/** A run of the runner over `world`, its seed's cleanup and step results returned. */
async function runOver(world) {
  const cleanup = { crafterId: 'crafter', travelMemberId: 'traveller' };
  const ctx = {
    page: createStubPage(world),
    shared: { cleanup },
    results: { steps: [] },
  };
  await runPooledHoldingsOwner(ctx);
  return { cleanup, steps: ctx.results.steps };
}

for (const [op, nth] of [
  ['actor.createEmbeddedDocuments', 1],
  ['csm.updateSystem', 1],
  ['csm.addItemFromUuid', 1],
]) {
  test(`a seed failing at ${op} #${nth} rolls back and reports its seed step`, async () => {
    const world = createSmokeWorld();
    world.failAt(op, nth);
    const { cleanup, steps } = await runOver(world);
    assert.deepEqual(steps, [
      { step: 'pooled-holdings-seed', passed: false, error: `${op} #${nth} failed` },
    ]);
    const { executionItemIds, executionSystemIds } = createdIds(world);
    assert.equal(executionSystemIds.length, 1);
    assert.equal(executionItemIds.length, 1);
    assert.deepEqual(cleanup.executionSystemIds, executionSystemIds);
    assert.deepEqual(cleanup.executionItemIds, executionItemIds);
    assert.deepEqual(world.holdings(), EMPTY, 'everything the seed made was deleted');
  });
}

test('a seed that lands tags the system and gives two tagged copies', async () => {
  const world = createSmokeWorld();
  // The player join is the first call after the seed; failing it keeps the run in the stub.
  const page = createStubPage(world);
  page.context = () => {
    throw new Error('no browser in the stub');
  };
  const cleanup = { crafterId: 'crafter', travelMemberId: 'traveller' };
  const ctx = { page, shared: { cleanup }, results: { steps: [] } };
  await runPooledHoldingsOwner(ctx);
  const [system] = world.systems.values();
  assert.deepEqual(system?.itemTags, ['smoke-pooled-metal']);
  assert.equal(system.components.length, 1);
  const gives = world.ops.filter((entry) => entry.op === 'actor.createEmbeddedDocuments');
  assert.equal(gives.length, 1);
  const [, given] = gives[0].args;
  assert.deepEqual(
    given.map((entry) => entry.flags.fabricate.fabricate.tags),
    [['smoke-pooled-metal'], ['smoke-pooled-metal']]
  );
  assert.equal(ctx.results.steps[0].step, 'pooled-holdings-player-join');
  assert.equal(ctx.results.steps[0].passed, false);
  assert.deepEqual([...world.crafter.items.keys()], [], 'the held copies were deleted after');
});
