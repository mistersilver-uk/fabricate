/**
 * The installer over the real exporter and importer: an update reaches the world entities the
 * module installed and moves a module-owned source link to its new pack, the per-run progress
 * reporter replaces the importer's own, and a module link that does not resolve fails the install.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFoundryUtilsEnv } from '../helpers/foundryEnv.js';
import { destinationWorld, emptySeededScope } from '../helpers/worldScopeImportHarness.js';

import { createInstallerHarness, manifestOf } from './publicationInstallerHarness.js';

installFoundryUtilsEnv();

const { prepareForImport, validateImportData } =
  await import('../../src/systems/CraftingSystemExporter.js');
const { FABRICATE_EXPORT_SCHEMA_VERSION } = await import('../../src/systems/authoringExport.js');

const MODULE_ID = 'pubmod';
const SYSTEM_ID = 'sys-pub';
const OLD_UUID = `Compendium.${MODULE_ID}.sys-pub-items.Item.aaaaaaaaaaaaaaaa`;
const SHARED_UUID = `Compendium.${MODULE_ID}.shared-items.Item.aaaaaaaaaaaaaaaa`;

function payload() {
  const scope = (entities, membership) => ({ entities, defaults: [], membership });
  return {
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '9.9.9',
    runtimeStateIncluded: false,
    system: { id: SYSTEM_ID, name: 'Published', components: [], essenceDefinitions: [], tools: [] },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: {}, shared: {} },
    componentScope: scope(
      [
        { id: 'installed', name: 'New definition', originItemUuid: 'Item.new' },
        {
          id: 'moved',
          name: 'Publisher moved',
          originItemUuid: SHARED_UUID,
          aliasItemUuids: [OLD_UUID],
        },
      ],
      [
        { entityId: 'installed', systemId: SYSTEM_ID },
        { entityId: 'moved', systemId: SYSTEM_ID },
      ]
    ),
    essenceScope: scope([], []),
    toolScope: scope([], []),
  };
}

async function installedWorld() {
  return destinationWorld({
    componentScope: {
      entities: [
        { id: 'installed', name: 'Old definition', originItemUuid: 'Item.old' },
        { id: 'moved', name: 'GM moved', originItemUuid: OLD_UUID },
      ],
      defaults: {},
      membership: {},
    },
    essenceScope: emptySeededScope(),
    toolScope: emptySeededScope(),
    systems: [{ id: SYSTEM_ID, name: 'Published', components: [] }],
  });
}

test('an update delivers a changed definition and a moved-pack alias to the world', async () => {
  const world = await installedWorld();
  const progress = [];
  const harness = createInstallerHarness({
    modules: {
      [MODULE_ID]: {
        manifest: manifestOf(MODULE_ID, [
          { systemId: SYSTEM_ID, exportVersion: '1.1.0', payload: payload() },
        ]),
        version: '1.1.0',
      },
    },
    systems: world.systemManager.getSystems(),
    records: {
      [MODULE_ID]: {
        moduleVersion: '1.0.0',
        entities: { components: ['installed'], essences: [], tools: [] },
        systems: { [SYSTEM_ID]: { status: 'installed', exportVersion: '1.0.0', installedAt: 5 } },
      },
    },
  });
  Object.assign(harness.seams.importer, {
    validate: validateImportData,
    prepare: prepareForImport,
    worldEntityIndex: () => world.worldEntityIndex(),
    importPack: (packData, options) => world.importer.importFromPackData(packData, options),
  });
  harness.seams.reportProgress = (update) => {
    progress.push(update.pct);
  };

  const summary = await harness.installer.run();

  assert.equal(summary.modules[MODULE_ID].systems[SYSTEM_ID].status, 'update');
  assert.equal(summary.modules[MODULE_ID].systems[SYSTEM_ID].result, 'installed');
  const entities = world.persisted('components').entities;
  const byId = (id) => entities.find((entity) => entity.id === id);
  assert.equal(byId('installed').name, 'New definition', 'a module-installed entity is replaced');
  assert.equal(
    byId('moved').name,
    'GM moved',
    'an entity the module did not install keeps its values'
  );
  assert.equal(byId('moved').originItemUuid, SHARED_UUID, 'and resolves the new pack');
  assert.deepEqual(byId('moved').aliasItemUuids, [OLD_UUID], 'keeping the old UUID as an alias');
  assert.equal(harness.record()[MODULE_ID].systems[SYSTEM_ID].exportVersion, '1.1.0');
  assert.ok(progress.length > 0 && progress.at(-1) === 1, 'the run reporter saw the import');
});

test('a packaged component whose module link does not resolve fails the install', async () => {
  const missing = `Compendium.${MODULE_ID}.sys-pub-items.Item.zzzzzzzzzzzzzzzz`;
  const component = { id: 'lost', name: 'Lost', originItemUuid: missing };
  const shipped = payload();
  shipped.system.components = [component];
  shipped.componentScope = {
    entities: [component],
    defaults: [],
    membership: [{ entityId: 'lost', systemId: SYSTEM_ID }],
  };
  const world = await destinationWorld({
    componentScope: emptySeededScope(),
    essenceScope: emptySeededScope(),
    toolScope: emptySeededScope(),
    systems: [],
  });
  const harness = createInstallerHarness({
    modules: {
      [MODULE_ID]: {
        manifest: manifestOf(MODULE_ID, [
          { systemId: SYSTEM_ID, exportVersion: '1.0.0', payload: shipped },
        ]),
        version: '1.0.0',
      },
    },
    systems: world.systemManager.getSystems(),
  });
  Object.assign(harness.seams.importer, {
    validate: validateImportData,
    prepare: prepareForImport,
    worldEntityIndex: () => world.worldEntityIndex(),
    importPack: (packData, options) => world.importer.importFromPackData(packData, options),
  });

  const summary = await harness.installer.run();

  assert.equal(summary.modules[MODULE_ID].systems[SYSTEM_ID].status, 'install');
  assert.equal(summary.modules[MODULE_ID].systems[SYSTEM_ID].result, 'failed');
  assert.equal(harness.record()[MODULE_ID].systems[SYSTEM_ID].status, 'failed');
});
