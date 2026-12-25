/**
 * The gathering mode election at every startup, not only when `1.38.0` is pending. A released build
 * keeps stored modes and switch-off markers but makes and imports systems that store no mode, and
 * never moves the version back down, so the active GM's startup elects any such system after the
 * migrations: once, through the gathering config queue, and silently when nothing changed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { runMigrations } from '../src/bootstrap/migrations.js';
import { resolveGatheringResolution } from '../src/systems/gatheringResolutionMode.js';

import { recordNoticeOutput } from './helpers/bootContractProbes.js';
import { ACTIVE_GM, PLAYER } from './helpers/migrationPassDriver.js';

const results = [{ id: 'r', componentId: 'ore', quantity: 1 }];
const authored = (id, resolutionMode) => ({
  id,
  name: id,
  ...(resolutionMode && { resolutionMode }),
  resultGroups: [{ id: `${id}-g`, name: 'Yield', results }],
  dropRows: [{ id: `${id}-row`, componentId: 'ore', quantity: 1, dropRate: 50 }],
});
const tasks = (mode, count = 2) =>
  Array.from({ length: count }, (_, index) => authored(`${mode ?? 'none'}-${index}`, mode));

/** A world at `version` whose writes are recorded; `game` and `ui` are installed for one run. */
function world(version, systems, slices) {
  const store = new Map([
    ['migrationVersion', version],
    ['craftingSystems', systems],
    ['gatheringConfig', { systems: slices }],
    ['gatheringEnvironments', []],
  ]);
  const writes = [];
  const failing = new Set();
  const settings = {
    get: (namespace, key) => store.get(key),
    set: async (namespace, key, value) => {
      if (failing.delete(key)) throw new Error(`probe: ${key} could not be saved`);
      writes.push(key);
      store.set(key, structuredClone(value));
      return value;
    },
  };
  async function start(user = ACTIVE_GM) {
    const previous = { game: globalThis.game, ui: globalThis.ui };
    writes.length = 0;
    Object.assign(globalThis, {
      game: { user, users: { activeGM: ACTIVE_GM }, i18n: {}, settings },
      ui: { notifications: {} },
    });
    try {
      const { posted } = await recordNoticeOutput(() =>
        runMigrations({ _promptMigrationRecovery: () => {} })
      );
      return { posted, writes: [...writes] };
    } finally {
      Object.assign(globalThis, previous);
    }
  }
  const slice = (id) => store.get('gatheringConfig').systems[id];
  const system = (id) => store.get('craftingSystems').find((entry) => entry.id === id);
  const resolution = (id) =>
    resolveGatheringResolution({
      slice: slice(id),
      system: system(id),
      migrationVersion: store.get('migrationVersion'),
    });
  return { store, start, slice, system, resolution, failNext: (key) => failing.add(key) };
}

/** The upgraded world as the released build leaves it after its GM makes three systems there. */
async function downgradedWorld() {
  const upgraded = world('1.37.0', [{ id: 'kept', name: 'Kept' }], {
    kept: { tasks: [...tasks('routed'), authored('stray', 'd100')] },
  });
  await upgraded.start();
  assert.equal(upgraded.slice('kept').resolutionMode, 'routed', 'the premise: the upgrade elected');
  const { store } = upgraded;
  store.set('craftingSystems', [
    ...store.get('craftingSystems'),
    { id: 'herbs', name: 'Herbs' },
    { id: 'seams', name: 'Seams' },
    { id: 'ores', name: 'Ores' },
    { id: 'plain', name: 'Plain' },
  ]);
  store.get('gatheringConfig').systems = {
    ...store.get('gatheringConfig').systems,
    herbs: { tasks: [...tasks('straight'), authored('roll', 'routed')] },
    seams: { tasks: tasks('routed') },
    ores: { tasks: tasks('d100') },
    plain: { tasks: tasks(undefined) },
  };
  return upgraded;
}

test('a system made after a downgrade is elected at the next startup; a kept slice is left alone', async () => {
  const back = await downgradedWorld();
  const kept = JSON.stringify(back.slice('kept'));
  const keptSystem = JSON.stringify(back.system('kept'));
  const { posted, writes } = await back.start();
  assert.deepEqual(writes, ['craftingSystems', 'gatheringConfig']);
  assert.deepEqual(back.resolution('herbs'), {
    mode: 'simple',
    checkEnabled: false,
    source: 'system',
  });
  assert.deepEqual(back.resolution('seams'), {
    mode: 'routed',
    checkEnabled: true,
    source: 'system',
  });
  assert.deepEqual(back.resolution('ores'), { mode: 'd100', checkEnabled: true, source: 'system' });
  assert.equal(back.slice('plain').resolutionMode, 'd100');
  assert.deepEqual(back.slice('herbs').tasks.at(-1).modeSwitchOff, {
    mode: 'routed',
    reason: 'otherMode',
  });
  assert.equal(
    JSON.stringify(back.slice('kept')),
    kept,
    'a slice that kept its mode, byte for byte'
  );
  assert.equal(JSON.stringify(back.system('kept')), keptSystem);
  assert.deepEqual(
    posted.map(([level, , options]) => [level, options]),
    [['warn', { permanent: true }]],
    'the same notice as the migration, for the one switched-off task'
  );
});

test('a slice with no stored mode and no authored task mode stores d100 quietly', async () => {
  const quiet = world('1.38.0', [{ id: 'plain', name: 'Plain' }], {
    plain: { tasks: tasks(undefined) },
  });
  const { posted, writes } = await quiet.start();
  assert.equal(quiet.slice('plain').resolutionMode, 'd100');
  assert.deepEqual([writes, posted], [['craftingSystems', 'gatheringConfig'], []]);
});

test('a normal startup writes nothing and says nothing', async () => {
  const back = await downgradedWorld();
  await back.start();
  const again = await back.start();
  assert.deepEqual([again.writes, again.posted], [[], []]);
});

test('a client that is not the active GM elects nothing', async () => {
  const back = await downgradedWorld();
  const player = await back.start(PLAYER);
  assert.deepEqual(player.writes, []);
  assert.equal(back.slice('seams').resolutionMode, undefined);
});

test('a failed config write is logged, and the next startup elects the system', async () => {
  const back = await downgradedWorld();
  back.failNext('gatheringConfig');
  const failed = await back.start();
  assert.deepEqual([failed.writes, failed.posted], [['craftingSystems'], []]);
  assert.equal(back.slice('seams').resolutionMode, undefined);
  const retried = await back.start();
  assert.deepEqual(retried.writes, ['craftingSystems', 'gatheringConfig']);
  assert.equal(back.slice('seams').resolutionMode, 'routed');
});
