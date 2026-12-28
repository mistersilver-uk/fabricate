/**
 * A versioned run resolves its stamina cost and node unit before its journal is written, records
 * them with each pool's write sequence in `planned`, and moves each pool by a keyed write. An
 * opaque-blind node's plan and key live in its GM-only record, never on the actor.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';

import { BLIND_ENVIRONMENT_ID, BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import {
  COST,
  economyWorld as baseWorld,
  EXECUTE_OP,
  START_OP,
  TASK_ID,
} from './helpers/gatheringEconomyWorld.js';

function economyWorld(options = {}) {
  const economyEffect = (run) =>
    run.executionJournal.effects.find((effect) => effect.effectId === 'economy');
  return { ...baseWorld(options), economyEffect };
}

test('a versioned start plans its cost and node with their sequences, then writes them keyed', async () => {
  const { world, start, stamina, node, economyEffect } = economyWorld();
  const started = await start();
  assert.equal(started.state, 'ready');
  const run = world.runManager.getRun(world.actor, started.runId);
  assert.deepEqual(economyEffect(run).planned, {
    phase: 'waitingStart',
    stamina: { systemId: BLIND_SYSTEM_ID, cost: 3, base: 3, seq: 0 },
    node: {
      scope: 'environment',
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      interactableRef: null,
      units: 1,
      seq: 0,
    },
  });
  assert.deepEqual(
    [stamina().current, stamina().poolWriteSeq, stamina().poolWriteKey, stamina().poolWriteChange],
    [7, 1, `${START_OP}:economy:stamina`, -3]
  );
  assert.deepEqual([node().current, node().poolWriteKey], [1, `${START_OP}:economy:node`]);
  assert.deepEqual(economyEffect(run).receipt.stamina, { spent: 3, base: 3, charged: 3 });
});

test('the start charges the cost its gate checked, resolving it once', async () => {
  const { world, start, stamina } = economyWorld();
  const costs = [3, 5];
  let resolved = 0;
  world.richState._effectiveStaminaCost = async () => {
    resolved += 1;
    return costs.shift();
  };
  await start();
  assert.equal(resolved, 1);
  assert.equal(stamina().current, 7);
});

test('the terminal commit of a started run plans no stamina and spends none again', async () => {
  const { world, start, execute, stamina, economyEffect } = economyWorld();
  const started = await start();
  await execute(started);
  const run = world.runManager.getRun(world.actor, started.runId);
  assert.deepEqual(economyEffect(run).planned, {
    phase: 'timedMaturity',
    stamina: null,
    node: null,
    startStamina: { spent: 3, base: 3, charged: 3 },
    // The node its start took, which the terminal journal replacing the start's would lose.
    startNode: {
      taskId: TASK_ID,
      scope: 'environment',
      consumed: 1,
      remaining: 1,
      authoritative: true,
    },
  });
  assert.equal(stamina().current, 7);
  assert.equal(stamina().poolWriteSeq, 1);
});

test('an opaque-blind node is planned in its GM record under a key unrelated to the run', async () => {
  const { world, start, execute, node, economyEffect } = economyWorld({ selectionMode: 'blind' });
  const plans = [];
  const planNode = world.blindStore.planNode.bind(world.blindStore);
  world.blindStore.planNode = async (runId, plan) => {
    const record = await planNode(runId, plan);
    plans.push(structuredClone(world.blindStore.get(runId)));
    return record;
  };
  const started = await start();
  const startPlan = economyEffect(world.runManager.getRun(world.actor, started.runId)).planned;
  assert.equal(startPlan.node, null, 'a blind start only reserves its node');
  await execute(started);

  const run = world.runManager.getRun(world.actor, started.runId);
  assert.equal(economyEffect(run).planned.node, null, 'the actor journal never names the pool');
  assert.equal(plans.length, 1);
  assert.deepEqual(plans[0].nodePlan, {
    scope: 'environment',
    environmentId: BLIND_ENVIRONMENT_ID,
    taskId: TASK_ID,
    interactableRef: null,
    units: 1,
    seq: 0,
  });
  assert.equal(node().current, 1);
  assert.equal(node().poolWriteKey, plans[0].nodeWriteKey);
  const stored = JSON.stringify(world.environments) + JSON.stringify([...world.settings.values()]);
  for (const operationId of [START_OP, EXECUTE_OP]) {
    assert.ok(!stored.includes(operationId), 'no setting holds an operation id');
  }
  assert.ok(!JSON.stringify(world.actor.flags).includes(plans[0].nodeWriteKey));
});

test('two runs of one blind task use unrelated node keys', async () => {
  const keys = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { start, execute, node } = economyWorld({ selectionMode: 'blind' });
    await execute(await start());
    keys.push(node().poolWriteKey);
  }
  assert.notEqual(keys[0], keys[1]);
});

test('a later commit whose start recorded no economy charges nothing', async () => {
  const { world } = economyWorld();
  const task = world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID].tasks[0];
  const plan = (startCommit) =>
    world.richState.planAcceptedAttempt({
      actor: world.actor,
      system: world.systems[0],
      environment: world.environments[0],
      task,
      cost: COST,
      phase: 'timedMaturity',
      outcome: { status: 'succeeded' },
      startCommit,
    });
  assert.equal((await plan({})).stamina, null);
  assert.equal((await plan(null)).stamina?.cost, COST, 'a commit with no start does charge');
});

test('a blind record from before node keys gets one, which its node write lands under', async () => {
  const { world, start, execute, node } = economyWorld({ selectionMode: 'blind' });
  const started = await start();
  const records = world.settings.get(SETTING_KEYS.GATHERING_BLIND_RUNS);
  delete records[started.runId].nodeWriteKey;
  const planNode = world.blindStore.planNode.bind(world.blindStore);
  const stored = [];
  world.blindStore.planNode = async (runId, plan) => {
    const record = await planNode(runId, plan);
    stored.push(structuredClone(world.blindStore.get(runId)));
    return record;
  };
  await execute(started);
  assert.match(stored[0]?.nodeWriteKey ?? '', /^blind-node:/);
  assert.equal(node().poolWriteKey, stored[0].nodeWriteKey);
});
