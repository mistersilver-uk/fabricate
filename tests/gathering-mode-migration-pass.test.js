/** The `1.38.0` gathering mode election as the startup pass runs it: its registry entry, what it
 * writes and in which order, a failed write and a second run, the half-upgraded world, and the
 * notice that reaches the GM. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { MIGRATIONS } from '../src/migration/migrationRegistry.js';
import { MigrationRunner } from '../src/migration/MigrationRunner.js';
import {
  GATHERING_SYSTEM_MODE_VERSION,
  resolveGatheringResolution,
} from '../src/systems/gatheringResolutionMode.js';

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { dispatchMigrationSummary } from './helpers/migrationPassDriver.js';

const EN = createLangBackedI18n(process.cwd());

const rows = (id) => [{ id: `${id}-a`, componentId: 'ore', quantity: 1, dropRate: 50 }];
const d100 = (id, fields = {}) => ({
  id,
  name: id,
  resolutionMode: 'd100',
  dropRows: rows(id),
  ...fields,
});
const straight = (id) => ({
  id,
  name: id,
  resolutionMode: 'straight',
  resultGroups: [{ id: `${id}-g`, name: 'Yield', results: [{ componentId: 'ore', quantity: 1 }] }],
});
const routed = (id) => ({ ...straight(id), resolutionMode: 'routed' });

/** A d100 system with a routed minority, and a Simple one with a d100 minority. */
function mixedWorld() {
  return {
    craftingSystems: [
      { id: 'forge', name: 'Forge', gatheringCraftingCheck: { enabled: true } },
      { id: 'herbs', name: 'Herbs' },
    ],
    gatheringConfig: {
      systems: {
        forge: { tasks: [d100('f1'), d100('f2'), routed('f3')] },
        herbs: { tasks: [straight('h1'), straight('h2'), d100('h3')] },
      },
    },
  };
}

/** A settings store at `1.37.0` holding `world`; `failOn` names a key whose first write throws. */
function settingsWorld(world, { failOn = null } = {}) {
  const store = new Map([
    ['migrationVersion', '1.37.0'],
    ...Object.entries(structuredClone(world)),
  ]);
  const writes = [];
  let failing = failOn;
  const runner = new MigrationRunner({
    getSetting: (key) => store.get(key),
    setSetting: async (key, value) => {
      if (key === failing) {
        failing = null;
        throw new Error(`probe: ${key} could not be saved`);
      }
      writes.push(key);
      store.set(key, JSON.parse(JSON.stringify(value)));
    },
  });
  return { store, writes, runner };
}

const persisted = (store) =>
  Object.fromEntries([...store.entries()].sort(([a], [b]) => a.localeCompare(b)));

test('the election is registered at 1.38.0, downgrading to 1.37.0 with a named loss', () => {
  const entry = MIGRATIONS.find((migration) => migration.version === '1.38.0');
  assert.equal(entry.version, GATHERING_SYSTEM_MODE_VERSION);
  assert.equal(MIGRATIONS.at(-1), entry);
  assert.deepEqual([entry.downgradeTo, entry.downgradeLosesData], ['1.37.0', true]);
  assert.match(entry.label, /DOWNGRADING IS NOT LOSSLESS/);
});

test('one pass writes the systems, then the gathering config, then the version', async () => {
  const { store, writes, runner } = settingsWorld(mixedWorld());
  const summary = await runner.run();
  assert.deepEqual(writes, ['craftingSystems', 'gatheringConfig', 'migrationVersion']);
  assert.equal(store.get('migrationVersion'), '1.38.0');
  const report = summary.gatheringModeReport;
  assert.deepEqual(
    report.systems.map((entry) => [entry.systemId, entry.mode, entry.checkEnabled]),
    [
      ['forge', 'd100', true],
      ['herbs', 'simple', false],
    ]
  );
  assert.deepEqual(
    report.switchedOff.map((entry) => entry.taskId),
    ['f3', 'h3']
  );
  assert.equal(JSON.stringify(persisted(store)).includes('_gatheringModeReport'), false);
  const flags = store.get('craftingSystems').map((system) => system.gatheringCraftingCheck);
  // A check written where none was stored keeps the failure policy an absent one reads as.
  assert.deepEqual(flags, [
    { enabled: true },
    { failureResultPolicy: 'perRecord', enabled: false },
  ]);
});

