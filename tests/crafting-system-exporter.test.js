/** Tests for CraftingSystemExporter service. */

import test from 'node:test';
import assert from 'node:assert/strict';

const {
  EXPORT_REFUSAL_CODES,
  buildExportPayload,
  validateImportData,
  prepareForImport,
  makeExportFilename
} = await import('../src/systems/CraftingSystemExporter.js');
const { FABRICATE_EXPORT_SCHEMA_VERSION } = await import('../src/systems/authoringExport.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');

// Helpers

/** Validate a broken payload and the same payload with one field corrected, as tallies, so a test
 * pins which field the refusal or warning is about. */
function validateBoth(broken, fixed) {
  return [broken, fixed].map((data) => {
    const { valid, errors, warnings } = validateImportData(data);
    return { valid, errors: errors.length, warnings: warnings.length };
  });
}

function makeSystem(overrides = {}) {
  return {
    id: 'sys-1',
    name: 'Test System',
    description: 'A test system',
    enabled: true,
    resolutionMode: 'simple',
    features: { essences: true, recipeCategories: false, itemTags: false },
    essenceDefinitions: [
      { id: 'earth', name: 'Earth', description: '', icon: 'fas fa-mountain', associatedSystemItemId: null }
    ],
    categories: ['Potions'],
    itemTags: ['ingredient'],
    components: [
      { id: 'comp-1', name: 'Iron Ore', originItemUuid: 'Compendium.test.items.iron', essences: { earth: 1 } }
    ],
    // Transitional aliases that should be stripped on export
    items: [{ id: 'comp-1' }],
    managedItems: [{ id: 'comp-1' }],
    tags: ['ingredient'],
    essences: ['earth'],
    enableTags: false,
    enableEssences: true,
    enableCategories: false,
    enableMultiStepRecipes: false,
    enableTiers: false,
    tiers: [],
    advancedOptionsEnabled: true,
    ...overrides
  };
}

function makeRecipe(overrides = {}) {
  return {
    id: 'recipe-1',
    name: 'Iron Bar',
    craftingSystemId: 'sys-1',
    system: 'sys-1',
    ingredientSets: [],
    resultGroups: [],
    enabled: true,
    ...overrides
  };
}

// buildExportPayload

test('buildExportPayload: produces correct envelope', () => {
  const system = makeSystem();
  const recipes = [makeRecipe()];

  const payload = buildExportPayload(system, recipes, '1.0.0-rc.12');

  assert.equal(payload.fabricateVersion, '1.0.0-rc.12');
  assert.ok(payload.exportedAt, 'Should have exportedAt timestamp');
  assert.ok(payload.system, 'Should have system');
  assert.ok(Array.isArray(payload.recipes), 'Should have recipes array');
  assert.equal(payload.recipes.length, 1);
});

test('buildExportPayload: replaces craftingSystemId with placeholder', () => {
  const system = makeSystem();
  const recipes = [makeRecipe()];

  const payload = buildExportPayload(system, recipes, '1.0.0');

  assert.equal(payload.recipes[0].craftingSystemId, '__SYSTEM_ID__');
});

test('buildExportPayload: preserves craftingSystemId for recipes from other systems', () => {
  const system = makeSystem();
  const recipes = [makeRecipe({ craftingSystemId: 'other-system' })];

  const payload = buildExportPayload(system, recipes, '1.0.0');

  assert.equal(payload.recipes[0].craftingSystemId, 'other-system');
});

test('buildExportPayload: strips transitional aliases from system', () => {
  const system = makeSystem();
  const payload = buildExportPayload(system, [], '1.0.0');

  assert.equal(payload.system.items, undefined, 'items alias should be stripped');
  assert.equal(payload.system.managedItems, undefined, 'managedItems alias should be stripped');
  assert.equal(payload.system.tags, undefined, 'tags alias should be stripped');
  assert.equal(payload.system.essences, undefined, 'essences alias should be stripped');
  assert.equal(payload.system.enableTags, undefined);
  assert.equal(payload.system.enableEssences, undefined);
  assert.equal(payload.system.enableCategories, undefined);
  assert.equal(payload.system.enableMultiStepRecipes, undefined);
  assert.equal(payload.system.enableTiers, undefined);
  assert.equal(payload.system.tiers, undefined);
  assert.equal(payload.system.advancedOptionsEnabled, undefined);
});

test('buildExportPayload: strips associatedSystemItemId from essence definitions', () => {
  const system = makeSystem();
  const payload = buildExportPayload(system, [], '1.0.0');

  for (const def of payload.system.essenceDefinitions) {
    assert.equal(def.associatedSystemItemId, undefined,
      `Essence "${def.id}" should not have associatedSystemItemId`);
  }
});

