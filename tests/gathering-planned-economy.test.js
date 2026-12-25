/**
 * A versioned run resolves its stamina cost and node unit before its journal is written, records
 * them with each pool's write sequence in `planned`, and moves each pool by a keyed write. An
 * opaque-blind node's plan and key live in its GM-only record, never on the actor.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { applyFaithfulWrite } from './helpers/forcedDeletion.js';
import {
  BLIND_ENVIRONMENT_ID,
  BLIND_SYSTEM_ID,
  blindActor,
  blindLibraryTask,
  makeBlindWorld,
} from './helpers/gathering-blind-runs.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';

const TASK_ID = 'task-silver';
const START_OP = 'start-operation';
const EXECUTE_OP = 'execute-operation';

/** An actor whose flag writes merge as Foundry merges them, holding a full stamina pool. */
function mergingActor() {
  const actor = blindActor();
  actor.flags.fabricate.gatheringState = {
    stamina: { [BLIND_SYSTEM_ID]: { current: 10, max: 10 } },
  };
  actor.setFlag = async function setFlag(namespace, key, value) {
    applyFaithfulWrite(this.flags, `${namespace}.${key}`, structuredClone(value));
    return this;
  };
  return actor;
}

function economyWorld({ selectionMode = 'targeted', depletionTiming = 'onStart' } = {}) {
  const task = { ...blindLibraryTask({ minutes: null, depletionTiming }), staminaCost: 3 };
  const world = makeBlindWorld({
    tasks: [task],
    actor: mergingActor(),
    slice: { economy: { nodes: { enabled: true }, stamina: { enabled: true, max: '10' } } },
  });
  world.environments[0].selectionMode = selectionMode;
  world.engine.installVersionedRunAuthority({
    consumeExecutionGrant: async (_grant, context) => ({
      operationId: context.operation === 'start' ? START_OP : EXECUTE_OP,
    }),
  });
  const start = () =>
    world.engine.startVersionedRun({
      viewer: playerViewer,
      actor: world.actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: selectionMode === 'blind' ? null : TASK_ID,
      executionGrant: { token: 'start' },
      requestId: 'request-start',
    });
  const execute = (started) =>
    world.engine.executeVersionedStage({
      actor: world.actor,
      runId: started.runId,
      expectedRevision: started.run.runRevision,
      executionGrant: { token: 'execute' },
      requestId: 'request-execute',
    });
  const stamina = () => world.actor.flags.fabricate.gatheringState.stamina[BLIND_SYSTEM_ID];
  const node = () => world.environments[0].nodeRuntime[TASK_ID];
  const economyEffect = (run) =>
    run.executionJournal.effects.find((effect) => effect.effectId === 'economy');
  return { world, start, execute, stamina, node, economyEffect };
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
