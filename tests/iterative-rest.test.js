/**
 * A step's Post-goal Rest begins at its goal (`recipes-and-steps` § Post-goal Rest): the goal's
 * attempt records the rest, spends its session and uses the step's Tools, and holds the award,
 * driven through the real `takeAction` command.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SAFE_EXECUTION_EFFECT_KINDS } from '../src/ui/presenters/runJournalEffectKinds.js';

import {
  COOLING,
  COOLING_READY_AT as READY_AT,
  forgeLibrary,
  forgeRecipe,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

async function restingWorld(options = {}) {
  const world = iterativeCommandWorld({ steps: 1, rest: COOLING, ...options });
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  return world;
}

/** `blast` lifts heat to 3, so the next `stoke` meets the goal. */
async function toTheGoal(world, { attemptId = 'goal' } = {}) {
  assert.equal((await world.take('blast')).success, true);
  const reply = await world.take('stoke', { attemptId });
  assert.equal(reply.success, true, JSON.stringify(reply));
  return reply;
}

const effectIds = (world) => world.run().executionJournal.effects.map((effect) => effect.effectId);
const cards = (world) =>
  world.messages.filter((message) =>
    String(message.content ?? '').includes('fabricate-craft-chat')
  );

describe('a step whose goal is met with a rest', () => {
  it('records readyAt from the inspection time and awards nothing', async () => {
    const world = await restingWorld();
    const reply = await toTheGoal(world);
    assert.deepEqual(reply.iterative.stepEnd, {
      kind: 'success',
      attempt: 2,
      resultGroupId: 's0-plain',
    });
    assert.deepEqual(reply.iterative.rest, { readyAt: READY_AT });
    assert.deepEqual(world.stepState().rest, { readyAt: READY_AT });
    assert.equal(world.actor.created.length, 0, 'nothing awarded at the goal');
    assert.equal(world.recipeUses, 0);
    assert.deepEqual(cards(world), [], 'no card at the goal');
    const run = world.run();
    assert.equal(run.status, 'inProgress');
    assert.equal(run.steps[0].status, 'inProgress');
    assert.equal(run.executionJournal.status, 'committed');
  });

  it('plans record-attempt, then hold-rest, and nothing of the award half', async () => {
    const world = await restingWorld();
    await toTheGoal(world);
    assert.deepEqual(effectIds(world), ['record-attempt', 'hold-rest']);
  });

  it('uses the Tools after the attempt is recorded and holds what they did', async () => {
    const world = await restingWorld({ tools: ['tongs'] });
    const applied = [];
    world.overridePort({
      breakage: {
        apply:
          (real) =>
          async (...args) => {
            applied.push(args[2]);
            return real(...args);
          },
      },
    });
    await toTheGoal(world);
    assert.deepEqual(effectIds(world), ['record-attempt', 'apply-tools', 'hold-rest']);
    assert.equal(applied.length, 1, 'the Tools are used once, at the goal');
    const record = world.run().steps[0];
    assert.equal(record.usedTools.length, 1);
    assert.equal(record.toolPairs.length, 1);
    assert.equal(record.toolPairs[0].tool.componentId, 'tongs');
    assert.equal(record.toolPairs[0].item.itemUuid, world.actor.items.at(-1).uuid);
  });

  it('uses up the materials before the attempt is recorded', async () => {
    const library = forgeLibrary();
    const coal = { type: 'component', componentId: 'coal' };
    library.actions.find((action) => action.id === 'stoke').materials = [
      { id: 'fuel', options: [{ id: 'coal', match: coal, quantity: 1 }] },
    ];
    const world = await restingWorld({ library, stocks: { coal: 3 }, tools: ['tongs'] });
    await toTheGoal(world);
    assert.deepEqual(effectIds(world), [
      'consume-materials',
      'record-attempt',
      'apply-tools',
      'hold-rest',
    ]);
  });

  it('spends the goal attempt session in its record-attempt write', async () => {
    const library = forgeLibrary();
    library.sessionSupply = { mode: 'gm', start: 2 };
    const world = await restingWorld({ library });
    world.setSupply({ available: 3, accruedThrough: 1000 });
    await toTheGoal(world);
    assert.deepEqual(world.supply(), { available: 2, accruedThrough: 1000 });
  });

  it('rests and gates the next step when the goal selects no group', async () => {
    const recipe = forgeRecipe({ steps: 2, rest: COOLING });
    recipe
      .getExecutionSteps()[0]
      .resultGroups.find((group) => group.id === 's0-plain').producedWhen = [
      { end: 'success', rules: [{ source: 'counter', counterId: 'heat', op: '>', value: 99_999 }] },
    ];
    const world = await restingWorld({ recipe });
    const reply = await toTheGoal(world);
    assert.equal(reply.iterative.stepEnd.resultGroupId, null);
    assert.deepEqual(reply.iterative.rest, { readyAt: READY_AT });
    const run = world.run();
    assert.equal(run.currentStepIndex, 0, 'the next step waits for the rest');
    assert.equal(run.steps[1].preparedConsumption, undefined);
  });

  it('refuses every attempt as step-ended while it rests', async () => {
    const world = await restingWorld();
    await toTheGoal(world);
    const before = world.flag();
    for (const actionId of ['stoke', 'idle', 'hammer']) {
      const reply = await world.take(actionId);
      assert.equal(reply.reason, 'step-ended', `${actionId}: ${JSON.stringify(reply)}`);
    }
    assert.deepEqual(world.flag(), before);
  });

  it('keeps readyAt when world time is wound back', async () => {
    const world = await restingWorld();
    await toTheGoal(world);
    world.setWorldTime(10);
    assert.deepEqual(world.stepState().rest, { readyAt: READY_AT });
  });

  it('keeps the rest a begun workpiece started with when the live recipe changes', async () => {
    const world = await restingWorld();
    const live = world.recipe.getExecutionSteps()[0].iterative;
    assert.ok(live.rest, 'the live recipe carries the rest');
    live.rest.time = { years: 0, months: 0, days: 0, hours: 1, minutes: 0 };
    await toTheGoal(world);
    assert.deepEqual(world.stepState().rest, { readyAt: READY_AT });
  });

  it('answers the rest on a replay of the goal attempt', async () => {
    const world = await restingWorld();
    const ended = await toTheGoal(world, { attemptId: 'goal' });
    const replay = await world.take('stoke', { attemptId: 'goal', expectedRevision: 0 });
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.iterative.rest, { readyAt: READY_AT });
    assert.deepEqual(replay.iterative.stepEnd, ended.iterative.stepEnd);
  });
});

describe('a step that ends without resting', () => {
  it('never rests on a failure, which settles at once', async () => {
    const world = await restingWorld({ fuel: 2 });
    await world.take('stoke');
    const ended = await world.take('stoke');
    assert.equal(ended.iterative.stepEnd.kind, 'failure');
    assert.equal(ended.iterative.rest, null);
    world.manager.invalidateCache(world.actor.id);
    const archived = world.manager.getRunHistory(world.actor)[0];
    assert.equal(archived.status, 'failed');
    assert.equal(archived.steps[0].iterative.rest, null);
  });

  it('settles a success at once when the step has no rest', async () => {
    const world = await restingWorld({ rest: null });
    const reply = await toTheGoal(world);
    assert.equal(reply.iterative.rest, null);
    assert.equal(world.actor.created.length, 1);
  });

  it('names hold-rest in the recovery panel', () => {
    assert.ok(SAFE_EXECUTION_EFFECT_KINDS.has('holdIterativeRest'));
  });
});
