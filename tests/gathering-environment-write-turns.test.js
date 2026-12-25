/**
 * Every environment writer goes through the store's queue: overlapping changes to one world list,
 * in a world whose setting writes show only once acknowledged, all land. The same overlap with the
 * queue bypassed proves the world would lose them.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringRealmStore } from '../src/systems/GatheringRealmStore.js';

import {
  bypassStoreQueue,
  createPoolWorld,
  OTHER_SYSTEM,
  POOL_SYSTEM,
  poolServices,
} from './helpers/gatheringPoolWorld.js';

const manual = { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } };

function world({ bypass }) {
  const pool = createPoolWorld();
  const environment = {
    id: 'env-1',
    craftingSystemId: POOL_SYSTEM,
    name: 'Old name',
    enabled: true,
    compositionMode: 'manual',
    enabledTaskIds: ['task-a'],
    includedRealmIds: ['r1', 'r2'],
    nodeRuntime: { 'task-b': { ...manual, current: 0 } },
  };
  const tasks = ['task-a', 'task-b'].map((id) => ({ id, name: id, nodes: manual }));
  const services = poolServices(pool, {
    environments: [environment],
    config: { systems: { [POOL_SYSTEM]: { economy: { nodes: { enabled: true } }, tasks } } },
    realms: [{ id: 'r1' }, { id: 'r2' }],
  });
  if (bypass) bypassStoreQueue(services.store);
  return { pool, ...services };
}

/** Start every writer before any write is acknowledged, then settle them all. */
async function overlap(bypass) {
  const { pool, store, service } = world({ bypass });
  const imported = {
    id: 'imported',
    craftingSystemId: OTHER_SYSTEM,
    name: 'Imported',
    enabled: false,
    selectionMode: 'targeted',
  };
  await pool.settle(
    store.update('env-1', { name: 'New name' }),
    store.update('env-1', { enabled: false }),
    new GatheringRealmStore({ warn: () => {} })._stripRealmFromEnvironments('r1', store),
    store.replaceForSystem(OTHER_SYSTEM, [imported]),
    service.updateConditions({ environmentId: 'env-1', conditions: { weather: 'storm' } })
  );
  return { list: store.list(), env: store.get('env-1') };
}

test('a rename, toggle, realm strip, import and condition change overlapping: all land', async () => {
  const { list, env } = await overlap(false);
  assert.equal(env.name, 'New name', 'the rename');
  assert.equal(env.enabled, false, 'the toggle');
  assert.deepEqual(env.includedRealmIds, ['r2'], 'the realm strip');
  assert.ok(
    list.some((entry) => entry.id === 'imported'),
    'the import'
  );
  assert.equal(env.conditions.weather, 'storm', 'the condition change');
});

test('with the queue bypassed the same overlap loses changes', async () => {
  const { list, env } = await overlap(true);
  const landed = [
    env.name === 'New name',
    env.enabled === false,
    env.includedRealmIds?.length === 1,
    list.some((entry) => entry.id === 'imported'),
    env.conditions?.weather === 'storm',
  ];
  assert.ok(landed.filter(Boolean).length < landed.length, 'the world hides unacknowledged writes');
});

test('a change that awaits is refused, and the queue goes on', async () => {
  const { pool, store } = world({ bypass: false });
  await assert.rejects(
    store.mutate(async (list) => list),
    TypeError
  );
  await assert.rejects(
    store.patchNodeRuntime('env-1', async (runtime) => runtime),
    TypeError
  );
  await pool.settle(store.update('env-1', { name: 'After' }));
  assert.equal(store.get('env-1').name, 'After');
});

test('an edited count for an unstored pool is stored whole', async () => {
  const { pool, store } = world({ bypass: false });
  const node = { enabled: true, max: 3, current: 1, respawn: { policy: 'manual' } };
  await pool.settle(store.update('env-1', {}, { nodeCounts: { 'task-a': node } }));
  const stored = store.get('env-1').nodeRuntime['task-a'];
  assert.equal(stored.current, 1);
  assert.equal(stored.max, 3);
});

test('a condition change for an environment removed in an earlier turn writes nothing', async () => {
  const { pool, store, service, hooks } = world({ bypass: false });
  const [, updated] = await pool.settle(
    store.mutate((list) => list.filter((env) => env.id !== 'env-1')),
    service.updateConditions({ environmentId: 'env-1', conditions: { weather: 'storm' } })
  );
  assert.equal(updated, null);
  assert.deepEqual(hooks, [], 'no conditions hook fires');
  assert.equal(store.get('env-1'), null);
});

test('a realm strip reads the list only inside the store turn', async () => {
  const { pool, store } = world({ bypass: false });
  store.list = () => {
    throw new Error('read outside the turn');
  };
  const [repaired] = await pool.settle(
    new GatheringRealmStore({ warn: () => {} })._stripRealmFromEnvironments('r1', store)
  );
  assert.equal(repaired, 1);
  assert.deepEqual(store.get('env-1').includedRealmIds, ['r2']);
});