test('buildExportPayload: strips legacy system alias from recipes', () => {
  const system = makeSystem();
  const recipes = [makeRecipe()];

  const payload = buildExportPayload(system, recipes, '1.0.0');

  assert.equal(payload.recipes[0].system, undefined, 'Legacy system alias should be stripped');
});

test('buildExportPayload: retains canonical system fields', () => {
  const system = makeSystem();
  const payload = buildExportPayload(system, [], '1.0.0');

  assert.equal(payload.system.id, 'sys-1');
  assert.equal(payload.system.name, 'Test System');
  assert.ok(Array.isArray(payload.system.components), 'components should be preserved');
  assert.ok(Array.isArray(payload.system.essenceDefinitions), 'essenceDefinitions should be preserved');
  assert.ok(Array.isArray(payload.system.categories), 'categories should be preserved');
  assert.ok(Array.isArray(payload.system.itemTags), 'itemTags should be preserved');
});

test('buildExportPayload and a copy import carry both group checks, remapping subjectsOff', () => {
  const group = (subjectsOff) => ({ level: 'optional', rollShape: 'stages', subjectsOff });
  const system = makeSystem({
    craftingCheck: { group: group(['recipe-1']) },
    salvageCraftingCheck: { group: group(['comp-1']) }
  });
  const payload = buildExportPayload(system, [makeRecipe()], '1.0.0');
  assert.deepEqual(payload.system.craftingCheck.group, system.craftingCheck.group);
  assert.deepEqual(payload.system.salvageCraftingCheck.group, system.salvageCraftingCheck.group);

  const copy = prepareForImport(payload, 'copy', emptyCopyOptions());
  assert.deepEqual(copy.system.craftingCheck.group.subjectsOff, [copy.recipes[0].id]);
  assert.deepEqual(copy.system.salvageCraftingCheck.group.subjectsOff, [copy.system.components[0].id]);
  assert.notEqual(copy.system.components[0].id, 'comp-1');
});

test('buildExportPayload: throws on missing system', () => {
  assert.throws(
    () => buildExportPayload(null, [], '1.0.0'),
    { code: EXPORT_REFUSAL_CODES.SYSTEM_MISSING }
  );
});

test('buildExportPayload: throws on system without id', () => {
  assert.throws(
    () => buildExportPayload({ name: 'No ID' }, [], '1.0.0'),
    { code: EXPORT_REFUSAL_CODES.SYSTEM_MISSING }
  );
});

test('buildExportPayload: does not mutate original inputs', () => {
  const system = makeSystem();
  const recipes = [makeRecipe()];
  const originalSystemId = system.id;
  const originalRecipeSystemId = recipes[0].craftingSystemId;

  buildExportPayload(system, recipes, '1.0.0');

  assert.equal(system.id, originalSystemId, 'System should not be mutated');
  assert.equal(recipes[0].craftingSystemId, originalRecipeSystemId, 'Recipe should not be mutated');
  assert.ok(system.items !== undefined, 'Original system aliases should remain');
});

// validateImportData

test('validateImportData: accepts valid export data', () => {
  const data = {
    fabricateVersion: '1.0.0',
    system: { name: 'Test' },
    recipes: [{ id: 'r1', name: 'Recipe 1' }]
  };

  const result = validateImportData(data);

  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.warnings.length, 0);
});

test('validateImportData: rejects non-object input', () => {
  assert.equal(validateImportData(null).valid, false);
  assert.equal(validateImportData('string').valid, false);
  assert.equal(validateImportData(42).valid, false);
});

test('validateImportData: rejects missing system field', () => {
  assert.deepEqual(
    validateBoth({ fabricateVersion: '1.0.0', recipes: [] }, { fabricateVersion: '1.0.0', system: { name: 'T' }, recipes: [] }),
    [{ valid: false, errors: 1, warnings: 0 }, { valid: true, errors: 0, warnings: 0 }]
  );
});

test('validateImportData: rejects system without name', () => {
  assert.deepEqual(
    validateBoth(
      { fabricateVersion: '1.0.0', system: { id: 'x' }, recipes: [] },
      { fabricateVersion: '1.0.0', system: { id: 'x', name: 'X' }, recipes: [] }
    ),
    [{ valid: false, errors: 1, warnings: 0 }, { valid: true, errors: 0, warnings: 0 }]
  );
});

test('validateImportData: warns on missing fabricateVersion', () => {
  assert.deepEqual(
    validateBoth({ system: { name: 'Test' }, recipes: [] }, { fabricateVersion: '1.0.0', system: { name: 'Test' }, recipes: [] }),
    [{ valid: true, errors: 0, warnings: 1 }, { valid: true, errors: 0, warnings: 0 }]
  );
});

