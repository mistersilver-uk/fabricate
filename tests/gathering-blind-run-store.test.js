/** The world-scoped blind-run store. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringBlindRunStore } from '../src/systems/GatheringBlindRunStore.js';

const SETTING_KEY = 'gatheringBlindRuns';

function makeStore({ isActiveGM = () => true, isRunActive = null, seed = {} } = {}) {
  let stored = seed;
  const store = new GatheringBlindRunStore({
    getSetting: () => stored,
    setSetting: async (key, value) => {
      stored = value;
      return value;
    },
    settingKey: SETTING_KEY,
    isActiveGM,
    isRunActive,
    nowWorldTime: () => 4200,
  });
  return { store, read: () => stored };
}

function record(runId, taskId, { units = 1, actorUuid = 'Actor.a' } = {}) {
  return {
    runId,
    actorUuid,
    craftingSystemId: 'system-a',
    environmentId: 'env-a',
    taskId,
    snapshot: { task: { id: taskId } },
    reservation: { environmentId: 'env-a', taskId, units, scope: 'environment' },
  };
}

test('only a client that may write the world setting can record or release a blind run', async () => {
  const player = makeStore({ isActiveGM: () => false });

  assert.equal(player.store.canWrite(), false);
  assert.equal(await player.store.reserve(record('run-1', 'task-a')), null);
  assert.deepEqual(player.read(), {}, 'a player write must never land');

  const gm = makeStore({ seed: { 'run-1': record('run-1', 'task-a') } });
  assert.equal(gm.store.canWrite(), true);
  assert.ok(await gm.store.release('run-1'));
});

test('a write preserves other runs, because setSetting replaces the whole map', async () => {
  const { store, read } = makeStore({ seed: { 'run-1': record('run-1', 'task-a') } });

  await store.reserve(record('run-2', 'task-b'));
  assert.deepEqual(Object.keys(read()).sort(), ['run-1', 'run-2']);

  const released = await store.release('run-1');
  assert.equal(released.taskId, 'task-a');
  assert.deepEqual(Object.keys(read()), ['run-2'], 'only the released run is removed');
  assert.equal(await store.release('run-1'), null, 'releasing twice is a no-op');
});

test('reserved units are summed per pool, and a run may exclude its own claim', () => {
  const { store } = makeStore({
    seed: {
      'run-1': record('run-1', 'task-a'),
      'run-2': record('run-2', 'task-a', { units: 2 }),
      'run-3': record('run-3', 'task-b'),
    },
  });

  assert.equal(store.reservedUnits({ environmentId: 'env-a', taskId: 'task-a' }), 3);
  assert.equal(
    store.reservedUnits({ environmentId: 'env-a', taskId: 'task-a', excludeRunId: 'run-2' }),
    1
  );
  assert.equal(store.reservedUnits({ environmentId: 'env-a', taskId: 'task-b' }), 1);
  assert.equal(store.reservedUnits({ environmentId: 'env-other', taskId: 'task-a' }), 0);
});

test('a reservation whose run is no longer active neither counts nor survives a prune', async () => {
  const live = new Set(['run-1']);
  const { store, read } = makeStore({
    seed: {
      'run-1': record('run-1', 'task-a'),
      'run-2': record('run-2', 'task-a'),
    },
    isRunActive: ({ runId }) => live.has(runId),
  });

  assert.equal(
    store.reservedUnits({ environmentId: 'env-a', taskId: 'task-a' }),
    1,
    'a dead run cannot hold a pool hostage'
  );
  assert.deepEqual(await store.prune(), ['run-2']);
  assert.deepEqual(Object.keys(read()), ['run-1']);
});
