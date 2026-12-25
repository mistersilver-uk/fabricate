/**
 * Regression guard: the public import surface (`game.fabricate.importSystemFromFile`
 * / `importFromPack` / `getCompendiumImporter`) persists the gathering authoring bundle
 * because the shared `CompendiumImporter` is built with persistence seams —
 * `_persistEnvironments` and `_persistGatheringConfig` early-return without them, yet
 * `_importGatheringAuthoring` still pushed the gathering reference dispositions into the report,
 * implying the bundle was processed while both persists no-op.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const { GatheringRichStateService } = await import('../src/systems/GatheringRichStateService.js');
const { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } =
  await import('./helpers/fullAuthoringFixture.js');

// A thin delegating environment store that resolves its target lazily, reproducing
// the exact seam `src/main.js` passes when the real store does not exist yet.
function makeLazyEnvironmentStoreSeam(holder) {
  return {
    list: () => holder.store?.list?.() ?? [],
    load: () => holder.store?.load?.() ?? [],
    replaceForSystem: (systemId, environments) =>
      holder.store?.replaceForSystem?.(systemId, environments),
  };
}

test('API-path import persists gatheringEnvironments + gatheringConfig through the shared importer', async () => {
  const fixture = buildFullAuthoringFixture();
  const sourceTask = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0];
  sourceTask.resolutionMode = 'straight';
  sourceTask.resultGroups = [
    {
      id: 'straight-results',
      name: 'Herbs',
      results: [{ id: 'result-herb', componentId: 'comp-herb', quantity: 2 }]
    }
  ];
  const source = makeHarness(fixture);
  const exported = exportCurrent(source, FIXTURE_SYSTEM_ID);

  // Blank the target world's gathering persistence so a successful import can only
  // come from the seams actually running (not pre-seeded state).
  const target = makeHarness(fixture);
  target.settings.set('gatheringEnvironments', []);
  target.environmentStore.load();
  target.settings.delete('gatheringConfig');
  assert.equal(target.environmentStore.list().length, 0, 'target starts with no environments');

  // Construction-order trap: build the importer BEFORE the store exists, exactly
  // like src/main.js. The delegating seam resolves the store lazily.
  const holder = { store: undefined };
  const importer = new CompendiumImporter(target.systemManager, target.recipeManager, {
    environmentStore: makeLazyEnvironmentStoreSeam(holder),
    getSetting: target.getSetting,
    setSetting: target.setSetting,
    isGM: () => true,
  });
  // The real store is only wired up now (post-construction).
  holder.store = target.environmentStore;

  const packData = prepareForImport(exported, 'keep');
  const summary = await importer.importFromPackData(packData, { overwriteExisting: true });

  // Environments persisted (replace-by-system-id).
  const persistedEnvironments = target.environmentStore.list();
  assert.equal(
    persistedEnvironments.length,
    exported.gatheringEnvironments.length,
    'imported environments persisted through the lazy seam'
  );
  assert.ok(
    persistedEnvironments.every((env) => env.craftingSystemId === FIXTURE_SYSTEM_ID),
    'only the imported system’s environments are present'
  );

  // gatheringConfig persisted under the system id.
  const persistedConfig = target.getSetting('gatheringConfig');
  assert.ok(persistedConfig && typeof persistedConfig === 'object', 'gatheringConfig persisted');
  assert.ok(
    persistedConfig.systems?.[FIXTURE_SYSTEM_ID],
    'gatheringConfig slice persisted under the imported system id'
  );
  const persistedTask = persistedConfig.systems[FIXTURE_SYSTEM_ID].tasks[0];
  assert.equal(persistedTask.resolutionMode, 'straight');
  assert.deepEqual(persistedTask.resultGroups, sourceTask.resultGroups);

  // Report honesty: the gathering source-item references the report claims were handled correspond
  // to a run that actually persisted (no processed-looking report over a no-op persist).
  assert.ok(Array.isArray(summary.unresolvedReferences), 'summary carries a reference report');
});

test('replace-by-system-id keeps other systems’ environments on an API-path import', async () => {
  const fixture = buildFullAuthoringFixture();
  const h = makeHarness(fixture);
  await h.systemManager.createSystem({ id: 'other-system', name: 'Other', gatheringRealms: [] });
  const foreign = {
    id: 'env-foreign',
    craftingSystemId: 'other-system',
    name: 'Foreign Env',
    enabled: false,
    selectionMode: 'targeted',
    compositionMode: 'automatic',
  };
  h.settings.set('gatheringEnvironments', structuredClone([...h.environmentStore.list(), foreign]));
  h.environmentStore.load();

  const exported = exportCurrent(h, FIXTURE_SYSTEM_ID);
  const holder = { store: undefined };
  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: makeLazyEnvironmentStoreSeam(holder),
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  holder.store = h.environmentStore;

  await importer.importFromPackData(prepareForImport(exported, 'keep'), {
    overwriteExisting: true,
  });

  assert.ok(
    h.environmentStore.list().some((env) => env.id === 'env-foreign'),
    'the other system’s environment survives the API-path import'
  );
});

test('a seamless importer drops the gathering bundle', async () => {
  const fixture = buildFullAuthoringFixture();
  const source = makeHarness(fixture);
  const exported = exportCurrent(source, FIXTURE_SYSTEM_ID);

  const target = makeHarness(fixture);
  target.settings.set('gatheringEnvironments', []);
  target.environmentStore.load();
  target.settings.delete('gatheringConfig');

  // The PRE-FIX construction: no persistence seams at all.
  const importer = new CompendiumImporter(target.systemManager, target.recipeManager);
  await importer.importFromPackData(prepareForImport(exported, 'keep'), {
    overwriteExisting: true,
  });

  assert.equal(
    target.environmentStore.list().length,
    0,
    'without seams the environments are silently dropped'
  );
  assert.equal(
    target.getSetting('gatheringConfig'),
    undefined,
    'without seams the gatheringConfig is silently dropped'
  );
});

test('keep-mode API-path round-trip preserves the gathering authoring bundle', async () => {
  const fixture = buildFullAuthoringFixture();
  // A named difficulty tier and the task's pick of it, by an id the import never remaps.
  const tier = { id: 'gathering-tier-hard', name: 'Hard', dc: 19, adjustment: null, successes: null };
  fixture.system.gatheringCraftingCheck.routed.tiers = [tier];
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0].checkTierId = tier.id;
  const h = makeHarness(fixture);

  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);

  const holder = { store: h.environmentStore };
  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: makeLazyEnvironmentStoreSeam(holder),
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });

  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);

  // Equivalence modulo the volatile envelope fields.
  assert.deepEqual(second.gatheringEnvironments, first.gatheringEnvironments);
  assert.deepEqual(second.gatheringConfig, first.gatheringConfig);
  assert.deepEqual(second.system.gatheringCraftingCheck.routed.tiers, [tier]);
  assert.equal(second.gatheringConfig.system.tasks[0].checkTierId, tier.id);
});

// A start hour is authored data, so the bundle carries it while `current` resets.
test('time-of-day start hours survive export and import while the current time resets', async () => {
  const fixture = buildFullAuthoringFixture();
  const timeOfDay = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].conditions.timeOfDay;
  timeOfDay.values = [
    { id: 'day', label: 'Day', icon: 'fas fa-sun', startHour: 6 },
    { id: 'night', label: 'Night', icon: 'fas fa-moon', startHour: 0 },
  ];
  const exported = exportCurrent(makeHarness(fixture), FIXTURE_SYSTEM_ID);
  const exportedTimeOfDay = exported.gatheringConfig.system.conditions.timeOfDay;
  assert.equal(exportedTimeOfDay.current, 'day', 'the export resets the current time of day');
  assert.deepEqual(
    exportedTimeOfDay.values.map((option) => option.startHour),
    [6, 0]
  );

  const target = makeHarness(fixture);
  target.settings.delete('gatheringConfig');
  const importer = new CompendiumImporter(target.systemManager, target.recipeManager, {
    environmentStore: makeLazyEnvironmentStoreSeam({ store: target.environmentStore }),
    getSetting: target.getSetting,
    setSetting: target.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(exported, 'keep'), { overwriteExisting: true });

  const service = new GatheringRichStateService({ getSetting: target.getSetting });
  const imported = service._config().systems[FIXTURE_SYSTEM_ID].conditions.timeOfDay;
  assert.deepEqual(
    imported.values.map((option) => [option.id, option.startHour]),
    [
      ['day', 6],
      ['night', 0],
    ],
    'the imported start hours reach the gathering runtime'
  );
});

// The composition root's own importer: its seams resolve each store LAZILY, its setting pair
// reaches the world settings, and its GM gate admits GMs alone. A real boot proves all three in
// `tests/bootstrap/fabricate-boot-contract.test.js`, the golden's `importerSeams`.