test('validateImportData: rejects non-array recipes', () => {
  const payload = { fabricateVersion: '1.0.0', system: { name: 'Test' } };
  assert.deepEqual(
    validateBoth({ ...payload, recipes: 'not-an-array' }, { ...payload, recipes: [] }),
    [{ valid: false, errors: 1, warnings: 0 }, { valid: true, errors: 0, warnings: 0 }]
  );
});

test('validateImportData: warns on recipe without name', () => {
  const payload = { fabricateVersion: '1.0.0', system: { name: 'Test' } };
  assert.deepEqual(
    validateBoth({ ...payload, recipes: [{ id: 'r1' }] }, { ...payload, recipes: [{ id: 'r1', name: 'R' }] }),
    [{ valid: true, errors: 0, warnings: 1 }, { valid: true, errors: 0, warnings: 0 }]
  );
  assert.ok(validateImportData({ ...payload, recipes: [{ id: 'r1' }] }).warnings[0].includes('r1'), 'names the recipe id');
});

test('validateImportData: accepts data with no recipes field', () => {
  const result = validateImportData({
    fabricateVersion: '1.0.0',
    system: { name: 'Test' }
  });

  assert.equal(result.valid, true);
});

test('validateImportData: reports invalid recipe objects', () => {
  const result = validateImportData({
    fabricateVersion: '1.0.0',
    system: { name: 'Test' },
    recipes: [null, 42, { id: 'valid', name: 'OK' }]
  });

  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 2, 'one error per invalid recipe, the valid one passes');
  assert.equal(new Set(result.errors).size, 2, 'the two errors are told apart');
});

// prepareForImport

test('prepareForImport: keep mode preserves IDs', () => {
  const data = {
    system: { id: 'sys-1', name: 'Test' },
    recipes: [{ id: 'r1', name: 'Recipe', craftingSystemId: '__SYSTEM_ID__' }]
  };

  const prepared = prepareForImport(data, 'keep');

  assert.equal(prepared.system.id, 'sys-1');
  assert.equal(prepared.recipes[0].id, 'r1');
});

test('prepareForImport: carries a case-only duplicate vocabulary through UNNORMALIZED', () => {
  // Case-only duplicates are collapsed at the DISPLAY layer and nowhere else. Storage and
  // transport stay case-preserving, so `Potions` and `potions` are two entries here and remain
  // two after an import; the screen collapses them to one row.
  const data = {
    system: { id: 'sys-1', name: 'Test', categories: ['Potions', 'potions'], itemTags: ['herb'] },
    recipes: []
  };

  const prepared = prepareForImport(data, 'keep');

  assert.deepEqual(prepared.system.categories, ['Potions', 'potions']);
});

test('prepareForImport: copy mode strips the system ID, appends "(Copy)", and regenerates recipe IDs', () => {
  const data = {
    system: { id: 'sys-1', name: 'Test System' },
    recipes: [{ id: 'r1', name: 'Recipe', craftingSystemId: '__SYSTEM_ID__' }]
  };

  const prepared = prepareForImport(data, 'copy', emptyCopyOptions());

  assert.equal(prepared.system.id, undefined, 'System ID should be stripped');
  assert.equal(prepared.system.name, 'Test System (Copy)');
  // Recipe ids are REGENERATED (not stripped) so book membership can be
  // remapped to them.
  assert.ok(prepared.recipes[0].id, 'Recipe ID should be regenerated, not stripped');
  assert.notEqual(prepared.recipes[0].id, 'r1', 'Recipe ID should be a fresh id');
});

test('prepareForImport: does not mutate original data', () => {
  const data = {
    system: { id: 'sys-1', name: 'Test' },
    recipes: [{ id: 'r1', name: 'Recipe' }]
  };

  prepareForImport(data, 'copy', emptyCopyOptions());

  assert.equal(data.system.id, 'sys-1', 'Original system ID should remain');
  assert.equal(data.recipes[0].id, 'r1', 'Original recipe ID should remain');
});

test('prepareForImport: handles missing recipes', () => {
  const data = { system: { id: 'sys-1', name: 'Test' } };

  const prepared = prepareForImport(data, 'keep');

  assert.ok(Array.isArray(prepared.recipes));
  assert.equal(prepared.recipes.length, 0);
});

// makeExportFilename

test('makeExportFilename: generates slug from system name', () => {
  const filename = makeExportFilename('Example System');

  assert.ok(filename.startsWith('fabricate-example-system-'));
  assert.ok(filename.endsWith('.json'));
});

