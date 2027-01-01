/**
 * A gathering task's any-one-of Tool groups, an all-of entry included, through the real export and
 * import: kept byte-equal by a keep-mode round trip, and rebound with every other Tool reference by
 * a copy-mode import.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { destinationWorld, emptySeededScope } from './helpers/worldScopeImportHarness.js';

installFoundryUtilsEnv();

const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { FABRICATE_EXPORT_SCHEMA_VERSION } = await import('../src/systems/authoringExport.js');
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } =
  await import('./helpers/fullAuthoringFixture.js');

const PAIR = (toolIds) => [{ id: 'pair', toolIds }];
const GROUP = Object.freeze({ id: 'dig', toolIds: ['t-saw'], allOf: PAIR(['t-saw', 't-pick']) });

test('a keep-mode round trip carries a task’s groups byte-equal', async () => {
  const fixture = buildFullAuthoringFixture();
  const toolIds = fixture.system.tools.map((tool) => tool.id);
  // A pair's Tools are not checked against the library on write, so its second may be absent.
  const groups = [{ id: 'dig', toolIds, allOf: PAIR([toolIds[0], 'tool-absent']) }];
  fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0].toolAlternatives = groups;
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.deepEqual(first.gatheringConfig.system.tasks[0].toolAlternatives, groups);

  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });
  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);

  assert.equal(
    JSON.stringify(second.gatheringConfig.system.tasks),
    JSON.stringify(first.gatheringConfig.system.tasks)
  );
});

test('copy mode rebinds a group member to the world Tool it matches', async () => {
  const world = await destinationWorld({
    componentScope: emptySeededScope(),
    essenceScope: emptySeededScope(),
    toolScope: {
      entities: [{ id: 'world-saw', name: 'Saw', registeredItemUuid: 'Item.saw' }],
      defaults: {},
      membership: {},
    },
  });
  world.settings.set('migrationVersion', '1.37.0');
  // `foundry.utils.parseUuid`'s `embedded` answer, which copy mode matches source items by.
  globalThis.foundry.utils.parseUuid = (uuid) => ({ embedded: String(uuid).split('.').slice(2) });
  const task = { id: 'task-dig', name: 'Dig', toolIds: ['t-saw'], toolAlternatives: [GROUP] };
  const payload = {
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '9.9.9',
    runtimeStateIncluded: false,
    system: {
      id: 'sys-source',
      name: 'Source System',
      features: { gathering: true },
      components: [],
      essenceDefinitions: [],
      tools: [
        { id: 't-saw', name: 'Saw', registeredItemUuid: 'Item.saw' },
        { id: 't-pick', name: 'Pick', registeredItemUuid: 'Item.pick' },
      ],
    },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: { system: { tasks: [task] }, shared: {} },
  };

  const packData = prepareForImport(payload, 'copy', {
    worldEntityIndex: world.worldEntityIndex(),
  });
  const summary = await world.importer.importFromPackData(packData, { overwriteExisting: true });

  const imported = packData.gatheringConfig.system.tasks[0];
  assert.deepEqual(imported.toolIds, ['world-saw']);
  assert.deepEqual(imported.toolAlternatives, [
    { id: 'dig', toolIds: ['world-saw'], allOf: PAIR(['world-saw', 't-pick']) },
  ]);
  const persisted = world.settings.get('gatheringConfig').systems[summary.system.id].tasks[0];
  assert.deepEqual(persisted.toolAlternatives, imported.toolAlternatives);
});
