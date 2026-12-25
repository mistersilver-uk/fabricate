/**
 * What a failed gathering attempt spends is authoring data and travels with an export; the Pool
 * Write Key fields are runtime state on the pools and never do.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } =
  await import('./helpers/fullAuthoringFixture.js');
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { POOL_WRITE_FIELDS } = await import('../src/systems/gatheringPoolWriteKey.js');

const KEY_FIELDS = {
  current: 1,
  max: 3,
  poolWriteSeq: 4,
  poolWriteKey: 'operation:economy:node',
  poolWriteChange: -1,
};

/** The fixture with a spend policy authored and every stored node pool carrying a write key. */
function keyedFixture() {
  const fixture = buildFullAuthoringFixture();
  Object.assign(fixture.system.gatheringCraftingCheck, {
    failureStamina: 'half',
    failureDepletesNode: false,
  });
  for (const environment of fixture.environments) {
    for (const pool of Object.values(environment.nodeRuntime ?? {}))
      Object.assign(pool, KEY_FIELDS);
  }
  return fixture;
}

test('an export carries the failure spend policy and no pool write key', async () => {
  const fixture = keyedFixture();
  const harness = makeHarness(fixture);
  const stored = JSON.stringify(harness.environmentStore.list().map((env) => env.nodeRuntime));
  assert.ok(
    POOL_WRITE_FIELDS.every((field) => stored.includes(field)),
    'the world holds the key'
  );

  const first = exportCurrent(harness, FIXTURE_SYSTEM_ID);
  const text = JSON.stringify(first);
  for (const field of POOL_WRITE_FIELDS) assert.ok(!text.includes(field), field);
  const importer = new CompendiumImporter(harness.systemManager, harness.recipeManager, {
    environmentStore: harness.environmentStore,
    getSetting: harness.getSetting,
    setSetting: harness.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });

  const persisted = new CraftingSystemManager(
    { getRecipes: () => [] },
    { componentScopeStore: null, essenceScopeStore: null, toolScopeStore: null }
  )._normalizeSystem(exportCurrent(harness, FIXTURE_SYSTEM_ID).system);
  assert.equal(persisted.gatheringCraftingCheck.failureStamina, 'half');
  assert.equal(persisted.gatheringCraftingCheck.failureDepletesNode, false);
});
