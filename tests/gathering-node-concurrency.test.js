/**
 * Overlapping node-pool writers in a world whose setting and behaviour writes show only once
 * acknowledged. Each case also runs with the queue bypassed, to prove the world would lose the
 * update the queue keeps.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringNodeService } from '../src/systems/GatheringNodeService.js';

import {
  bypassStoreQueue,
  createPoolWorld,
  POOL_SYSTEM,
  poolServices,
} from './helpers/gatheringPoolWorld.js';

const HOUR = 3600;
const manual = { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } };

function poolEnvironment(id, nodeRuntime = {}) {
  return { id, craftingSystemId: POOL_SYSTEM, name: id, enabled: false, nodeRuntime };
}

function nodesConfig(nodes = manual) {
  const tasks = ['task-a', 'task-b'].map((id) => ({ id, name: id, nodes }));
  return { systems: { [POOL_SYSTEM]: { economy: { nodes: { enabled: true } }, tasks } } };
}

function attempt(environmentId, taskId, actorId) {
  return {
    actor: { id: actorId, uuid: `Actor.${actorId}` },
    system: { id: POOL_SYSTEM },
    environment: { id: environmentId, craftingSystemId: POOL_SYSTEM },
    task: { id: taskId, nodes: manual },
    outcome: { status: 'succeeded' },
  };
}

async function twoCharactersOnePool(bypass) {
  const world = createPoolWorld();
  const { store, service } = poolServices(world, {
    environments: [poolEnvironment('env-1')],
    config: nodesConfig(),
  });
  if (bypass) bypassStoreQueue(store);
  const evidence = await world.settle(
    service.commitAcceptedAttempt(attempt('env-1', 'task-a', 'a1')),
    service.commitAcceptedAttempt(attempt('env-1', 'task-a', 'a2'))
  );
  return { store, evidence };
}

test('two characters depleting one pool both land and report distinct remaining counts', async () => {
  const { store, evidence } = await twoCharactersOnePool(false);
  assert.equal(store.get('env-1').nodeRuntime['task-a'].current, 1);
  assert.deepEqual(
    evidence.map((entry) => entry.node.remaining),
    [2, 1]
  );
  assert.ok(evidence.every((entry) => entry.node.consumed === 1));
});

test('with the queue bypassed one of the two depletions is lost', async () => {
  const { store, evidence } = await twoCharactersOnePool(true);
  assert.equal(store.get('env-1').nodeRuntime['task-a'].current, 2);
  assert.deepEqual(
    evidence.map((entry) => entry.node.remaining),
    [2, 2]
  );
});

async function twoPoolsOneSetting(bypass) {
  const world = createPoolWorld();
  const { store, service } = poolServices(world, {
    environments: [poolEnvironment('env-1'), poolEnvironment('env-2')],
    config: nodesConfig(),
  });
  if (bypass) bypassStoreQueue(store);
  await world.settle(
    service.commitAcceptedAttempt(attempt('env-1', 'task-a', 'a1')),
    service.commitAcceptedAttempt(attempt('env-2', 'task-b', 'a2'))
  );
  return [store.get('env-1').nodeRuntime['task-a'], store.get('env-2').nodeRuntime['task-b']];
}

test('depletions of two pools stored in one setting both land', async () => {
  const [first, second] = await twoPoolsOneSetting(false);
  assert.equal(first?.current, 2);
  assert.equal(second?.current, 2);
});

test('with the queue bypassed a depletion of the other pool is lost', async () => {
  const [first, second] = await twoPoolsOneSetting(true);
  assert.ok(!first || !second, 'the later list write drops the earlier pool');
});

async function depletionDuringRespawnRoll(bypass) {
  const world = createPoolWorld();
  const respawn = {
    policy: 'overTime',
    gainMode: 'expression',
    intervalSeconds: HOUR,
    amountExpression: '1',
  };
  const nodes = { enabled: true, max: 3, current: 3, respawn };
  const stored = {
    'task-a': { ...nodes, current: 1, respawn: { ...respawn, lastEvaluatedWorldTime: 0 } },
  };
  let depletion = null;
  const { store, service } = poolServices(world, {
    environments: [poolEnvironment('env-1', stored)],
    config: nodesConfig(nodes),
    // The depletion starts while the respawn is still rolling.
    evaluateExpression: async () => {
      depletion ??= service.commitAcceptedAttempt({
        ...attempt('env-1', 'task-a', 'a1'),
        task: { id: 'task-a', nodes },
      });
      await new Promise((resolve) => setImmediate(resolve));
      return 1;
    },
  });
  if (bypass) bypassStoreQueue(store);
  const respawned = service.respawnNodes({ environment: store.get('env-1'), worldTime: HOUR });
  await world.settle(respawned, new Promise((resolve) => setImmediate(resolve)));
  await world.settle(depletion);
  return store.get('env-1').nodeRuntime['task-a'];
}

test('a depletion landing during a respawn roll is kept by the respawn write', async () => {
  const node = await depletionDuringRespawnRoll(false);
  assert.equal(node.current, 1, 'one unit regained and one taken from the stored 1');
  assert.equal(node.respawn.lastEvaluatedWorldTime, HOUR);
});

test('with the queue bypassed the depletion is lost under the respawn write', async () => {
  const node = await depletionDuringRespawnRoll(true);
  assert.equal(node.current, 2, 'the stored 1 plus one regained, the depletion gone');
});

/** One unlinked interactable whose behaviour writes show only once acknowledged. */
async function oneInteractablePool(bypass) {
  const world = createPoolWorld();
  const visible = {
    interactableType: 'gatheringTask',
    taskNodeLink: 'unlinked',
    node: { ...manual },
  };
  const behavior = {
    type: 'fabricate.interactable',
    get system() {
      return structuredClone(visible);
    },
  };
  const gm = world.settings({});
  let reads = 0;
  // With `bypass` each read of the scene id is new, so every turn has its own queue key.
  const ref = {
    get sceneId() {
      reads += 1;
      return bypass ? `scene#${reads}` : 'scene';
    },
    regionId: 'region',
    behaviorId: 'behavior',
  };
  const service = new GatheringNodeService({
    getConfig: () => ({ systems: {} }),
    resolveRegionBehavior: () => behavior,
    writeInteractableBehavior: async (_ref, patch) => {
      await gm.setSetting('behavior', patch);
      Object.assign(visible, structuredClone(patch));
    },
  });
  const receipts = await world.settle(
    service._depleteInteractablePool(ref),
    service._depleteInteractablePool(ref)
  );
  return { node: visible.node, receipts };
}

test('two depletions of one interactable pool both land', async () => {
  const { node, receipts } = await oneInteractablePool(false);
  assert.equal(node.current, 1);
  assert.deepEqual(
    receipts.map((receipt) => receipt.node.current),
    [2, 1]
  );
});

test('with the queue bypassed one interactable depletion is lost', async () => {
  const { node } = await oneInteractablePool(true);
  assert.equal(node.current, 2);
});
