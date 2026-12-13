/**
 * The WRITE boundary for durable-flag map keys. Reader-side repair
 * (`src/systems/recipeKeyedFlagEntries.js`) is best-effort, for worlds that already carry such an
 * id.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { plainErrorNaming } from './helpers/plainErrorNaming.js';

let idSeq = 0;
const settingsStore = new Map();

globalThis.foundry = {
  utils: {
    randomID: () => `rid-${++idSeq}`,
    getProperty: (obj, path) =>
      String(path || '')
        .split('.')
        .reduce((value, key) => value?.[key], obj),
  },
};

globalThis.game = {
  user: { isGM: true },
  actors: [],
  fabricate: {},
  settings: {
    get: (_namespace, key) => settingsStore.get(key),
    set: async (_namespace, key, value) => {
      settingsStore.set(key, value);
      return value;
    },
  },
};

globalThis.ui = { notifications: { info: () => {}, warn: () => {}, error: () => {} } };

const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { isSafeFlagKeySegment } = await import('../src/config/flags.js');

function makeRecipeManager() {
  const manager = new RecipeManager();
  manager.initialized = true;
  return manager;
}

function recipeData(id) {
  return { id, name: 'Imported Recipe', craftingSystemId: 'sys-1' };
}

// The id guard runs BEFORE structural validation, so an authoring shell is enough to
// exercise it and the tests do not depend on the unrelated completeness contract.
const draft = { allowIncomplete: true, notify: false };

// The three separators that actually reach these ids in the wild: a dot (the one that
// nests), plus a space and a slash, which `isSafeFlagKeySegment` also refuses.
const UNSAFE_IDS = ['imported.recipe.id', 'a.b', 'has space', 'has/slash'];

test('createRecipe REFUSES a dotted recipe id at intake', async () => {
  const manager = makeRecipeManager();

  await assert.rejects(
    () => manager.createRecipe(recipeData('imported.recipe.id'), draft),
    plainErrorNaming('recipe id', 'imported.recipe.id'),
    'the id is named in the error so an import report can point at the offending recipe'
  );
  assert.equal(manager.getRecipes().length, 0, 'and nothing is persisted');
});

test('createRecipe refuses every unsafe id shape, and accepts a generated one', async () => {
  const manager = makeRecipeManager();

  for (const id of UNSAFE_IDS) {
    assert.equal(isSafeFlagKeySegment(id), false, `${id} is an unsafe flag key segment`);
    await assert.rejects(
      () => manager.createRecipe(recipeData(id), draft),
      plainErrorNaming('recipe id', id)
    );
  }

  // `foundry.utils.randomID()` always satisfies the pattern, so the normal path is
  // unaffected — the guard must not be able to reject an id the module itself mints.
  const created = await manager.createRecipe(recipeData(undefined), draft);
  assert.ok(isSafeFlagKeySegment(created.id), 'a generated id passes');
  assert.equal(manager.getRecipes().length, 1);
});

test('a world ALREADY holding a dotted recipe id still loads (repair, not brick)', async () => {
  // `initialize()` / `reload()` rehydrate through `Recipe.fromJSON`, never `createRecipe`, so the
  // intake guard cannot retroactively refuse a recipe a previous version accepted.
  settingsStore.set('recipes', [recipeData('imported.recipe.id')]);
  const manager = new RecipeManager();
  await manager.initialize();

  assert.equal(manager.getRecipe('imported.recipe.id')?.name, 'Imported Recipe');
  settingsStore.delete('recipes');
});

test('createSystem REFUSES a dotted crafting-system id at intake', async () => {
  const manager = new CraftingSystemManager(makeRecipeManager());
  manager.initialized = true;

  await assert.rejects(
    () => manager.createSystem({ id: 'imported.system.id', name: 'Imported System' }),
    plainErrorNaming('system id', 'imported.system.id')
  );
  assert.equal(manager.getSystems().length, 0);
});

test('updateSystem cannot introduce a dotted system id (the id is pinned to the target)', async () => {
  // The other half of the system write boundary: `createSystem` is guarded, and
  // `updateSystem` overrides `id` with the id it was called for, so a payload carrying a
  // dotted `id` cannot smuggle one past the guard on an edit.
  const manager = new CraftingSystemManager(makeRecipeManager());
  manager.initialized = true;
  const system = await manager.createSystem({ id: 'safe-system', name: 'Safe' });

  const updated = await manager.updateSystem(system.id, { id: 'imported.system.id', name: 'Renamed' });

  assert.equal(updated.id, 'safe-system', 'the payload id is ignored');
  assert.equal(manager.getSystem('imported.system.id'), null, 'no dotted system is registered');
});
