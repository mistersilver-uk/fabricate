/**
 * A Post-goal Rest settles once world time reaches its `readyAt` (`recipes-and-steps` § Post-goal
 * Rest): `settleRest` under the active GM's authority awards, completes, records recipe use and
 * posts the card once, and the active GM's scan requests it once per due rest.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createIterativeRestScan, dueRest } from '../src/systems/iterative/iterativeRestScan.js';
import { worldTimeDueStep } from '../src/systems/worldTimeDueStep.js';

import {
  COOLING,
  COOLING_READY_AT as READY_AT,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

async function restingWorld(options = {}) {
  const world = iterativeCommandWorld({ steps: 1, rest: COOLING, ...options });
  assert.equal((await world.start()).success, true);
  return world;
}

/** `blast` lifts heat to 3, so `finisher` meets the goal. */
async function toTheGoal(world, finisher = 'stoke') {
  assert.equal((await world.take('blast')).success, true);
  const reply = await world.take(finisher);
  assert.equal(reply.iterative?.stepEnd?.kind, 'success', JSON.stringify(reply));
  return reply;
}

async function dueWorld(options = {}) {
  const world = await restingWorld(options);
  await toTheGoal(world);
  world.setWorldTime(READY_AT);
  return world;
}

const historyRun = (world) => {
  world.manager.invalidateCache(world.actor.id);
  return world.manager.getRunHistory(world.actor)[0];
};
const cards = (world) =>
  world.messages.filter((message) =>
    String(message.content ?? '').includes('fabricate-craft-chat')
  );
const effectIds = (run) => run.executionJournal.effects.map((effect) => effect.effectId);

/** The scan over the world's actor, requesting through the world's own authority adapter. */
function worldScan(world, { isActiveGM = () => true, requestSettleRest } = {}) {
  const requests = [];
  const settle = (request) => world.engine.versionedRunAuthority.requestSettleRest(request);
  const scan = createIterativeRestScan({
    isActiveGM,
    requestSettleRest: (request) => {
      requests.push(request.runId);
      return (requestSettleRest ?? settle)(request, settle);
    },
  });
  const run = () => scan({ actors: [world.actor], runManager: world.manager });
  return { run, requests };
}

