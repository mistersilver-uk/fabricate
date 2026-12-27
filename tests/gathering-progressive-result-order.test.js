/**
 * A player's award-step order on a Progressive gathering start, through the real engine: kept on
 * the start snapshot as the GM cleans it, spent by the award, fired in by complications, and read
 * from the snapshot rather than the live task, on the ready and the timed versioned paths. An
 * unversioned attempt and a task that forbids re-ordering spend the authored order.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { keptResultOrder } from '../src/systems/gatheringProgressiveAward.js';

import { authoredComplication } from './helpers/complicationFixtures.js';
import { BLIND_ENVIRONMENT_ID } from './helpers/gathering-blind-runs.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { BAIT, consumedWorld } from './helpers/gatheringConsumedWorld.js';
import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const STEPS = ['ore', 'coal', 'gem'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  STEPS.map((id) => [
    uuidOf(id),
    compendiumSourceItem({ uuid: uuidOf(id), name: id, img: `icons/${id}.webp` }),
  ])
);
const stepId = (id) => `step-${id}`;

function component(id, difficulty = 5) {
  return {
    id,
    name: id,
    img: `icons/${id}.webp`,
    registeredItemUuid: uuidOf(id),
    difficulty,
    complications: [
      authoredComplication({
        id: `${id}-awarded`,
        when: { stageAwarded: true },
        activity: 'gathering',
        effectRoll: { enabled: false, expr: '', label: '' },
        macroUuid: null,
      }),
    ],
  };
}

/** Three steps of cost 5, so a total of 5 covers exactly the first step spent. */
function world({ timed = false, task = {} } = {}) {
  const fixture = gatheringFixture({
    mode: 'progressive',
    components: STEPS.map((id) => component(id)),
    timeRequirement: timed ? { minutes: 1 } : null,
    resultGroups: [
      {
        id: 'group-steps',
        name: 'Steps',
        results: STEPS.map((id) => ({ id: stepId(id), componentId: id, quantity: 1 })),
      },
    ],
  });
  fixture.system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', awardMode: 'equal' };
  fixture.environment.rules.progressiveEvents = false;
  Object.assign(fixture.task, task);
  return fixture;
}

const checkResult = (value) => ({
  success: true,
  status: 'success',
  outcome: null,
  value,
  data: { total: value, formula: '1d20' },
});

async function attempt({ order, value = 5, timed = false, task, versioned = true, drift } = {}) {
  const fixture = world({ timed, task });
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    versioned,
    resolvedCheckResult: checkResult(value),
    rollTotal: value,
    startArgs: order === undefined ? {} : { resultOrder: order },
    ...(timed && { matureWorldTime: 300, beforeMature: drift }),
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  const { record } = result;
  const fired = result.maturedResult?.complications ?? result.response?.complications ?? [];
  return {
    awarded: result.actor.items.map((item) => item.name),
    meta: record?.checkResult?.resolutionMeta ?? null,
    snapshot: record?.economyEvidence?.runtimeSnapshot ?? null,
    fired: fired.map((entry) => entry.resultId),
    record,
  };
}

describe('a player’s order on a Progressive gathering start', () => {
  it('spends the order sent on a ready versioned start, and records it', async () => {
    const run = await attempt({ order: [stepId('gem'), stepId('ore'), stepId('coal')] });
    assert.deepEqual(run.awarded, ['gem'], 'the first step spent is the player’s first');
    assert.deepEqual(run.meta.awardedResultIds, [stepId('gem')]);
    assert.deepEqual(run.meta.resultOrder, [stepId('gem'), stepId('ore'), stepId('coal')]);
    assert.deepEqual(run.snapshot.resultOrder, [stepId('gem'), stepId('ore'), stepId('coal')]);
    assert.deepEqual(run.fired, [stepId('gem')], 'the granted step fires its complication');
  });

  it('fires complications in the order the award spent the steps', async () => {
    const run = await attempt({ order: [stepId('gem'), stepId('coal')], value: 10 });
    assert.deepEqual(run.meta.awardedResultIds, [stepId('gem'), stepId('coal')]);
    assert.deepEqual(run.fired, [stepId('gem'), stepId('coal')]);
  });

  it('spends the steps an order leaves out after it, in authored order', async () => {
    const run = await attempt({ order: [stepId('coal')], value: 15 });
    const spent = [stepId('coal'), stepId('ore'), stepId('gem')];
    assert.deepEqual(run.meta.awardedResultIds, spent);
    assert.deepEqual(run.fired, spent);
  });

  it('spends authored order with no order sent, and records none', async () => {
    const run = await attempt();
    assert.deepEqual(run.awarded, ['ore']);
    assert.ok(!Object.hasOwn(run.meta, 'resultOrder'), JSON.stringify(run.meta));
    assert.ok(!Object.hasOwn(run.snapshot, 'resultOrder'), 'the snapshot holds no order');
  });

  it('ignores the order of a task that forbids re-ordering', async () => {
    const run = await attempt({
      order: [stepId('gem')],
      task: { allowPlayerResultReorder: false },
    });
    assert.deepEqual(run.awarded, ['ore']);
    assert.ok(!Object.hasOwn(run.snapshot, 'resultOrder'), 'the snapshot holds no order');
    assert.ok(!Object.hasOwn(run.meta, 'resultOrder'), JSON.stringify(run.meta));
  });

  it('keeps a timed run’s order from its start, whatever changes before it matures', async () => {
    const drift = ({ task }) => {
      task.allowPlayerResultReorder = false;
      task.resultGroups[0].results.reverse();
    };
    const run = await attempt({ order: [stepId('coal')], timed: true, drift });
    assert.deepEqual(run.awarded, ['coal'], 'the snapshot’s order and permission decide');
    assert.deepEqual(run.meta.resultOrder, [stepId('coal')]);
  });

  it('spends authored order on an unversioned attempt', async () => {
    const run = await attempt({ order: [stepId('gem')], versioned: false });
    assert.deepEqual(run.awarded, ['ore']);
  });

  it('never stores the runtime order on the record’s task', async () => {
    const run = await attempt({ order: [stepId('gem')] });
    assert.ok(!JSON.stringify(run.record).includes('playerResultOrder'));
  });
});

