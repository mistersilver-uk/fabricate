/**
 * The `1.40.0` Progressive events upgrade: a system that already resolves progressively, or that
 * holds a switched-off Progressive task it can switch back to, keeps events off, and so does one
 * the startup election makes; the pass runs once; an export stamps the switch and an import of an
 * older bundle keeps events off as the world pass does.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { electUnelectedGatheringSystems } from '../src/migration/gatheringModeStartupElection.js';
import { migrateExportPayload } from '../src/migration/migrateExportPayload.js';
import {
  GATHERING_PROGRESSIVE_EVENTS_VERSION,
  migrateGatheringProgressiveEvents,
  predatesProgressiveEvents,
} from '../src/migration/migrateGatheringProgressiveEvents.js';
import { isFatalMigrationError } from '../src/migration/migrationErrors.js';
import { MIGRATION_CAVEAT_CODES, MIGRATIONS } from '../src/migration/migrationRegistry.js';
import { MigrationRunner } from '../src/migration/MigrationRunner.js';
import { FABRICATE_EXPORT_SCHEMA_VERSION } from '../src/systems/authoringExport.js';
import { electPackGatheringMode } from '../src/systems/CraftingSystemExporter.js';
import { buildSystemExport, readExportSources } from '../src/systems/exportSources.js';
import { resolveRulesForAttempt } from '../src/systems/gatheringDropChance.js';
import {
  buildGatheringProgressiveEventsNotice,
  gatheringProgressiveEventsNoticeCopy,
} from '../src/systems/gatheringProgressiveEventsNotice.js';
import { normalizeGatheringRules } from '../src/systems/gatheringRules.js';

import { makeRichState } from './helpers/gathering.js';
import { dispatchMigrationSummary } from './helpers/migrationPassDriver.js';

const results = [{ id: 'r', componentId: 'ore', quantity: 1 }];
const task = (id, extra = {}) => ({
  id,
  name: id,
  resultGroups: [{ id: `${id}-g`, name: 'Yield', results }],
  ...extra,
});
const switchedOff = task('was-progressive', { modeSwitchOff: { mode: 'progressive' } });
/** The slices a world holds before the pass, by system id. */
const SLICES = Object.freeze({
  prog: { resolutionMode: 'progressive', tasks: [task('a')] },
  held: { resolutionMode: 'd100', tasks: [task('b'), switchedOff] },
  d100: { resolutionMode: 'd100', tasks: [task('c')] },
  kept: { resolutionMode: 'progressive', rules: { progressiveEvents: false }, tasks: [task('d')] },
  unelected: { tasks: [switchedOff] },
});
const SYSTEMS = Object.keys(SLICES).map((id) => ({ id, name: `System ${id}` }));
const keyOf = (slice) =>
  Object.hasOwn(slice?.rules ?? {}, 'progressiveEvents') ? slice.rules.progressiveEvents : 'absent';

test('the pass keeps events off where Progressive is or can come back, and reports it', () => {
  const data = { systems: SYSTEMS, gatheringConfig: { systems: structuredClone(SLICES) } };
  const migrated = migrateGatheringProgressiveEvents(data);
  const slices = migrated.gatheringConfig.systems;
  assert.deepEqual(
    Object.fromEntries(Object.entries(slices).map(([id, slice]) => [id, keyOf(slice)])),
    { prog: false, held: false, d100: 'absent', kept: false, unelected: 'absent' }
  );
  assert.deepEqual(migrated._gatheringProgressiveEventsReport.systems, [
    { systemId: 'prog', systemName: 'System prog' },
    { systemId: 'held', systemName: 'System held' },
  ]);
  assert.equal(slices.d100, data.gatheringConfig.systems.d100, 'an unmarked slice is the same');
  const again = migrateGatheringProgressiveEvents({
    ...data,
    gatheringConfig: migrated.gatheringConfig,
  });
  assert.ok(again.gatheringConfig === undefined, 'a second pass writes nothing');
  assert.deepEqual(again._gatheringProgressiveEventsReport.systems, [], 'and reports nothing');
});

test('a pass that cannot finish is fatal, so the version stays below it', () => {
  const unreadable = {
    get systems() {
      throw new Error('probe: unreadable config');
    },
  };
  assert.throws(
    () => migrateGatheringProgressiveEvents({ gatheringConfig: unreadable }),
    (error) => isFatalMigrationError(error)
  );
});

