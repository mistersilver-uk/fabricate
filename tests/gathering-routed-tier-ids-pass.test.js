/**
 * The `1.39.0` routed tier ids pass through the real registry and runner over a settings store
 * left at `1.38.0`, then its summary through the real startup notice dispatch: what is stored,
 * what the runner reports, and what reaches the GM.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { MigrationRunner } from '../src/migration/MigrationRunner.js';

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { dispatchMigrationSummary } from './helpers/migrationPassDriver.js';

const EN = createLangBackedI18n(process.cwd());

const set = (id, name) => ({
  id,
  name,
  results: [{ id: `${id}-r`, componentId: 'ore', quantity: 1 }],
});

/** One Routed system: `rich` is named by two sets when `shared`, and `stray` names no tier. */
function world({ shared = false } = {}) {
  const sets = [set('a', 'Rich'), set('stray', 'Stray')];
  if (shared) sets.push(set('b', 'rich'));
  const check = {
    enabled: true,
    routed: {
      type: 'relative',
      relativeOutcomes: [
        { id: 'miss', name: 'Miss', success: false },
        { id: 'rich', name: 'Rich', success: true },
      ],
    },
  };
  return {
    craftingSystems: [{ id: 'sys', name: 'Herbalism', gatheringCraftingCheck: check }],
    gatheringConfig: {
      systems: {
        sys: {
          resolutionMode: 'routed',
          tasks: [{ id: 't', name: 'Forage', resolutionMode: 'routed', resultGroups: sets }],
        },
      },
    },
  };
}

function settingsWorld(stored) {
  const store = new Map([
    ['migrationVersion', '1.38.0'],
    ...Object.entries(structuredClone(stored)),
  ]);
  const runner = new MigrationRunner({
    getSetting: (key) => store.get(key),
    setSetting: async (key, value) => {
      store.set(key, JSON.parse(JSON.stringify(value)));
    },
  });
  return { store, runner };
}

const listed = (store) =>
  store
    .get('gatheringConfig')
    .systems.sys.tasks[0].resultGroups.map((group) => [group.id, group.checkOutcomeIds ?? []]);

test('a world stored by name lists each set by its name and reports the rest', async () => {
  const { store, runner } = settingsWorld(world());
  const summary = await runner.run();
  assert.equal(store.get('migrationVersion'), '1.40.0');
  assert.deepEqual(listed(store), [
    ['a', ['rich']],
    ['stray', []],
  ]);
  const report = summary.gatheringRoutedTierReport;
  assert.deepEqual(
    report.unmatchedSets.map((entry) => entry.setId),
    ['stray']
  );
  assert.deepEqual(report.sharedTiers, []);
  assert.ok(
    !JSON.stringify(Object.fromEntries(store)).includes('_gatheringRoutedTierReport'),
    'the report is never stored'
  );
});

test('a second run changes nothing', async () => {
  const { store, runner } = settingsWorld(world());
  await runner.run();
  const once = structuredClone(Object.fromEntries(store));
  store.set('migrationVersion', '1.38.0');
  await runner.run();
  store.set('migrationVersion', '1.40.0');
  assert.deepEqual(Object.fromEntries(store), once);
});

test('an outcome on two sets reaches the active GM as a permanent warning', async () => {
  const { runner } = settingsWorld(world({ shared: true }));
  const { posted } = await dispatchMigrationSummary(await runner.run());
  assert.equal(posted.length, 1);
  const [[level, message, options]] = posted;
  assert.deepEqual([level, options], ['warn', { permanent: true }]);
  const toast = EN.format('FABRICATE.Migration.GatheringRoutedTiers.SharedOne', { count: 1 });
  assert.ok(message.includes(toast), message);
});

test('a set listed on no outcome alone informs the GM', async () => {
  const { runner } = settingsWorld(world());
  const { posted } = await dispatchMigrationSummary(await runner.run());
  assert.equal(posted.length, 1);
  assert.equal(posted[0][0], 'info');
  const toast = EN.format('FABRICATE.Migration.GatheringRoutedTiers.UnmatchedOne', { count: 1 });
  assert.ok(posted[0][1].includes(toast), posted[0][1]);
});