describe('settleRest', () => {
  it('refuses rest-not-due before readyAt, changing nothing', async () => {
    const world = await restingWorld();
    await toTheGoal(world);
    world.setWorldTime(READY_AT - 1);
    const before = world.flag();
    const reply = await world.settle();
    assert.equal(reply.reason, 'rest-not-due', JSON.stringify(reply));
    assert.deepEqual(reply.detail, { readyAt: READY_AT });
    assert.deepEqual(world.flag(), before);
  });

  it('awards, completes, records recipe use and posts once at readyAt, then archives', async () => {
    const world = await dueWorld();
    const reply = await world.settle();
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(reply.iterative.rest, { readyAt: READY_AT });
    assert.equal(world.actor.created.length, 1, 'awarded once');
    assert.equal(world.recipeUses, 1);
    assert.equal(cards(world).length, 1);
    const run = historyRun(world);
    assert.equal(run.status, 'succeeded');
    assert.equal(run.steps[0].status, 'succeeded');
    assert.deepEqual(effectIds(run), [
      'award-results',
      'finalize-iterative-step',
      'record-recipe-use',
      'post-chat',
    ]);
    assert.equal(reply.createdResultUuids.length, 1);
  });

  it('advances a two-step run to its next step, unstarted', async () => {
    const world = await restingWorld({ steps: 2 });
    await toTheGoal(world);
    world.setWorldTime(READY_AT);
    assert.equal((await world.settle()).success, true);
    const run = world.run();
    assert.equal(run.currentStepIndex, 1);
    assert.equal(run.steps[0].status, 'succeeded');
    assert.equal(run.steps[1].preparedConsumption, undefined);
  });

  it('refuses a second settle rest-not-pending', async () => {
    const world = await restingWorld({ steps: 2 });
    await toTheGoal(world);
    world.setWorldTime(READY_AT);
    assert.equal((await world.settle()).success, true);
    const again = await world.settle();
    assert.equal(again.reason, 'rest-not-pending', JSON.stringify(again));
    const archived = await dueWorld();
    assert.equal((await archived.settle()).success, true);
    const after = await archived.settle({ expectedRevision: historyRun(archived).runRevision });
    assert.equal(after.reason, 'rest-not-pending', JSON.stringify(after));
    assert.equal(archived.actor.created.length, 1);
  });

  it('refuses rest-not-pending for a step that is not resting', async () => {
    const world = await restingWorld();
    const reply = await world.settle();
    assert.equal(reply.reason, 'rest-not-pending');
  });

  it('settles nothing for a version-2 step state, which reads rest null', async () => {
    const world = await restingWorld();
    await toTheGoal(world);
    world.setWorldTime(READY_AT);
    const container = world.actor._flags.fabricate['fabricate.craftingRuns'];
    const state = container.active[world.runId].steps[0].iterative;
    state.version = 2;
    delete state.rest;
    assert.equal(world.stepState().rest, undefined);
    assert.equal((await world.settle()).reason, 'rest-not-pending');
    assert.equal(world.actor.created.length, 0);
  });

  it('refuses a non-GM sender gm-required, changing nothing', async () => {
    const world = await dueWorld();
    const before = world.flag();
    const reply = await world.sendAs('player', 'settleRest');
    assert.equal(reply.reason, 'gm-required', JSON.stringify(reply));
    assert.deepEqual(world.flag(), before);
    assert.equal(world.actor.created.length, 0);
  });

  it('breaks no Tool at the end of the rest', async () => {
    const world = await restingWorld({ tools: ['tongs'] });
    const applied = [];
    const apply = world.engine._applyToolBreakage.bind(world.engine);
    world.engine._applyToolBreakage = async (...args) => {
      applied.push(args[2]);
      return apply(...args);
    };
    await toTheGoal(world);
    world.setWorldTime(READY_AT);
    assert.equal((await world.settle()).success, true);
    assert.equal(applied.length, 1, 'the Tools were used at the goal only');
    const run = historyRun(world);
    assert.equal(effectIds(run).includes('apply-tools'), false);
    assert.equal(run.steps[0].usedTools.length, 1, 'the goal usage is the step evidence');
  });

  it('lets a cancel take a resting run, forfeiting the held result', async () => {
    const world = await restingWorld();
    world.system.features.refundOnPlayerCancel = true;
    await toTheGoal(world);
    const cancelled = await world.cancel();
    assert.equal(cancelled.success, true, JSON.stringify(cancelled));
    assert.equal(cancelled.restoredCount, 1, 'the step inputs follow refundOnPlayerCancel');
    assert.equal(historyRun(world).status, 'cancelled');
    world.setWorldTime(READY_AT);
    const scan = worldScan(world);
    await scan.run();
    assert.deepEqual(scan.requests, []);
    assert.deepEqual(
      world.actor.created.flat().map((entry) => entry.name),
      ['ore'],
      'only the refund'
    );
  });

  it('has exactly one winner when a cancel races the settle', async () => {
    const world = await dueWorld();
    const [cancelled, settled] = await Promise.all([world.cancel(), world.settle()]);
    const winners = [cancelled, settled].filter((reply) => reply.success === true);
    assert.equal(winners.length, 1, JSON.stringify({ cancelled, settled }));
    const run = historyRun(world);
    const blades = world.actor.created.flat().filter((entry) => entry.name === 'blade');
    if (cancelled.success) {
      assert.equal(run.status, 'cancelled');
      assert.equal(blades.length, 0, 'the held result is forfeited');
    } else assert.equal(blades.length, 1);
  });
});

describe('the settled card and Items', () => {
  /** The cards' content and the created Items of an unrested goal and of a settled rest. */
  async function both(finisher, { tools = ['tongs'], checked = false } = {}) {
    const unrested = await restingWorld({ rest: null, tools });
    if (checked) withoutRoll(unrested);
    await toTheGoal(unrested, finisher);
    const rested = await restingWorld({ tools });
    await toTheGoal(rested, finisher);
    rested.setWorldTime(READY_AT);
    assert.equal((await rested.settle()).success, true);
    return [unrested, rested].map((world) => ({
      cards: cards(world).map((card) => card.content),
      items: world.actor.created,
    }));
  }

  /** The unrested card without the three fields the goal's routed check alone supplies. */
  function withoutRoll(world) {
    const post = world.engine._postCraftChatMessage.bind(world.engine);
    world.engine._postCraftChatMessage = (args) =>
      post({ ...args, rollValue: null, tierStep: null, check: null });
  }

  it('equal an unrested terminal for an unchecked goal, excluding nothing', async () => {
    const [unrested, rested] = await both('stoke');
    assert.equal(rested.cards.length, 1);
    assert.deepEqual(rested, unrested);
  });

  it('equal an unrested terminal for a checked goal but for the card roll fields', async () => {
    const [unrested, rested] = await both('hammer', { checked: true });
    assert.equal(rested.cards.length, 1);
    assert.deepEqual(rested, unrested);
  });
});