test('makeExportFilename: handles special characters', () => {
  const filename = makeExportFilename('My  System!! (v2)');

  assert.ok(filename.startsWith('fabricate-my-system-v2-'));
  assert.ok(filename.endsWith('.json'));
  // No consecutive hyphens or leading/trailing hyphens in slug
  assert.ok(!filename.includes('--'), 'No consecutive hyphens');
});

test('makeExportFilename: handles empty name', () => {
  const filename = makeExportFilename('');

  assert.ok(filename.startsWith('fabricate-system-'));
  assert.ok(filename.endsWith('.json'));
});

test('makeExportFilename: includes date in ISO format', () => {
  const filename = makeExportFilename('Test');
  const dateMatch = filename.match(/(\d{4}-\d{2}-\d{2})/);

  assert.ok(dateMatch, 'Filename should contain ISO date');
});

// Gathering realms ride-along (export + import validation)

test('buildExportPayload: includes gatheringRealms on the system payload', () => {
  const system = makeSystem({
    gatheringRealms: [{ id: 'r1', craftingSystemId: 'sys-1', name: 'Verdant', enabled: true }],
    gatheringRealmSettings: { revealMode: 'alwaysVisible', modifierVisibility: 'visible' }
  });
  const payload = buildExportPayload(system, [], '1.0.0');
  assert.equal(payload.system.gatheringRealms.length, 1);
  assert.equal(payload.system.gatheringRealms[0].name, 'Verdant');
  assert.equal(payload.system.gatheringRealmSettings.revealMode, 'alwaysVisible');
});

test('validateImportData: rejects non-array gatheringRealms', () => {
  const result = validateImportData({
    fabricateVersion: '1.0.0',
    system: { name: 'X', gatheringRealms: { not: 'an array' } }
  });
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 1);
  const fixed = validateImportData({ fabricateVersion: '1.0.0', system: { name: 'X', gatheringRealms: [] } });
  assert.deepEqual(fixed.errors, [], 'an array of realms is accepted');
});

test('validateImportData: warns on a realm missing a name', () => {
  const realm = (fields) => ({ fabricateVersion: '1.0.0', system: { name: 'X', gatheringRealms: [{ id: 'r1', ...fields }] } });
  assert.deepEqual(validateBoth(realm({}), realm({ name: 'R' })), [
    { valid: true, errors: 0, warnings: 1 },
    { valid: true, errors: 0, warnings: 0 }
  ]);
  assert.ok(validateImportData(realm({})).warnings[0].includes('r1'), 'names the realm id');
});

test('validateImportData: accepts the legacy gatheringRegions key on read (pre-1.1.0 export)', () => {
  const result = validateImportData({
    fabricateVersion: '1.0.0',
    system: { name: 'X', gatheringRegions: { not: 'an array' } }
  });
  assert.equal(result.valid, false, 'legacy gatheringRegions is validated, not silently ignored');
  const canonical = validateImportData({
    fabricateVersion: '1.0.0',
    system: { name: 'X', gatheringRealms: { not: 'an array' } }
  });
  assert.deepEqual(result.errors, canonical.errors, 'reports under the canonical realm name');
});

// Schema v2 envelope + gathering authoring bundle

test('buildExportPayload: writes the explicit schemaVersion + runtimeStateIncluded markers', () => {
  const payload = buildExportPayload(makeSystem(), [], '1.0.0');
  // Schema version 6: the envelope carries `characterLibraries`, `travelConfig` and
  // `currencyConfig` plus the three world-scope entity slices.
  assert.equal(payload.schemaVersion, 6);
  assert.ok(payload.currencyConfig && typeof payload.currencyConfig === 'object');
  assert.ok(payload.travelConfig && typeof payload.travelConfig === 'object');
  assert.ok(Array.isArray(payload.travelConfig.realms));
  // The three world-scope entity slices ride the envelope in the ARRAY projection, one sub-key
  // per layer, even when the exporting world has never seeded them.
  for (const key of ['componentScope', 'essenceScope', 'toolScope']) {
    assert.ok(payload[key] && typeof payload[key] === 'object', `${key} rides the envelope`);
    for (const subKey of ['entities', 'defaults', 'membership']) {
      assert.ok(Array.isArray(payload[key][subKey]), `${key}.${subKey} is an array`);
    }
  }
  assert.equal(payload.runtimeStateIncluded, false);
  assert.ok(Array.isArray(payload.gatheringEnvironments));
  assert.ok(payload.gatheringConfig && typeof payload.gatheringConfig === 'object');
  assert.ok('system' in payload.gatheringConfig && 'shared' in payload.gatheringConfig);
});

