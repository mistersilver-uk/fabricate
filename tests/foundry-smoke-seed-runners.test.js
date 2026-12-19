/**
 * Each phase E runner whose forge seed rolls back hands that seed a real cleanup
 * register: a seed failing at its last create leaves the forge's system, items and recipes in the
 * walk's cleanup for Phase F, and the runner reports its seed step failed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { runAdvantageChatCards } from '../scripts/foundry-smoke/scenarios/phase-e-advantage-chat-cards.mjs';
import { runAwardChoice } from '../scripts/foundry-smoke/scenarios/phase-e-award-choice.mjs';
import { runCountChatCards } from '../scripts/foundry-smoke/scenarios/phase-e-count-chat-cards.mjs';
import { runRewardKindCards } from '../scripts/foundry-smoke/scenarios/phase-e-reward-kind-cards.mjs';
import { runRolledAmountCards } from '../scripts/foundry-smoke/scenarios/phase-e-rolled-amount-cards.mjs';
import { runRunCompletedHook } from '../scripts/foundry-smoke/scenarios/phase-e-run-completed-hook.mjs';
import { runUnderChatCards } from '../scripts/foundry-smoke/scenarios/phase-e-under-chat-cards.mjs';

import { EMPTY, createSmokeWorld, createStubPage, createdIds } from './helpers/smokeForgeWorld.js';

/** The page's DOM as the runners' prompt sweep reads it: no standing prompt. */
const DOCUMENT = Object.freeze({ querySelectorAll: () => [] });

const RUNNERS = [
  ['advantage', runAdvantageChatCards, 'chat-craft-card-advantage-seed', 1],
  ['count', runCountChatCards, 'chat-craft-card-count-seed', 1],
  ['under', runUnderChatCards, 'chat-craft-card-under-seed', 1],
  ['rolled-amount', runRolledAmountCards, 'rolled-amount-seed', 1],
  ['award-choice', runAwardChoice, 'award-choice-seed', 2],
  ['reward-kind', runRewardKindCards, 'reward-kinds-seed', 4],
  ['run-completed-hook', runRunCompletedHook, 'run-hook-seed', 2],
];

for (const [name, run, seedStep, recipes] of RUNNERS) {
  test(`the ${name} runner registers its forge's documents as its seed makes them`, async () => {
    const world = createSmokeWorld();
    world.failAt('actor.createEmbeddedDocuments', 1);
    const cleanup = { crafterId: 'crafter' };
    const ctx = {
      page: createStubPage(world, { document: DOCUMENT }),
      shared: { cleanup, craftingSetup: {}, executionFixtures: null },
      results: { steps: [] },
    };
    await run(ctx);
    const step = ctx.results.steps.find((entry) => entry.step === seedStep);
    assert.equal(step?.passed, false);
    assert.equal(step.error, 'actor.createEmbeddedDocuments #1 failed');
    const { executionItemIds, executionSystemIds, recipeIds } = createdIds(world);
    assert.equal(executionSystemIds.length, 1);
    assert.ok(executionItemIds.length > 0);
    assert.equal(recipeIds.length, recipes);
    assert.deepEqual(cleanup.executionSystemIds, executionSystemIds);
    assert.deepEqual(cleanup.executionItemIds, executionItemIds);
    assert.deepEqual(cleanup.recipeIds, recipeIds);
    assert.deepEqual(world.holdings(), EMPTY);
  });
}

test('the run completed hook runner restores the world when its own seed fails after the award seed', async () => {
  const world = createSmokeWorld();
  const ladder = structuredClone(world.settings.get('fabricate.currencyConfig'));
  // The award seed's held token lands; the extra tokens are the second batch, and fail.
  world.failAt('actor.createEmbeddedDocuments', 2);
  const cleanup = { crafterId: 'crafter' };
  const ctx = {
    page: createStubPage(world, { document: DOCUMENT }),
    shared: { cleanup, craftingSetup: {}, executionFixtures: null },
    results: { steps: [] },
  };
  await runRunCompletedHook(ctx);
  const step = ctx.results.steps.find((entry) => entry.step === 'run-hook-seed');
  assert.equal(step?.passed, false);
  assert.equal(step.error, 'actor.createEmbeddedDocuments #2 failed');
  assert.equal(
    ctx.results.steps.some((entry) => entry.step === 'run-hook-restore'),
    false,
    'the restore ran clean'
  );
  assert.deepEqual(world.holdings(), EMPTY);
  assert.deepEqual(world.settings.get('fabricate.currencyConfig'), ladder);
});
