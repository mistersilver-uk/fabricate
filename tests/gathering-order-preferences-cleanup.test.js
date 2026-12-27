/**
 * A player's stored gathering order, `gathering:<systemId>:<taskId>` in their own
 * `progressiveResultOrder`, pruned at ready against the whole stored task library: a deleted
 * task's key goes, a disabled task's stays, an id holding `:` is read every way it can split, and
 * a client that cannot read the library prunes no gathering key. Recipe keys prune beside them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanupStalePreferences } from '../src/config/preferencesCleanup.js';
import { gatheringTaskIdsBySystem } from '../src/systems/startupMaintenance.js';
import { composeStartupPassList } from '../src/systems/startupPassComposition.js';
import { gatheringOrderId, progressiveOrderKey } from '../src/utils/progressiveResultOrder.js';

const keyOf = (systemId, taskId) =>
  progressiveOrderKey({ scope: 'gathering', id: gatheringOrderId(systemId, taskId) });

const CONFIG = {
  systems: {
    'sys-a': {
      tasks: [
        { id: 'task-live', enabled: true },
        { id: 'task-off', enabled: false },
        { id: 'task:colon', enabled: true },
      ],
    },
    'sys:b': { tasks: [{ id: 'task-b', enabled: true }] },
  },
};

/** The prune over `stored`, the library read from `config`; the order map it writes, or null. */
async function pruned(stored, config = CONFIG, recipes = []) {
  const writes = [];
  await cleanupStalePreferences(
    new Set(),
    new Set(recipes),
    (key) => (key === 'progressiveResultOrder' ? stored : null),
    async (key, value) => {
      writes.push([key, value]);
    },
    {
      validSalvageComponentsBySystem: new Map(),
      validGatheringTasksBySystem: gatheringTaskIdsBySystem(() => config),
    }
  );
  return writes.find(([key]) => key === 'progressiveResultOrder')?.[1] ?? null;
}

describe('the gathering order key', () => {
  it('names one system and task, whatever the environment', () => {
    assert.equal(keyOf('sys-a', 'task-live'), 'gathering:sys-a:task-live');
  });
});

describe('pruning stored gathering orders', () => {
  it('drops a deleted task’s key and keeps a disabled one’s', async () => {
    const stored = {
      [keyOf('sys-a', 'task-live')]: ['x'],
      [keyOf('sys-a', 'task-off')]: ['y'],
      [keyOf('sys-a', 'task-gone')]: ['z'],
      [keyOf('sys-gone', 'task-live')]: ['w'],
    };
    const written = await pruned(stored);
    assert.deepEqual(Object.keys(written), [
      keyOf('sys-a', 'task-live'),
      keyOf('sys-a', 'task-off'),
    ]);
  });

  it('keeps a key whose system or task id holds a colon', async () => {
    const stored = {
      [keyOf('sys-a', 'task:colon')]: ['x'],
      [keyOf('sys:b', 'task-b')]: ['y'],
      'gathering:sys:b:task-gone': ['z'],
    };
    const written = await pruned(stored);
    assert.deepEqual(Object.keys(written), [
      keyOf('sys-a', 'task:colon'),
      keyOf('sys:b', 'task-b'),
    ]);
  });

  it('keeps every gathering key on a client that cannot read the library', async () => {
    const stored = { [keyOf('sys-a', 'task-gone')]: ['x'], 'recipe:gone': ['y'] };
    const unread = gatheringTaskIdsBySystem(() => {
      throw new Error('unreadable');
    });
    assert.ok(unread === null, 'a throwing read reads as unknown');
    assert.ok(gatheringTaskIdsBySystem(() => 'not a config') === null, 'so does a non-object');
    assert.ok(gatheringTaskIdsBySystem(() => ({})) === null, 'and the default, stored by no GM');
    const writes = [];
    await cleanupStalePreferences(
      new Set(),
      new Set(),
      (key) => (key === 'progressiveResultOrder' ? stored : null),
      async (key, value) => {
        writes.push([key, value]);
      },
      { validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: unread }
    );
    assert.deepEqual(writes, [
      ['progressiveResultOrder', { [keyOf('sys-a', 'task-gone')]: ['x'] }],
    ]);
  });

  it('prunes every gathering key when the library holds no system', async () => {
    const written = await pruned({ [keyOf('sys-a', 'task-live')]: ['x'] }, { systems: {} });
    assert.deepEqual(written, {});
  });

  it('refuses to run with no task map rather than drop every gathering key', async () => {
    await assert.rejects(
      () =>
        cleanupStalePreferences(
          new Set(),
          new Set(),
          () => null,
          async () => {},
          {
            validSalvageComponentsBySystem: new Map(),
          }
        ),
      /validGatheringTasksBySystem/
    );
  });
});

describe('the startup prune reads the library', () => {
  it('prunes recipe and gathering keys in the stale-preferences pass', async () => {
    const stored = {
      'recipe:r-1': ['a'],
      'recipe:gone': ['b'],
      [keyOf('sys-a', 'task-live')]: ['c'],
      [keyOf('sys-a', 'task-gone')]: ['d'],
    };
    const writes = [];
    const settings = { progressiveResultOrder: stored, gatheringConfig: CONFIG };
    const passes = composeStartupPassList({
      recipeManager: { getRecipes: () => [{ id: 'r-1' }], getRecipe: () => null },
      craftingSystemManager: { getSystems: () => [] },
      craftingRunManager: {},
      salvageRunManager: {},
      recipeVisibilityService: {},
      getSetting: (key) => settings[key] ?? null,
      setSetting: async (key, value) => {
        writes.push([key, value]);
      },
      warn: () => {},
    });
    const stale = passes.find((pass) => pass.at(2) === 'stalePreferences');
    assert.ok(stale, 'the stale-preferences pass runs on a whole-corpus basis');
    await stale[1]();
    assert.deepEqual(writes, [
      ['progressiveResultOrder', { 'recipe:r-1': ['a'], [keyOf('sys-a', 'task-live')]: ['c'] }],
    ]);
  });
});
