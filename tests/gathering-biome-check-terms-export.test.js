/**
 * A gathering task's biome check terms through the real export and import: a keep-mode round
 * trip carries the authored rows as the store kept them.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();

const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } =
  await import('./helpers/fullAuthoringFixture.js');

const TERMS = Object.freeze([
  { biomeId: 'forest', formula: '1d4', dcShift: -2 },
  { biomeId: 'swamp', formula: null, dcShift: 3 },
]);

test('a keep-mode round trip carries a task’s biome check terms as authored', async () => {
  const fixture = buildFullAuthoringFixture();
  const task = fixture.gatheringConfig.systems[FIXTURE_SYSTEM_ID].tasks[0];
  task.biomes = ['forest', 'swamp'];
  task.biomeCheckTerms = TERMS.map((row) => ({ ...row }));
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.deepEqual(first.gatheringConfig.system.tasks[0].biomeCheckTerms, TERMS);

  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });
  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.deepEqual(second.gatheringConfig.system.tasks[0].biomeCheckTerms, TERMS);
  const others = second.gatheringConfig.system.tasks.slice(1);
  assert.ok(others.every((other) => !Object.hasOwn(other, 'biomeCheckTerms')));
});