describe('a start that uses items up', () => {
  it('keeps the order through the consumption it adds to the start context', async () => {
    const world = consumedWorld({
      mode: 'progressive',
      passes: true,
      requirements: [{ options: [{ quantity: 1, match: BAIT }] }],
      items: [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }],
    });
    world.world.systems[0].components.find((entry) => entry.id === 'comp-ore').difficulty = 5;
    const started = await world.world.engine.startVersionedRun({
      viewer: playerViewer,
      actor: world.world.actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      resultOrder: ['r'],
      executionGrant: { token: 'start' },
      requestId: 'request-start',
    });
    assert.equal(started.accepted, true, JSON.stringify(started.blockedReasons));
    const stored = world.run(started.runId);
    assert.ok(stored.economyEvidence.consumed, 'the start used the bait up');
    assert.deepEqual(stored.economyEvidence.runtimeSnapshot.resultOrder, ['r']);
  });
});

describe('an opaque start', () => {
  it('drops the order a blind draw was sent, so it spends the drawn task’s authored order', async () => {
    const world = economyWorld({ selectionMode: 'blind', mode: 'progressive', passes: true });
    world.world.systems[0].components.find((entry) => entry.id === 'comp-ore').difficulty = 5;
    const started = await world.world.engine.startVersionedRun({
      viewer: playerViewer,
      actor: world.world.actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: null,
      resultOrder: ['r'],
      executionGrant: { token: 'start' },
      requestId: 'request-start',
    });
    assert.equal(started.accepted, true, JSON.stringify(started.blockedReasons));
    const secret = world.world.engine._blindRunSecret(started.runId);
    assert.ok(secret?.snapshot, 'the draw keeps its snapshot in the GM-only store');
    assert.ok(!Object.hasOwn(secret.snapshot, 'resultOrder'), JSON.stringify(secret.snapshot));
    const run = world.run(started.runId);
    assert.ok(!JSON.stringify(run).includes('resultOrder'), 'the player’s run names no order');
  });
});

describe('the order the GM keeps from a start', () => {
  const task = world().task;

  it('keeps strings naming the task’s steps, once each, capped at the step count', () => {
    const sent = [7, stepId('coal'), stepId('coal'), 'unknown', null, stepId('ore'), stepId('gem')];
    assert.deepEqual(keptResultOrder(task, sent), [stepId('coal'), stepId('ore'), stepId('gem')]);
    const longer = [...STEPS.map(stepId), stepId('ore'), 'extra'];
    assert.equal(keptResultOrder(task, longer).length, STEPS.length);
  });

  it('keeps nothing from an empty, unknown or absent order, or for another mode', () => {
    for (const sent of [[], ['unknown'], null, 'step-ore', { 0: 'step-ore' }]) {
      assert.ok(keptResultOrder(task, sent) === null, JSON.stringify(sent));
    }
    const d100 = { ...task, resolutionMode: 'd100' };
    assert.ok(keptResultOrder(d100, [stepId('gem')]) === null, 'only Progressive spends an order');
    const pinned = { ...task, allowPlayerResultReorder: false };
    assert.ok(keptResultOrder(pinned, [stepId('gem')]) === null, 'forbidden re-ordering');
  });
});
