/**
 * A Post-goal Rest settles once world time reaches its `readyAt` (`recipes-and-steps` § Post-goal
 * Rest): `settleRest` under the active GM's authority awards, completes, records recipe use and
 * posts the card once, and the active GM's scan requests it once per due rest.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { createIterativeRestScan, dueRest } from '../src/systems/iterative/iterativeRestScan.js';
import { worldTimeDueStep } from '../src/systems/worldTimeDueStep.js';

import {
  COOLING,
  COOLING_READY_AT as READY_AT,
  forgeRecipe,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';
import { chooseAward, macroWorld } from './helpers/iterativeMacroWorld.js';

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
    world.setWorldTime(10);
    const early = await world.settle();
    assert.equal(early.reason, 'rest-not-due', 'readyAt survives a wound-back clock');
    assert.deepEqual(early.detail, { readyAt: READY_AT });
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

  it('refuses a cancel that arrives while the settle holds the claim', async () => {
    const world = await dueWorld();
    world.system.features.refundOnPlayerCancel = true;
    let cancelling = null;
    // Sent, not awaited: the cancel queues behind the settle's claim, so the settle always wins.
    world.beforePlan(() => {
      cancelling = world.cancel();
    });
    const settled = await world.settle();
    const cancelled = await cancelling;
    assert.equal(settled.success, true, JSON.stringify(settled));
    assert.equal(cancelled?.success, false, JSON.stringify(cancelled));
    assert.equal(historyRun(world).status, 'succeeded');
    assert.deepEqual(
      world.actor.created.flat().map((entry) => entry.name),
      ['blade'],
      'the award stands and nothing is refunded'
    );
  });

  it('awards once when two settles race at one revision', async () => {
    const world = await dueWorld();
    const replies = await Promise.all([world.settle(), world.settle()]);
    const winners = replies.filter((reply) => reply.success === true);
    assert.equal(winners.length, 1, JSON.stringify(replies));
    assert.equal(world.actor.created.length, 1);
    assert.equal(world.recipeUses, 1);
    assert.equal(cards(world).length, 1);
    assert.deepEqual(effectIds(historyRun(world)), [
      'award-results',
      'finalize-iterative-step',
      'record-recipe-use',
      'post-chat',
    ]);
  });
});

describe('the settled card and Items', () => {
  /** The cards' content and the created Items of an unrested goal and of a settled rest. */
  async function both(finisher, { tools = ['tongs'], checked = false } = {}) {
    const unrested = await restingWorld({ rest: null, tools });
    const stripped = checked ? withoutRoll(unrested) : null;
    await toTheGoal(unrested, finisher);
    if (stripped) assert.equal(stripped.posted(), 1, 'the unrested card went through the stand-in');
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
    let posted = 0;
    world.overridePort({
      chat: {
        postCraftCard: (real) => (args) => {
          posted += 1;
          return real({ ...args, rollValue: null, tierStep: null, check: null });
        },
      },
    });
    return { posted: () => posted };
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

  it('archive the step evidence an unrested terminal archives', async () => {
    const unrested = await restingWorld({ rest: null, tools: ['tongs'] });
    await toTheGoal(unrested);
    const rested = await dueWorld({ tools: ['tongs'] });
    assert.equal((await rested.settle()).success, true);
    const evidence = (world) => {
      const step = historyRun(world).steps[0];
      const { status, selectedIngredientSetId, consumedIngredients, usedTools, createdResults } =
        step;
      return { status, selectedIngredientSetId, consumedIngredients, usedTools, createdResults };
    };
    assert.deepEqual(evidence(rested), evidence(unrested));
  });
});

