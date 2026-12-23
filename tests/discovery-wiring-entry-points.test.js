/**
 * Discoveries through the real entry points, each with the real engine, run manager and
 * serialized actor flags: a versioned stage, an award-choice settle, a failure award and the UI
 * craft facade. Each asserts the reply and the persisted flag, so deleting the line that carries
 * the discoveries on from its seam fails it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';

import { bindGrants, craftWithGroup, EXECUTE, gem, pickGroup } from './helpers/choiceGroupWorld.js';
import { rewardableCrafter } from './helpers/companionRewardWorld.js';
import { createFabricateFacadeHarness, makeFacadeActor } from './helpers/fabricateFacadeHarness.js';
import { createPersistedCraftingHistory } from './helpers/journal-fixtures.js';

const HIDDEN = { hidden: true, hiddenName: 'Mystery' };
const RECIPE_ID = 'historical-recipe';
const COMPONENT_ID = 'award-stage-0';
const flagOf = (actor) => actor._source.flags.fabricate?.fabricate?.discoveredResults;
const expected = (resultId) => [{ resultId, componentId: COMPONENT_ID, hiddenName: 'Mystery' }];
const recordedUnder = (flag) => Object.keys(flag?.[RECIPE_ID] ?? {});

test('a versioned stage carries what it recorded in its reply and writes the flag', async () => {
  const { executed, flag } = await craftWithGroup(gem({ id: 'prize', disclosure: HIDDEN }), {
    act: async (world) => ({ executed: await world.execute(), flag: flagOf(world.actor) }),
  });
  assert.equal(executed.success, true);
  assert.deepEqual(executed.discoveries, expected('prize'));
  assert.deepEqual(recordedUnder(flag), [COMPONENT_ID]);
});

test('a stage awarding nothing hidden replies with no discoveries and writes no flag', async () => {
  const { executed, flag } = await craftWithGroup(gem({ id: 'prize' }), {
    act: async (world) => ({ executed: await world.execute(), flag: flagOf(world.actor) }),
  });
  assert.equal(executed.success, true);
  assert.equal(Object.hasOwn(executed, 'discoveries'), false);
  assert.equal(flag, undefined);
});

test('a settled pick carries its discovery in its reply and writes the flag', async () => {
  const group = pickGroup({ alternatives: [gem({ id: 'gem', disclosure: HIDDEN })] });
  const { executed, settled, before, flag } = await craftWithGroup(group, {
    act: async (world) => {
      const executed = await world.execute();
      const before = flagOf(world.actor);
      return { executed, before, settled: await world.settle(['gem']), flag: flagOf(world.actor) };
    },
  });
  assert.equal(executed.awardChoicePending, true, 'the stage owes the pick');
  assert.equal(Object.hasOwn(executed, 'discoveries'), false, 'nothing was made yet');
  assert.equal(before, undefined);
  assert.equal(settled.success, true, settled.message);
  assert.deepEqual(settled.discoveries, expected('gem'));
  assert.deepEqual(recordedUnder(flag), [COMPONENT_ID]);
});

test('a failure award records its hidden result and the reply carries it', async () => {
  const { executed, flag } = await createPersistedCraftingHistory({
    stageCount: 1,
    failLast: true,
    beforeStart: ({ engine, actor, steps }) => {
      rewardableCrafter(actor);
      bindGrants(engine);
      steps[0].resultGroups.push({
        id: 'failure-outputs',
        role: 'failure',
        results: [
          { id: 'consolation', componentId: COMPONENT_ID, quantity: 1, disclosure: HIDDEN },
        ],
      });
    },
    drive: async ({ engine, actor, sources, gm, runId, manager }) => {
      game.time.worldTime += 60;
      engine._postCraftChatMessage = async () => {};
      const executed = await engine.executeVersionedStage({
        viewer: gm,
        actor,
        componentSourceActors: sources,
        runId,
        expectedRevision: manager().getRun(actor, runId).runRevision,
        requestId: 'execute',
        executionGrant: EXECUTE,
      });
      return { executed, flag: flagOf(actor) };
    },
  });
  assert.equal(executed.success, false, 'the check failed');
  assert.deepEqual(executed.discoveries, expected('consolation'));
  assert.deepEqual(recordedUnder(flag), [COMPONENT_ID]);
});

test('the failure-award producer records the hidden result it creates', async () => {
  const { created, flag } = await createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    prepare: ({ steps }) => {
      steps[0].resultGroups.push({
        id: 'failure-outputs',
        role: 'failure',
        results: [
          { id: 'consolation', componentId: COMPONENT_ID, quantity: 1, disclosure: HIDDEN },
        ],
      });
    },
    beforeStart: ({ engine, actor }) => {
      rewardableCrafter(actor);
      engine.resolutionModeService = new ResolutionModeService({
        getSystem: () => game.fabricate.getCraftingSystemManager().getSystem(),
      });
    },
    drive: async ({ engine, actor }) => {
      const executionRecipe = engine.recipeManager.getRecipe();
      const [step] = executionRecipe.getExecutionSteps();
      const created = await engine._produceCraftingFailureResults({
        craftingActor: actor,
        executionRecipe,
        step,
        ingredientSet: step.ingredientSets[0],
        consumedItems: [],
        toolItems: [],
        checkResult: { success: false },
      });
      return { created, flag: flagOf(actor) };
    },
  });
  assert.equal(created.length, 1, 'the failure group was awarded');
  assert.deepEqual(created.discoveries, expected('consolation'));
  assert.deepEqual(recordedUnder(flag), [COMPONENT_ID]);
});

/** A legacy reply: the awarded Items, with the discoveries the award attached to them. */
function legacyReply(discoveries) {
  const results = [{ name: 'Gem' }];
  Object.defineProperty(results, 'discoveries', { value: discoveries });
  return { success: true, results };
}

async function craftThroughFacade(reply) {
  const user = { id: 'user-1', isGM: false };
  const actor = makeFacadeActor('crafter', { ownerUserIds: [user.id] });
  const { facade } = createFabricateFacadeHarness({ user, actors: [actor] });
  facade.craft = async () => reply;
  return facade.craftRecipe({ actorId: actor.id, recipeId: 'recipe-1' });
}

test('the UI craft facade lifts a legacy craft discoveries beside its results', async () => {
  const reply = await craftThroughFacade(legacyReply(expected('prize')));
  assert.deepEqual(reply.discoveries, expected('prize'));
});

test('the UI craft facade adds no discoveries to a craft that recorded none', async () => {
  const reply = await craftThroughFacade(legacyReply([]));
  assert.equal(Object.hasOwn(reply, 'discoveries'), false);
});
