/**
 * The fixed-amount and refill respawn rules through the real store, the rich-state service and
 * the world-time pass, in a world whose writes show only once acknowledged. A row about
 * overlapping writers also runs with the queue bypassed, to prove the world would lose a write.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { GatheringNodeService } from '../src/systems/GatheringNodeService.js';
import { GatheringWorldTimeProcessor } from '../src/systems/GatheringWorldTimeProcessor.js';

import {
  bypassStoreQueue,
  createPoolWorld,
  POOL_SYSTEM,
  poolServices,
} from './helpers/gatheringPoolWorld.js';

const HOUR = 3600;
const fixed = (gainAmount) => ({ gainMode: 'guaranteed', gainAmount });
const refill = { gainMode: 'refill' };

/** A task's respawn every hour by `rule`. */
const respawnBy = (rule) => ({ policy: 'overTime', intervalSeconds: HOUR, ...rule });

/** Its gathering config, with nodes switched on unless `enabled` is false. */
function config(rule, { max = 5, enabled = true } = {}) {
  const nodes = { enabled: true, max, current: max, respawn: respawnBy(rule) };
  const tasks = [{ id: 'task-a', name: 'task-a', nodes }];
  return { systems: { [POOL_SYSTEM]: { economy: { nodes: { enabled } }, tasks } } };
}

/** One environment whose stored pool holds `current` and no amount, anchored at 0. */
function world(rule, { current = 0, max = 5, enabled = true, bypass = false } = {}) {
  const gated = createPoolWorld();
  const stored = {
    enabled: true,
    max,
    current,
    respawn: { ...respawnBy({ gainMode: 'guaranteed' }), lastEvaluatedWorldTime: 0 },
  };
  const environment = {
    id: 'env-1',
    craftingSystemId: POOL_SYSTEM,
    name: 'env-1',
    enabled: false,
    nodeRuntime: { 'task-a': stored },
  };
  const services = poolServices(gated, {
    environments: [environment],
    config: config(rule, { max, enabled }),
  });
  if (bypass) bypassStoreQueue(services.store);
  const pool = () => services.store.get('env-1').nodeRuntime['task-a'];
  const respawn = (hours) =>
    services.service.respawnNodes({
      environment: services.store.get('env-1'),
      worldTime: hours * HOUR,
    });
  const deplete = () =>
    services.service.commitAcceptedAttempt({
      actor: { id: 'a1', uuid: 'Actor.a1' },
      system: { id: POOL_SYSTEM },
      environment: { id: 'env-1', craftingSystemId: POOL_SYSTEM },
      task: { id: 'task-a', nodes: config(rule, { max }).systems[POOL_SYSTEM].tasks[0].nodes },
      outcome: { status: 'succeeded' },
    });
  const editRule = (next) =>
    gated.settle(services.seam.setSetting(SETTING_KEYS.GATHERING_CONFIG, config(next, { max })));
  return { ...services, gated, pool, respawn, deplete, editRule };
}

test("a stored pool takes its task's amount and refill as time passes", async () => {
  const twos = world(fixed(2));
  await twos.gated.settle(twos.respawn(1));
  assert.equal(twos.pool().current, 2);
  await twos.gated.settle(twos.respawn(2));
  assert.equal(twos.pool().current, 4);
  const full = world(refill, { current: 1 });
  await full.gated.settle(full.respawn(1));
  assert.equal(full.pool().current, 5);
});

test("an edit to the task's rule reaches a pool already stored", async () => {
  for (const [next, expected] of [
    [fixed(3), 4],
    [refill, 5],
  ]) {
    const edited = world(fixed(1), { max: 5 });
    await edited.gated.settle(edited.respawn(1));
    assert.equal(edited.pool().current, 1);
    await edited.editRule(next);
    await edited.gated.settle(edited.respawn(2));
    assert.equal(edited.pool().current, expected, next.gainMode);
  }
});

/** A depletion and a respawn of a pool at 2 of 6, the second started once the first is queued. */
async function overlap(rule, order, bypass = false) {
  const pool = world(rule, { current: 2, max: 6, bypass });
  const [first, second] =
    order === 'depletion first' ? [pool.deplete, pool.respawn] : [pool.respawn, pool.deplete];
  const started = first(1);
  await new Promise((resolve) => setImmediate(resolve));
  await pool.gated.settle(started, second(1));
  return pool.pool().current;
}