test('buildExportPayload: filters environments to the exported system and strips nodeRuntime', () => {
  const environments = [
    { id: 'env-1', craftingSystemId: 'sys-1', name: 'Keep', nodeRuntime: { t: { remaining: 3 } } },
    { id: 'env-2', craftingSystemId: 'other', name: 'Drop', nodeRuntime: {} }
  ];
  const payload = buildExportPayload(makeSystem(), [], '1.0.0', environments, {});
  assert.equal(payload.gatheringEnvironments.length, 1);
  assert.equal(payload.gatheringEnvironments[0].id, 'env-1');
  assert.deepEqual(payload.gatheringEnvironments[0].nodeRuntime, {}, 'nodeRuntime stripped');
});

test('buildExportPayload: slices this system config + resets current condition state', () => {
  const gatheringConfig = {
    vocabularies: { weather: [{ id: 'clear' }, { id: 'rain' }] },
    conditions: { weather: 'rain', timeOfDay: 'night' },
    systems: {
      'sys-1': {
        rules: { rewardLimit: 2 },
        conditions: {
          weather: { enabled: true, current: 'rain', values: [{ id: 'clear' }, { id: 'rain' }] },
          timeOfDay: { enabled: true, current: 'night', values: [{ id: 'day' }] }
        }
      },
      'other': { rules: { rewardLimit: 9 } }
    }
  };
  const payload = buildExportPayload(makeSystem(), [], '1.0.0', [], gatheringConfig);
  // Only this system's slice is exported.
  assert.equal(payload.gatheringConfig.system.rules.rewardLimit, 2);
  // Authoring survives; runtime current is reset to defaults.
  assert.equal(payload.gatheringConfig.system.conditions.weather.enabled, true);
  assert.equal(payload.gatheringConfig.system.conditions.weather.current, 'clear');
  assert.equal(payload.gatheringConfig.system.conditions.timeOfDay.current, 'day');
  // Shared top-level current conditions reset too.
  assert.equal(payload.gatheringConfig.shared.conditions.weather, 'clear');
  assert.equal(payload.gatheringConfig.shared.conditions.timeOfDay, 'day');
});

test('validateImportData: upcasts a legacy payload then accepts it (no schemaVersion)', () => {
  const result = validateImportData({
    fabricateVersion: '1.5.0',
    system: { name: 'Legacy' },
    recipes: []
  });
  assert.equal(result.valid, true);
});

test('validateImportData: rejects a non-array gatheringEnvironments', () => {
  // Pinned to the CURRENT schema deliberately: a lower version routes through the upcast,
  // which defaults a malformed `gatheringEnvironments` to `[]` and would repair the very
  // field this test asserts is rejected.
  const result = validateImportData({
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '1.0.0',
    system: { name: 'X' },
    gatheringEnvironments: { not: 'array' }
  });
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 1);
  const fixed = validateImportData({
    schemaVersion: FABRICATE_EXPORT_SCHEMA_VERSION,
    fabricateVersion: '1.0.0',
    system: { name: 'X' },
    gatheringEnvironments: []
  });
  assert.deepEqual(fixed.errors, [], 'an array of environments is accepted');
});

test('prepareForImport: passes gathering bundle through in keep mode', () => {
  const data = buildExportPayload(
    makeSystem(),
    [makeRecipe()],
    '1.0.0',
    [{ id: 'env-1', craftingSystemId: 'sys-1', name: 'E', nodeRuntime: {} }],
    { systems: { 'sys-1': { rules: {} } }, vocabularies: {}, conditions: {} }
  );
  const prepared = prepareForImport(data, 'keep');
  assert.equal(prepared.gatheringEnvironments.length, 1);
  assert.ok(prepared.gatheringConfig.system);
});

test('export then import round-trips both category trees', async () => {
  const { normalizeSystem } = await import('../src/systems/normalize/system.js');
  const categoryTree = { parents: { rope: 'sundries' }, disabled: ['sundries'], order: { sundries: 0 } };
  const componentCategoryTree = { parents: { ingot: 'metal' }, disabled: [], order: { metal: 1 } };
  const system = makeSystem({
    categories: ['Sundries', 'Rope'],
    componentCategories: ['Metal', 'Ingot'],
    categoryTree,
    componentCategoryTree
  });
  const payload = JSON.parse(JSON.stringify(buildExportPayload(system, [], '1.0.0')));
  const imported = normalizeSystem(prepareForImport(payload, 'keep').system);
  assert.deepEqual([imported.categoryTree, imported.componentCategoryTree], [categoryTree, componentCategoryTree]);
});
