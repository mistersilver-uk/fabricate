/**
 * The library lookup for a run with no start snapshot task reads the gathering config once, and a
 * run that has one reads it not at all: the engine, the listing and the Journal ask for every run.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { GATHERING_SYSTEM_MODE_VERSION } from '../src/systems/gatheringResolutionMode.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

const SYSTEM = 'sys-1';
const drops = [{ id: 'd1', componentId: 'c1', quantity: 1, dropRate: 50, enabled: true }];
const TASKS = [
  {
    id: 'marked',
    name: 'Marked',
    dropRows: drops,
    modeSwitchOff: { mode: 'routed', reason: 'otherMode' },
  },
  { id: 'authored', name: 'Authored', resolutionMode: 'routed', dropRows: drops },
];

/** A rich state over `slice` in a world at `version`, counting its gathering config reads. */
function world({ slice, version }) {
  const reads = { count: 0 };
  const settings = new Map([
    [SETTING_KEYS.GATHERING_CONFIG, { systems: { [SYSTEM]: { tasks: TASKS, ...slice } } }],
    [SETTING_KEYS.MIGRATION_VERSION, version],
  ]);
  const service = new GatheringRichStateService({
    getSetting: (key) => {
      if (key === SETTING_KEYS.GATHERING_CONFIG) reads.count += 1;
      return settings.get(key);
    },
  });
  return { service, reads };
}

const environment = { id: 'env-1', craftingSystemId: SYSTEM };
const system = { id: SYSTEM };
const snapshotted = (taskId) => ({
  taskId,
  economyEvidence: { runtimeSnapshot: { task: { id: taskId, resolutionMode: 'routed' } } },
});

const CASES = [
  [
    'an upgraded world',
    { slice: { resolutionMode: 'd100' }, version: GATHERING_SYSTEM_MODE_VERSION },
  ],
  ['a world awaiting its upgrade', { slice: {}, version: '1.37.0' }],
];

for (const [label, options] of CASES) {
  test(`a snapshotted run reads no gathering config: ${label}`, () => {
    const { service, reads } = world(options);
    for (const taskId of ['marked', 'authored']) {
      assert.equal(service.snapshotlessRunTask(environment, system, snapshotted(taskId)), null);
    }
    assert.equal(reads.count, 0);
  });
}

test('a snapshotless run reads the config once and resolves as before', () => {
  const upgraded = world(CASES[0][1]);
  const marked = upgraded.service.snapshotlessRunTask(environment, system, { taskId: 'marked' });
  assert.deepEqual([marked?.resolutionMode, marked?.checkEnabled], ['routed', true], 'marker mode');
  assert.equal(upgraded.reads.count, 1);
  assert.equal(
    upgraded.service.snapshotlessRunTask(environment, system, { taskId: 'authored' }),
    null
  );
  assert.equal(upgraded.reads.count, 2, 'a kept task composes as usual');

  const pending = world(CASES[1][1]);
  const authored = pending.service.snapshotlessRunTask(environment, null, { taskId: 'authored' });
  assert.deepEqual([authored?.resolutionMode, authored?.checkEnabled], ['routed', true]);
  assert.equal(pending.reads.count, 1, 'its own authored mode, from one read');
});