test('the runner runs it once: events a GM then turns on stay on', async () => {
  const store = new Map([
    ['migrationVersion', '1.39.0'],
    ['craftingSystems', structuredClone(SYSTEMS)],
    ['gatheringConfig', { systems: structuredClone(SLICES) }],
  ]);
  const runner = () =>
    new MigrationRunner({
      getSetting: (key) => store.get(key),
      setSetting: async (key, value) => store.set(key, structuredClone(value)),
    });
  const first = await runner().run();
  assert.equal(first.ran, 1);
  assert.equal(store.get('migrationVersion'), GATHERING_PROGRESSIVE_EVENTS_VERSION);
  assert.equal(store.get('gatheringConfig').systems.prog.rules.progressiveEvents, false);
  assert.equal(first.gatheringProgressiveEventsReport.systems.length, 2, 'the report is kept');
  assert.ok(!('_gatheringProgressiveEventsReport' in store.get('gatheringConfig')));
  const { posted } = await dispatchMigrationSummary(first);
  assert.deepEqual(
    posted.map(([level]) => level),
    ['info'],
    'one notice reaches the GM'
  );
  for (const { systemName } of first.gatheringProgressiveEventsReport.systems) {
    assert.ok(posted[0][1].includes(systemName), systemName);
  }
  // The GM turns events on: the key is removed.
  delete store.get('gatheringConfig').systems.prog.rules.progressiveEvents;
  const second = await runner().run();
  assert.equal(second.ran, 0);
  assert.equal(keyOf(store.get('gatheringConfig').systems.prog), 'absent');
});

test('the pass changes no other rule a place resolves under', () => {
  const place = { eventSelectionMode: 'allDrops', eventLimit: 4, eventPolicy: 'failureWithEvent' };
  const environment = { id: 'env', craftingSystemId: 'held', tasks: [], ...place };
  const resolved = (slice) => {
    const { service } = makeRichState({ config: { systems: { held: slice } } });
    const composed = service.composeEnvironment(environment, { id: 'held' });
    const legacyTask = { itemSelectionMode: 'allDrops' };
    const { progressiveEvents, ...rules } = resolveRulesForAttempt(legacyTask, composed);
    return { progressiveEvents, rules };
  };
  for (const [name, authored] of Object.entries({
    absent: {},
    empty: { rules: {} },
    array: { rules: [] },
    some: { rules: { eventLimit: 2 } },
    complications: { rules: { progressiveComplications: false } },
  })) {
    const slice = { ...structuredClone(SLICES.held), ...authored };
    const systems = { held: slice };
    const { gatheringConfig } = migrateGatheringProgressiveEvents({ gatheringConfig: { systems } });
    const [before, after] = [resolved(slice), resolved(gatheringConfig.systems.held)];
    assert.deepEqual(after.rules, before.rules, `${name}: the same rules`);
    assert.deepEqual([before.progressiveEvents, after.progressiveEvents], [undefined, false], name);
    assert.equal(
      before.rules.eventPolicy === place.eventPolicy,
      ['absent', 'array'].includes(name),
      name
    );
  }
});

test('the registry entry is the last, at the one version constant, with its caveat', () => {
  const entry = MIGRATIONS.at(-1);
  assert.equal(entry.version, GATHERING_PROGRESSIVE_EVENTS_VERSION);
  assert.equal(entry.downgradeTo, '1.39.0');
  assert.equal(entry.downgradeLosesData, true);
  assert.deepEqual(
    [...entry.caveats],
    [MIGRATION_CAVEAT_CODES.REUPGRADE_TURNS_PROGRESSIVE_EVENTS_ON]
  );
});

test('the startup election keeps events off for each system it elects Progressive', async () => {
  const stored = {
    migrationVersion: GATHERING_PROGRESSIVE_EVENTS_VERSION,
    gatheringConfig: {
      systems: {
        made: { tasks: [task('e', { resolutionMode: 'progressive' })] },
        old: { resolutionMode: 'progressive', tasks: [task('f')] },
      },
    },
    gatheringEnvironments: [],
  };
  let systems = [
    { id: 'made', name: 'Made' },
    { id: 'old', name: 'Old' },
  ];
  await electUnelectedGatheringSystems({
    getSetting: (key) => stored[key],
    setSetting: async (key, value) => (stored[key] = value),
    craftingSystemCorpus: {
      loadAll: async () => structuredClone(systems),
      createOrUpdateAll: async (next) => (systems = next),
    },
  });
  const { made, old } = stored.gatheringConfig.systems;
  assert.equal(made.resolutionMode, 'progressive');
  assert.equal(keyOf(made), false, 'a release that rolled no events made it');
  assert.equal(keyOf(old), 'absent', 'a system that already stored its mode is left alone');
});