describe('the archived step of a recipe with two ingredient sets', () => {
  /** A one-step forge recipe with a second ingredient set, which the run is started on. */
  function twoSetWorld(rest) {
    const base = forgeRecipe({ steps: 1, rest });
    const json = base.toJSON();
    const second = JSON.parse(JSON.stringify(json.ingredientSets[0]).replaceAll('set-0', 'set-1'));
    const recipe = new Recipe({ ...json, ingredientSets: [json.ingredientSets[0], second] });
    return iterativeCommandWorld({ steps: 1, rest, recipe });
  }

  it('names the chosen set, as an unrested terminal does', async () => {
    const archivedSetIds = [];
    for (const rest of [null, COOLING]) {
      const world = twoSetWorld(rest);
      const started = await world.start({ selectionPlan: { selectedIngredientSetId: 'set-1' } });
      assert.equal(started.success, true, JSON.stringify(started));
      await toTheGoal(world);
      world.setWorldTime(READY_AT);
      if (rest) assert.equal((await world.settle()).success, true);
      archivedSetIds.push(historyRun(world).steps[0].selectedIngredientSetId);
    }
    assert.deepEqual(archivedSetIds, ['set-1', 'set-1']);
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

  it('reads world time through the public nowWorldTime of a manager given no worldTime', async () => {
    const world = await dueWorld();
    const { manager } = world;
    const reads = {
      invalidateCache: (actorId) => manager.invalidateCache(actorId),
      getActiveRuns: (actor) => manager.getActiveRuns(actor),
      getActiveRun: (actor, runId) => manager.getActiveRun(actor, runId),
    };
    const requests = [];
    const scan = createIterativeRestScan({
      isActiveGM: () => true,
      requestSettleRest: async ({ runId }) => {
        requests.push(runId);
        return { success: true };
      },
    });
    await scan({ actors: [world.actor], runManager: reads });
    assert.deepEqual(requests, [], 'a manager with no clock has nothing due');
    const clocked = { ...reads, nowWorldTime: () => manager.nowWorldTime() };
    await scan({ actors: [world.actor], runManager: clocked });
    assert.deepEqual(requests, [world.runId]);
    assert.deepEqual(await scan({ actors: [world.actor], runManager: null }), []);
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

  it('requests again after claim-held', async () => {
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
    assert.equal(crashed.reason, 'operation-failed', JSON.stringify(crashed));
    assert.equal(world.actor.created.length, 1);
    const reloaded = worldScan(world);
    await reloaded.run();
    assert.deepEqual(reloaded.requests, [], 'the uncommitted journal is never requested');
    const direct = await world.settle();
    assert.equal(direct.success, false, JSON.stringify(direct));
    assert.equal(world.actor.created.length, 1, 'awarded once');
  });

  it('is never taken by the world-time scan, which skips a resting run', async () => {
    const world = await dueWorld();
    const run = world.run();
    assert.ok(dueRest(run, READY_AT));
    assert.equal(worldTimeDueStep(run, { worldTime: READY_AT }), null);
  });

  for (const reason of [
    'stale-run',
    'claim-held',
    'queue-timeout',
    'active-gm-required',
    'recovery-pending',
    'authority-unavailable',
    'rest-not-due',
    'recovery-required',
    'ledger-missing',
    'ledger-ambiguous',
    'claim-release-failed',
    'claim-mismatch',
    'secure-random-unavailable',
    'reconstruction-failed',
    'reconstruction-unavailable',
  ]) {
    it(`requests a rest again at the next trigger after ${reason}`, async () => {
      const world = await dueWorld();
      let refused = false;
      const scan = worldScan(world, {
        requestSettleRest: (request, settle) => {
          if (refused) return settle(request);
          refused = true;
          return { success: false, reason };
        },
      });
      await scan.run();
      await scan.run();
      assert.deepEqual(scan.requests, [world.runId, world.runId]);
      assert.equal(world.actor.created.length, 1, 'settled once');
    });
  }

  it('reads nothing on a client that is not the active GM', async () => {
    const world = await dueWorld();
    const reads = [];
    const runManager = {
      invalidateCache: (...args) => {
        reads.push(['invalidateCache', ...args]);
      },
      getActiveRuns: (...args) => {
        reads.push(['getActiveRuns', ...args]);
        return [];
      },
    };
    const scan = createIterativeRestScan({
      isActiveGM: () => false,
      requestSettleRest: () => assert.fail('a player client requests nothing'),
    });
    assert.deepEqual(await scan({ actors: [world.actor], runManager, worldTime: READY_AT }), []);
    assert.deepEqual(reads, []);
  });

  it('reads whether it is the active GM before each request', async () => {
    const world = await restingWorld();
    const second = await world.secondRun();
    assert.ok(second, 'the second run started');
    for (const runId of [world.runId, second]) {
      assert.equal((await world.take('blast', { runId })).success, true);
      const goal = await world.take('stoke', { runId });
      assert.deepEqual(goal.iterative?.rest, { readyAt: READY_AT }, JSON.stringify(goal));
    }
    world.setWorldTime(READY_AT);
    let reads = 0;
    const scan = worldScan(world, { isActiveGM: () => (reads += 1) <= 2 });
    await scan.run();
    assert.equal(scan.requests.length, 1, 'the second request sees the changeover');
  });

  it('awards once when the active GM changes while the old GM settles', async () => {
    const world = await dueWorld();
    let oldIsActive = true;
    const oldGM = worldScan(world, { isActiveGM: () => oldIsActive });
    const newGM = worldScan(world, { isActiveGM: () => !oldIsActive });
    let newScan = null;
    // The changeover lands while the old GM's settle holds the claim; the new GM scans at once.
    world.beforePlan(() => {
      oldIsActive = false;
      newScan = newGM.run();
    });
    const [old] = await oldGM.run();
    const [late] = await newScan;
    assert.equal(old.result.success, true, JSON.stringify(old));
    assert.equal(late?.result.success, false, JSON.stringify(late));
    await newGM.run();
    assert.deepEqual(newGM.requests, [world.runId], 'a settled rest is not requested again');
    assert.equal(world.actor.created.length, 1, 'awarded once');
    assert.equal(world.recipeUses, 1);
    assert.equal(cards(world).length, 1);
  });
});

describe('result macros on a rested award (#3020)', () => {
  /** Each macro call of one step ended by `finisher`, unrested or after its rest, then its pick. */
  async function macroCalls(finisher, rested) {
    const world = macroWorld({ choice: true, tools: ['tongs'], ...(rested && { rest: COOLING }) });
    assert.equal((await world.start()).success, true);
    await toTheGoal(world, finisher);
    if (rested) {
      world.setWorldTime(READY_AT);
      assert.equal((await world.settle()).success, true);
    }
    assert.equal((await chooseAward(world, ['gem'])).success, true);
    assert.equal(world.seen.length, 2, 'the award, then the late pick');
    return { world, award: world.seen[0], pick: world.seen[1] };
  }

  /** Every `rest` key dropped, the one way the rested recipe differs from the unrested one. */
  const restless = (value) =>
    JSON.parse(JSON.stringify(value, (key, v) => (key === 'rest' ? undefined : v)));
  const view = ({ context, iterative }) => ({
    iterative,
    step: restless(context.step),
    recipe: restless(context.recipe),
    tools: context.resolvedTools.map(({ item }) => item?.uuid),
  });

  it('an unchecked end reads the same context unrested, after its rest and on a late pick', async () => {
    const unrested = await macroCalls('stoke', false);
    const rested = await macroCalls('stoke', true);
    assert.deepEqual(view(rested.award), view(unrested.award));
    assert.deepEqual(view(unrested.award).tools, ['Actor.smith.Item.tongs-0']);
    for (const { award } of [unrested, rested]) {
      assert.deepEqual(award.context.checkResult, { resolutionMeta: { disposition: 'success' } });
    }
    for (const { award, pick } of [unrested, rested]) {
      assert.deepEqual(pick.iterative, award.iterative, 'a late pick reads the same facts');
      assert.equal(pick.context.checkResult, null);
    }
  });

  it("a checked end's rested award loses only checkResult's roll, never iterative.check", async () => {
    const unrested = await macroCalls('hammer', false);
    const rested = await macroCalls('hammer', true);
    const { checkResult } = unrested.award.context;
    assert.equal(checkResult.data.total, 15, 'the unrested award carries the roll');
    assert.deepEqual(rested.award.context.checkResult, {
      resolutionMeta: checkResult.resolutionMeta,
    });
    assert.deepEqual(view(rested.award), view(unrested.award));
    const state = historyRun(rested.world).steps[0].iterative;
    const terminal = state.log.find((entry) => entry.attempt === state.terminal.attempt);
    assert.deepEqual(rested.award.iterative.check, terminal.check);
    assert.deepEqual(terminal.check, { success: true, outcomeId: 'hit', value: 15 });
  });

  it('runs no macro when Property macros is on at hold-rest and off at settleRest', async () => {
    const world = macroWorld({ rest: COOLING });
    assert.equal((await world.start()).success, true);
    await toTheGoal(world);
    world.system.features.propertyMacros = false;
    world.setWorldTime(READY_AT);
    assert.equal((await world.settle()).success, true);
    assert.equal(world.actor.created.length, 1, 'the award still happened');
    assert.deepEqual(world.seen, []);
  });
});