test('a depletion queued before the respawn turn is counted in it', async () => {
  assert.equal(await overlap(fixed(2), 'depletion first'), 3, 'min(max, count - 1 + N)');
  assert.equal(await overlap(refill, 'depletion first'), 6);
  assert.notEqual(await overlap(fixed(2), 'depletion first', true), 3, 'the bypass control');
});

test('a depletion queued after the respawn turn is kept', async () => {
  assert.equal(await overlap(refill, 'respawn first'), 5, 'max - 1');
  assert.equal(await overlap(fixed(2), 'respawn first'), 3);
  assert.notEqual(await overlap(refill, 'respawn first', true), 5, 'the bypass control');
});

/** A restock to 1 queued before a respawn of an empty pool that adds 2. */
async function restockThenRespawn(bypass) {
  const pool = world(fixed(2), { bypass });
  const restock = pool.service.restockNode({
    environmentId: 'env-1',
    taskId: 'task-a',
    current: 1,
  });
  await pool.gated.settle(restock, pool.respawn(1));
  return pool.pool().current;
}

test('a GM restock queued before the respawn turn is kept', async () => {
  assert.equal(await restockThenRespawn(false), 3);
  assert.notEqual(await restockThenRespawn(true), 3, 'the bypass control');
});

test('the respawn hook carries the gain added and no rolls', async () => {
  for (const [rule, current, amount] of [
    [fixed(2), 4, 1],
    [refill, 1, 4],
  ]) {
    const pool = world(rule, { current });
    await pool.gated.settle(pool.respawn(3));
    const fired = pool.hooks.filter((hook) => hook.name === 'fabricate.gathering.nodeRespawned');
    assert.equal(fired.length, 1, rule.gainMode);
    assert.equal(fired[0].payload.amount, amount, rule.gainMode);
    assert.equal(fired[0].payload.current, 5, rule.gainMode);
    assert.equal(Object.hasOwn(fired[0].payload, 'rolls'), false, rule.gainMode);
  }
});

test('nodes switched on after five intervals off grant the whole backlog on the first tick', async () => {
  const pool = world(fixed(1), { max: 10, enabled: false });
  const processor = new GatheringWorldTimeProcessor({
    richState: pool.service,
    environmentStore: pool.store,
    enabledGatheringSystems: () => new Map([[POOL_SYSTEM, { id: POOL_SYSTEM }]]),
  });
  await pool.gated.settle(processor._processNodeRespawn(5 * HOUR));
  assert.equal(pool.pool().current, 0, 'nothing while nodes are off');
  await pool.gated.settle(
    pool.seam.setSetting(SETTING_KEYS.GATHERING_CONFIG, config(fixed(1), { max: 10 }))
  );
  await pool.gated.settle(processor._processNodeRespawn(5 * HOUR));
  assert.equal(pool.pool().current, 5);
});

/** An interactable whose own pool a macro stored raw with `rule`, in one scene. */
function rawInteractable(rule) {
  const behavior = {
    id: 'b1',
    type: 'fabricate.interactable',
    system: {
      interactableType: 'gatheringTask',
      sourceUuid: 'Compendium.fabricate.tasks.task-a',
      systemId: POOL_SYSTEM,
      taskId: 'task-a',
      taskNodeLink: 'unlinked',
      node: {
        enabled: true,
        max: 5,
        current: 0,
        respawn: { ...respawnBy(rule), lastEvaluatedWorldTime: 0 },
      },
    },
  };
  const region = { id: 'r1', behaviors: [behavior] };
  const scene = { id: 's1', regions: [region] };
  behavior.parent = region;
  region.parent = scene;
  return { behavior, scene };
}

test("an interactable's raw pool gains one node per interval whatever its rule says", async () => {
  const previous = globalThis.Hooks;
  Object.assign(globalThis, { Hooks: { callAll: () => {} } });
  try {
    for (const rule of [fixed(3), refill]) {
      const { behavior, scene } = rawInteractable(rule);
      const nodes = new GatheringNodeService({
        getConfig: () => ({ systems: {} }),
        resolveRegionBehavior: () => behavior,
        nodesEnabled: () => true,
      });
      const processor = new GatheringWorldTimeProcessor({
        richState: nodes,
        scenes: () => [scene],
        applyInteractableBehaviorUpdate: async (_ref, update) => {
          behavior.system = { ...behavior.system, ...structuredClone(update.system) };
        },
      });
      await processor._processInteractableNodeRespawn(2 * HOUR);
      assert.equal(behavior.system.node.current, 2, rule.gainMode);
    }
  } finally {
    Object.assign(globalThis, { Hooks: previous });
  }
});