test('a write that fails leaves a world a second pass finishes as one clean pass would', async () => {
  const clean = settingsWorld(mixedWorld());
  const cleanReport = (await clean.runner.run()).gatheringModeReport;
  for (const failOn of ['craftingSystems', 'gatheringConfig', 'migrationVersion']) {
    const crashed = settingsWorld(mixedWorld(), { failOn });
    const first = await crashed.runner.run();
    assert.equal(first.deferred, true, failOn);
    assert.equal(crashed.store.get('migrationVersion'), '1.37.0', failOn);
    const second = await crashed.runner.run();
    assert.deepEqual(persisted(crashed.store), persisted(clean.store), failOn);
    // Once the gathering config is saved, the second pass finds every mode stored and has
    // nothing left to report.
    const expected =
      failOn === 'migrationVersion' ? { systems: [], converted: [], switchedOff: [] } : cleanReport;
    assert.deepEqual(second.gatheringModeReport, expected, failOn);
  }
});

test('a world whose gathering config was not saved has no mode and keeps every authored one', async () => {
  const crashed = settingsWorld(mixedWorld(), { failOn: 'gatheringConfig' });
  await crashed.runner.run();
  const world = { getSetting: (key) => crashed.store.get(key) };
  const herbs = crashed.store.get('craftingSystems')[1];
  assert.equal(herbs.gatheringCraftingCheck.enabled, false, 'the check flag landed');
  const slice = crashed.store.get('gatheringConfig').systems.herbs;
  assert.deepEqual(resolveGatheringResolution({ slice, system: herbs, world }), {
    mode: null,
    checkEnabled: false,
    source: 'none',
  });
  const authored = mixedWorld().gatheringConfig.systems.herbs.tasks;
  assert.deepEqual(
    slice.tasks.map((task) => task.resolutionMode),
    authored.map((task) => task.resolutionMode),
    'the next run elects from the same authored modes'
  );
});

test('an ordinary d100 world keeps every task enabled and tells the GM nothing', async () => {
  const world = {
    craftingSystems: [{ id: 'forge', name: 'Forge' }],
    gatheringConfig: {
      systems: {
        forge: { tasks: [d100('f1'), d100('f2', { enabled: false }), { id: 'f3', dropRows: [] }] },
      },
    },
  };
  const { store, runner } = settingsWorld(world);
  const summary = await runner.run();
  const { tasks, resolutionMode } = store.get('gatheringConfig').systems.forge;
  assert.equal(resolutionMode, 'd100');
  const { resolutionMode: _a, ...f1 } = world.gatheringConfig.systems.forge.tasks[0];
  const { resolutionMode: _b, ...f2 } = world.gatheringConfig.systems.forge.tasks[1];
  assert.deepEqual(tasks, [f1, f2, { id: 'f3', dropRows: [] }]);
  assert.deepEqual(summary.gatheringModeReport.switchedOff, []);
  assert.deepEqual(summary.gatheringModeReport.converted, []);
  const { posted, logged } = await dispatchMigrationSummary(summary);
  assert.deepEqual([posted, logged], [[], []]);
});

test('a switched-off task reaches the active GM as a permanent warning', async () => {
  const { runner } = settingsWorld(mixedWorld());
  const { posted } = await dispatchMigrationSummary(await runner.run());
  assert.equal(posted.length, 1);
  const [[level, message, options]] = posted;
  assert.deepEqual([level, options], ['warn', { permanent: true }]);
  const toast = EN.format('FABRICATE.Migration.GatheringSystemModes.SwitchedOffMany', { count: 2 });
  assert.ok(message.includes(toast), message);
});