test('the notice names each system kept off, and says nothing otherwise', async () => {
  const localize = () => undefined;
  const report = { systems: [{ systemId: 'prog', systemName: 'Wildwood' }] };
  assert.ok(buildGatheringProgressiveEventsNotice(report, localize).message.includes('Wildwood'));
  assert.equal(buildGatheringProgressiveEventsNotice({ systems: [] }, localize).message, '');
  const lang = (await import('../lang/en.json', { with: { type: 'json' } })).default;
  for (const [key, copy] of Object.entries(gatheringProgressiveEventsNoticeCopy())) {
    assert.equal(
      key.split('.').reduce((node, part) => node?.[part], lang),
      copy,
      'the fallback is the lang copy'
    );
  }
});

/** A bundle of one system whose slice is `slice`, made by `fabricateVersion` (none for null). */
function bundle(fabricateVersion, slice) {
  return {
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    ...(fabricateVersion && { fabricateVersion }),
    system: { id: 'sys', name: 'Quarry', components: [{ id: 'ore', name: 'Ore' }] },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: structuredClone(slice), shared: {} },
  };
}
const imported = (version, slice) =>
  keyOf(migrateExportPayload(bundle(version, slice)).gatheringConfig.system);

test('an older bundle imports with events off, as the world pass keeps them', () => {
  const stamped = { ...SLICES.prog, rules: { progressiveEvents: true } };
  assert.deepEqual(
    [
      imported('1.39.0', SLICES.prog),
      imported(null, SLICES.prog),
      imported('1.39.0', SLICES.held),
      imported(GATHERING_PROGRESSIVE_EVENTS_VERSION, SLICES.prog),
      imported(null, stamped),
      imported('1.39.0', SLICES.d100),
    ],
    [false, false, false, 'absent', true, 'absent']
  );
  // A bundle from an older schema elects its mode, then keeps events off too.
  const older = bundle('1.0.0', { tasks: [task('g', { resolutionMode: 'progressive' })] });
  const { system: upcast } = migrateExportPayload({ ...older, schemaVersion: 5 }).gatheringConfig;
  assert.deepEqual([upcast.resolutionMode, keyOf(upcast)], ['progressive', false]);
  // A raw pack handed to `importFromPack` is upcast as a file is; a prepared one was already.
  const pack = (extra) => electPackGatheringMode({ ...bundle('1.39.0', SLICES.prog), ...extra });
  assert.deepEqual(
    [
      keyOf(pack({}).gatheringConfig.system),
      keyOf(pack({ worldScopeRefusals: [] }).gatheringConfig.system),
    ],
    [false, 'absent']
  );
  assert.deepEqual(
    ['1.39.9', undefined, 'x', '1.40.0', '1.41.0'].map((version) =>
      predatesProgressiveEvents(version)
    ),
    [true, true, true, false, false]
  );
});

test('an export stamps the switch on every system the import would read', () => {
  const exported = (slice) =>
    buildSystemExport(
      { id: 'sys', name: 'System', components: [] },
      {
        recipeManager: { getRecipes: () => [] },
        version: GATHERING_PROGRESSIVE_EVENTS_VERSION,
        sources: readExportSources({
          getSetting: (key) =>
            key === 'gatheringConfig'
              ? { systems: { sys: structuredClone(slice) } }
              : GATHERING_PROGRESSIVE_EVENTS_VERSION,
        }),
      }
    ).payload.gatheringConfig.system;
  assert.deepEqual(
    [SLICES.prog, SLICES.kept, SLICES.held, SLICES.d100].map((slice) => keyOf(exported(slice))),
    [true, false, true, 'absent']
  );
  // Stored empty rules read as the defaults, and still do once stamped.
  const { progressiveEvents, ...rules } = exported({ ...SLICES.prog, rules: {} }).rules;
  assert.deepEqual([progressiveEvents, rules], [true, normalizeGatheringRules({})]);
  // A stamp travels: such a bundle recording no release still imports with events on.
  assert.equal(imported(null, exported(SLICES.prog)), true);
});