describe('the rest scan', () => {
  it('requests a due rest once at startup, with no tick, and settles it', async () => {
    const world = await dueWorld();
    const scan = worldScan(world);
    const results = await scan.run();
    assert.deepEqual(scan.requests, [world.runId]);
    assert.equal(results[0].result.success, true, JSON.stringify(results));
    assert.equal(world.actor.created.length, 1);
    await scan.run();
    assert.deepEqual(scan.requests, [world.runId], 'a settled rest is not requested again');
  });

  it('makes one request for two ticks back to back', async () => {
    const world = await dueWorld();
    const scan = worldScan(world);
    await Promise.all([scan.run(), scan.run()]);
    assert.deepEqual(scan.requests, [world.runId]);
    assert.equal(world.actor.created.length, 1);
  });

  it('requests nothing before readyAt', async () => {
    const world = await restingWorld();
    await toTheGoal(world);
    const scan = worldScan(world);
    await scan.run();
    assert.deepEqual(scan.requests, []);
  });

  it('requests nothing on a client that is not the active GM', async () => {
    const world = await dueWorld();
    const scan = worldScan(world, { isActiveGM: () => false });
    await scan.run();
    assert.deepEqual(scan.requests, []);
    assert.equal(world.actor.created.length, 0);
  });

  it('requests nothing for a paused resting run', async () => {
    const world = await dueWorld();
    // Only a waiting time gate pauses through the API, so the paused state is planted as stored.
    const container = world.actor._flags.fabricate['fabricate.craftingRuns'];
    container.active[world.runId].pauseState = { pausedAt: READY_AT, remainingSeconds: 0 };
    assert.ok(world.run().pauseState);
    const scan = worldScan(world);
    await scan.run();
    assert.deepEqual(scan.requests, []);
  });

  it('requests nothing for a run with an uncommitted journal', async () => {
    const world = await dueWorld();
    await world.manager.updateExecutionJournal(
      world.actor,
      world.runId,
      {
        type: 'plan',
        plan: {
          operationId: 'choice-op',
          requestId: 'choice-req',
          baseRunRevision: world.revision(),
          intent: { stepIndex: 0 },
          effects: [{ effectId: 'award-choice', kind: 'awardChoice', planned: null }],
        },
      },
      { expectedRevision: world.revision(), journal: 'awardChoiceJournal' }
    );
    const scan = worldScan(world);
    await scan.run();
    assert.deepEqual(scan.requests, []);
  });

  it('settles once after a GM changeover leaves the claim held', async () => {
    const world = await dueWorld();
    let held = true;
    const scan = worldScan(world, {
      requestSettleRest: (request, settle) => {
        if (!held) return settle(request);
        held = false;
        return { success: false, reason: 'claim-held' };
      },
    });
    await scan.run();
    assert.equal(world.actor.created.length, 0);
    await scan.run();
    assert.deepEqual(scan.requests, [world.runId, world.runId], 'requested again after claim-held');
    assert.equal(world.actor.created.length, 1, 'settled once');
    await scan.run();
    assert.equal(scan.requests.length, 2);
  });

  it('holds a run after a lasting refusal until its revision moves', async () => {
    const world = await dueWorld();
    const scan = worldScan(world, {
      requestSettleRest: () => ({ success: false, reason: 'source-actor-not-found' }),
    });
    await scan.run();
    await scan.run();
    assert.deepEqual(scan.requests, [world.runId]);
    await world.bumpRevision();
    await scan.run();
    assert.deepEqual(scan.requests, [world.runId, world.runId]);
  });

  it('never awards twice after a crash past the award and a reload', async () => {
    const world = await dueWorld();
    const complete = world.manager.completeStepSuccess.bind(world.manager);
    world.manager.completeStepSuccess = async () => {
      world.manager.completeStepSuccess = complete;
      throw new Error('connection lost');
    };
    const crashed = await world.settle();
    assert.equal(crashed.recoveryRequired, true, JSON.stringify(crashed));
    assert.equal(world.actor.created.length, 1);
    const reloaded = worldScan(world);
    await reloaded.run();
    assert.deepEqual(reloaded.requests, [], 'the uncommitted journal is never requested');
    const direct = await world.settle();
    assert.equal(direct.success, false, JSON.stringify(direct));
    assert.equal(world.actor.created.length, 1, 'awarded once');
  });

  it('never takes a run the world-time scan takes, nor the reverse', async () => {
    const world = await dueWorld();
    const run = world.run();
    assert.ok(dueRest(run, READY_AT));
    assert.equal(worldTimeDueStep(run, { worldTime: READY_AT }), null);
  });
});
