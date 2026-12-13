import test from 'node:test';
import assert from 'node:assert/strict';

import { installFoundryEnv } from './helpers/foundryEnv.js';
// The panel's side of the contract.
import { describeComponentDeleteImpact } from '../src/utils/recipeComponentReferences.js';

const { PERMISSION_CODES } = await import('../src/systems/manager/gmGate.js');
const { notifications } = installFoundryEnv();
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
/** Each toast as which of `names` it carries and the numbers it states. */
const toastFacts = (names) => notifications.map((n) => [names.filter((name) => n.includes(name)), n.match(/\d+/g)]);

/**
 * Plain recipe object whose toJSON() returns a deep, function-free copy (matching how Recipe
 * instances behave through the manager's transform and reference predicates).
 */
function makeRecipe(data) {
  return {
    ...data,
    toJSON() {
      const { toJSON, ...rest } = this;
      return structuredClone(rest);
    }
  };
}

/**
 * Recipe manager double that records updateRecipe calls and mirrors the real per-recipe
 * notification rule (emit unless notify === false), so we can prove suppression.
 */
function makeRecipeManager() {
  const updateCalls = [];
  const recipes = [
    makeRecipe({
      id: 'recipe-fire',
      name: 'Fire Brew',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [{ id: 's1', essences: { fire: 2 }, ingredientGroups: [], ingredients: [] }],
      resultGroups: [{ id: 'rg1', results: [{ componentId: 'potion' }] }]
    }),
    makeRecipe({
      id: 'recipe-iron',
      name: 'Iron Bar',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 's2',
          essences: {},
          ingredientGroups: [{ id: 'g2', options: [{ componentId: 'iron' }] }],
          ingredients: [{ componentId: 'iron' }]
        }
      ],
      resultGroups: [{ id: 'rg2', results: [{ componentId: 'bar' }] }]
    }),
    makeRecipe({
      id: 'recipe-none',
      name: 'Wood Plank',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 's3',
          essences: { water: 1 },
          ingredientGroups: [{ id: 'g3', options: [{ componentId: 'wood' }] }],
          ingredients: [{ componentId: 'wood' }]
        }
      ],
      resultGroups: [{ id: 'rg3', results: [{ componentId: 'plank' }] }]
    }),
    // Carries its component reference via a structured `match: { type: 'component', componentId }`
    // rather than a bare top-level `componentId`, so deletion must resolve the id through the match
    // handler (not the bare-field fallback) to strip/detect it.
    makeRecipe({
      id: 'recipe-match-iron',
      name: 'Match Iron Bar',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 's4',
          essences: {},
          ingredientGroups: [
            { id: 'g4', options: [{ match: { type: 'component', componentId: 'iron' } }] }
          ],
          ingredients: []
        }
      ],
      resultGroups: [{ id: 'rg4', results: [{ componentId: 'bar' }] }]
    }),
    // A recipe CONVERTED from single-step to multi-step by the shipped editor.
    makeRecipe({
      id: 'recipe-multistep-iron',
      name: 'Multi Step Iron',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 'ms-set',
          essences: {},
          ingredientGroups: [{ id: 'ms-g', options: [{ componentId: 'iron' }] }],
          ingredients: [{ componentId: 'iron' }]
        }
      ],
      resultGroups: [{ id: 'ms-rg', results: [{ componentId: 'bar' }] }],
      steps: [
        {
          id: 'ms-step-1',
          name: 'Step 1',
          ingredientSets: [
            {
              id: 'ms-set',
              essences: {},
              ingredientGroups: [{ id: 'ms-g', options: [{ componentId: 'iron' }] }],
              ingredients: [{ componentId: 'iron' }]
            }
          ],
          resultGroups: [{ id: 'ms-rg', results: [{ componentId: 'bar' }] }]
        }
      ]
    }),
    // Carries its component reference via the legacy `systemItem`/`systemItemId` alias match shape,
    // which the handler aliases to the component handler — deletion must still resolve and strip it.
    makeRecipe({
      id: 'recipe-alias-iron',
      name: 'Alias Iron Bar',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 's5',
          essences: {},
          ingredientGroups: [
            { id: 'g5', options: [{ match: { type: 'systemItem', systemItemId: 'iron' } }] }
          ],
          ingredients: []
        }
      ],
      resultGroups: [{ id: 'rg5', results: [{ componentId: 'bar' }] }]
    }),
    // Rewritten but NOT disabled. It names `bar` among ALTERNATIVES at both ends — an ingredient
    // group of two options and a result group of two results — so a delete that takes `bar` (or
    // `wood`) still leaves it with something to consume and something to produce.
    makeRecipe({
      id: 'recipe-assortment',
      name: 'Smith Assortment',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 's6',
          essences: {},
          ingredientGroups: [
            { id: 'g6', options: [{ componentId: 'wood' }, { componentId: 'plank' }] }
          ],
          ingredients: [{ componentId: 'wood' }]
        }
      ],
      resultGroups: [
        { id: 'rg6', results: [{ componentId: 'bar' }, { componentId: 'plank' }] }
      ]
    }),
    // ALREADY disabled, and it names `bar` as its only result.
    makeRecipe({
      id: 'recipe-shelved-bar',
      name: 'Shelved Bar Mould',
      craftingSystemId: 'sys',
      enabled: false,
      ingredientSets: [
        {
          id: 's7',
          essences: {},
          ingredientGroups: [{ id: 'g7', options: [{ componentId: 'plank' }] }],
          ingredients: [{ componentId: 'plank' }]
        }
      ],
      resultGroups: [{ id: 'rg7', results: [{ componentId: 'bar' }] }]
    })
  ];

  return {
    getRecipes(filters = {}) {
      if (filters.craftingSystemId) {
        return recipes.filter(recipe => recipe.craftingSystemId === filters.craftingSystemId);
      }
      return recipes;
    },
    async updateRecipe(recipeId, updates, options = {}) {
      updateCalls.push({ recipeId, updates, options });
      const idx = recipes.findIndex(recipe => recipe.id === recipeId);
      if (idx >= 0) recipes[idx] = makeRecipe({ ...updates, id: recipeId });
      if (options.notify !== false) {
        ui.notifications.info(`Recipe "${updates.name}" updated`);
      }
    },
    // The real `RecipeManager` exposes `save()`, and the component delete cascade batches
    // through it exactly as the essence cascade does: every rewrite is `{
    // persist: false }` and ONE trailing `save()` is the only persist.
    saveCalls: 0,
    savedRecipes: [],
    async save() {
      this.saveCalls += 1;
      this.savedRecipes.push(recipes.map((recipe) => recipe.toJSON()));
    },
    // The real `RecipeManager` exposes this, and the batched cascade now calls it ONCE to restore
    // the change signal that `emitChange: false` suppresses on every rewrite.
    notifyCalls: 0,
    notifyRecipesChanged() {
      this.notifyCalls += 1;
    },
    // Spy for the alchemy post-deletion reconcile. Tests set `conflictDisableResult` to the list of
    // recipes the real manager would disable.
    conflictDisableResult: [],
    disableCalls: [],
    async disableSignatureConflicts(systemId) {
      this.disableCalls.push(systemId);
      return this.conflictDisableResult;
    },
    updateCalls
  };
}

function makeManager(recipeManager) {
  const manager = new CraftingSystemManager(recipeManager);
  manager.initialized = true;
  // `save()` IS the `craftingSystems` world-setting write, so counting it is how "one
  // crafting-system write regardless of set size" becomes falsifiable rather than asserted in a doc
  // block.
  manager.saveCalls = 0;
  manager.savedComponentIds = [];
  manager.save = async () => {
    manager.saveCalls += 1;
    manager.savedComponentIds.push(
      (manager.getSystem('sys')?.components || []).map((component) => component.id)
    );
  };
  manager.systems.set('sys', manager._normalizeSystem({
    id: 'sys',
    name: 'Alchemy',
    features: { essences: true },
    components: [
      { id: 'iron', name: 'Iron' },
      { id: 'wood', name: 'Wood' },
      { id: 'unused', name: 'Unused' },
      { id: 'potion', name: 'Potion' },
      { id: 'bar', name: 'Bar' },
      { id: 'plank', name: 'Plank' }
    ],
    essenceDefinitions: [
      { id: 'fire', name: 'Fire' },
      { id: 'water', name: 'Water' },
      { id: 'air', name: 'Air' }
    ]
  }));
  return manager;
}

test('deleteItem updates only recipes that reference the component, with one summary notification', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);
  const { name } = manager.getSystem('sys').components.find(c => c.id === 'iron');
  await manager.deleteItem('sys', 'iron');

  assert.deepEqual(
    recipeManager.updateCalls.map(call => call.recipeId),
    ['recipe-iron', 'recipe-match-iron', 'recipe-multistep-iron', 'recipe-alias-iron'],
    'every iron-referencing recipe is updated — including the structured-match, legacy-alias and multi-step forms'
  );
  for (const call of recipeManager.updateCalls) {
    assert.equal(call.options.notify, false, 'per-recipe notification suppressed');
  }
  assert.deepEqual(toastFacts([name]), [[[name], ['4']]], 'one summary naming the component, four recipes');
});

test('deleteItem strips a structured component-match ingredient and disables the emptied recipe', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteItem('sys', 'iron');

  const matchUpdate = recipeManager.updateCalls.find(call => call.recipeId === 'recipe-match-iron');
  assert.ok(matchUpdate, 'the structured-match recipe is updated');
  // The sole ingredient option referenced iron via `match: { type: 'component', componentId }`, so
  // stripping it empties the only ingredient set and the recipe is disabled.
  assert.equal(matchUpdate.updates.ingredientSets.length, 0, 'emptied ingredient set is dropped');
  assert.equal(matchUpdate.updates.enabled, false, 'recipe left without ingredient sets is disabled');
});

test('deleteItem strips a legacy systemItem-alias match ingredient', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteItem('sys', 'iron');

  const aliasUpdate = recipeManager.updateCalls.find(call => call.recipeId === 'recipe-alias-iron');
  assert.ok(aliasUpdate, 'the legacy systemItem-alias recipe is detected and updated');
  assert.equal(aliasUpdate.updates.ingredientSets.length, 0, 'emptied ingredient set is dropped');
  assert.equal(aliasUpdate.updates.enabled, false, 'recipe left without ingredient sets is disabled');
});

test('deleteItem disables a recipe whose only RESULT was the deleted component', async () => {
  // The result side of the strip, and the branch that decides "no longer craftable".
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteItem('sys', 'bar');

  const ironUpdate = recipeManager.updateCalls.find(call => call.recipeId === 'recipe-iron');
  assert.ok(ironUpdate, 'the recipe producing the deleted component is updated');
  assert.equal(ironUpdate.updates.resultGroups.length, 0, 'the emptied result group is dropped');
  assert.ok(
    !('results' in ironUpdate.updates),
    'and the retired flat alias is not written back into the update payload'
  );
  assert.equal(ironUpdate.updates.enabled, false, 'a recipe left with no results is disabled');
  assert.equal(
    ironUpdate.updates.ingredientSets.length,
    1,
    'while its untouched ingredient set survives — the disable is the results rule, not a wipe'
  );
});

test('_recipeReferencesComponent detects structured-match and legacy-alias component references', () => {
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const matchRecipe = makeRecipe({
    id: 'r-match',
    craftingSystemId: 'sys',
    ingredientSets: [
      {
        id: 's',
        ingredientGroups: [{ id: 'g', options: [{ match: { type: 'component', componentId: 'iron' } }] }],
        ingredients: []
      }
    ],
    resultGroups: []
  });
  const aliasRecipe = makeRecipe({
    id: 'r-alias',
    craftingSystemId: 'sys',
    ingredientSets: [
      {
        id: 's',
        ingredientGroups: [{ id: 'g', options: [{ match: { type: 'systemItem', systemItemId: 'iron' } }] }],
        ingredients: []
      }
    ],
    resultGroups: []
  });
  const unrelated = makeRecipe({
    id: 'r-none',
    craftingSystemId: 'sys',
    ingredientSets: [
      {
        id: 's',
        ingredientGroups: [{ id: 'g', options: [{ match: { type: 'component', componentId: 'wood' } }] }],
        ingredients: []
      }
    ],
    resultGroups: []
  });

  assert.equal(manager._recipeReferencesComponent(matchRecipe, 'iron'), true);
  assert.equal(manager._recipeReferencesComponent(aliasRecipe, 'iron'), true);
  assert.equal(manager._recipeReferencesComponent(unrelated, 'iron'), false);
});

test('deleteItem with no referencing recipes emits no notification', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const result = await manager.deleteItem('sys', 'unused');

  assert.equal(result, true);
  assert.deepEqual(recipeManager.updateCalls, []);
  assert.deepEqual(notifications, []);
  assert.ok(!manager.getSystem('sys').components.some(c => c.id === 'unused'));
});

test('deleteEssence strips the essence from referencing recipes and disables emptied recipes', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);
  const { name } = manager.getSystem('sys').essenceDefinitions.find(def => def.id === 'fire');
  await manager.deleteEssence('sys', 'fire');

  assert.deepEqual(
    recipeManager.updateCalls.map(call => call.recipeId),
    ['recipe-fire'],
    'only the fire-referencing recipe is updated'
  );
  const update = recipeManager.updateCalls[0];
  assert.equal(update.options.notify, false, 'per-recipe notification suppressed');
  assert.equal(update.updates.ingredientSets.length, 0, 'emptied ingredient set is dropped');
  assert.equal(update.updates.enabled, false, 'recipe left without ingredient sets is disabled');
  assert.deepEqual(toastFacts([name]), [[[name], ['1']]], 'one summary naming the essence, one recipe');
  assert.ok(!manager.getSystem('sys').essenceDefinitions.some(def => def.id === 'fire'));
});

test('deleteEssence with no referencing recipes removes the definition silently', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const result = await manager.deleteEssence('sys', 'air');

  assert.equal(result, true);
  assert.deepEqual(recipeManager.updateCalls, []);
  assert.deepEqual(notifications, []);
  assert.ok(!manager.getSystem('sys').essenceDefinitions.some(def => def.id === 'air'));
});

test('deleteEssence returns false for an unknown essence', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const result = await manager.deleteEssence('sys', 'nonexistent');

  assert.equal(result, false);
  assert.deepEqual(recipeManager.updateCalls, []);
  assert.deepEqual(notifications, []);
});

function makeAlchemyManager(recipeManager) {
  const manager = makeManager(recipeManager);
  const system = manager.getSystem('sys');
  system.resolutionMode = 'alchemy';
  return manager;
}

test('deleteItem in alchemy mode disables conflicting recipes and notifies their names', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  recipeManager.conflictDisableResult = [
    { id: 'recipe-fire', name: 'Fire Brew' },
    { id: 'recipe-none', name: 'Wood Plank' }
  ];
  const manager = makeAlchemyManager(recipeManager);

  await manager.deleteItem('sys', 'iron');

  assert.deepEqual(recipeManager.disableCalls, ['sys'], 'reconcile runs for alchemy systems');
  const names = recipeManager.conflictDisableResult.map(r => r.name);
  const counted = toastFacts(names).some(([carried, n]) => carried.length === 2 && n?.join(',') === '2');
  assert.ok(counted, 'a summary counts and lists the disabled recipe names');
});

test('deleteEssence in alchemy mode runs the signature reconcile', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  recipeManager.conflictDisableResult = [{ id: 'recipe-fire', name: 'Fire Brew' }];
  const manager = makeAlchemyManager(recipeManager);

  await manager.deleteEssence('sys', 'fire');

  assert.deepEqual(recipeManager.disableCalls, ['sys']);
  const [{ name }] = recipeManager.conflictDisableResult;
  assert.ok(toastFacts([name]).some(([carried, n]) => carried.length === 1 && n?.join(',') === '1'));
});

test('deletion in a non-alchemy system does not run the signature reconcile', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteItem('sys', 'iron');

  assert.deepEqual(recipeManager.disableCalls, [], 'reconcile is skipped outside alchemy mode');
});

// --- First-class essence OPTION deletion ------------------------

// A recipe manager whose recipe carries the essence via a first-class ingredient OPTION (`match: {
// type: 'essence', ... }`) inside a group, NOT the legacy per-set essences map — deleteEssence must
// strip the option and recipeReferencesEssence must detect it via the option shape.
function makeEssenceOptionRecipeManager() {
  const updateCalls = [];
  const recipes = [
    makeRecipe({
      id: 'recipe-fire-opt',
      name: 'Fire Option Brew',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [
        {
          id: 's1',
          ingredientGroups: [
            { id: 'g-comp', options: [{ match: { type: 'component', componentId: 'iron' } }] },
            { id: 'g-ess', options: [{ quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 2 } }] },
          ],
        },
      ],
      resultGroups: [{ id: 'rg1', results: [{ componentId: 'bar' }] }],
    }),
  ];
  return {
    getRecipes(filters = {}) {
      if (filters.craftingSystemId) {
        return recipes.filter((recipe) => recipe.craftingSystemId === filters.craftingSystemId);
      }
      return recipes;
    },
    async updateRecipe(recipeId, updates, options = {}) {
      updateCalls.push({ recipeId, updates, options });
    },
    // See the note on the sibling double: the real `RecipeManager` has `save()`, so this one does too.
    saveCalls: 0,
    async save() {
      this.saveCalls += 1;
    },
    notifyCalls: 0,
    notifyRecipesChanged() {
      this.notifyCalls += 1;
    },
    conflictDisableResult: [],
    disableCalls: [],
    async disableSignatureConflicts(systemId) {
      this.disableCalls.push(systemId);
      return this.conflictDisableResult;
    },
    updateCalls,
  };
}

test('deleteEssence detects and strips a first-class essence OPTION (not just the legacy map)', async () => {
  notifications.length = 0;
  const recipeManager = makeEssenceOptionRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteEssence('sys', 'fire');

  assert.deepEqual(
    recipeManager.updateCalls.map((call) => call.recipeId),
    ['recipe-fire-opt'],
    'the recipe is detected via its essence OPTION shape'
  );
  const update = recipeManager.updateCalls[0];
  const groups = update.updates.ingredientSets[0].ingredientGroups;
  // The essence group (its only option was the deleted essence) is dropped; the
  // component group survives.
  assert.equal(groups.length, 1, 'the emptied essence group is removed');
  assert.equal(groups[0].id, 'g-comp', 'the component group is retained');
  assert.equal(update.updates.enabled, true, 'the recipe still has ingredients/results, so it stays enabled');
});

// The batched set delete. `deleteComponents` exists so a set delete issues ONE
// `craftingSystems` write and ONE `recipes` write instead of N and N x M.

test('deleteComponents rewrites each referencing recipe ONCE for the whole set', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // `iron` and `wood` are named by disjoint recipes here, so the union is the plain sum;
  // the shared-recipe case is the test below.
  const result = await manager.deleteComponents('sys', ['iron', 'wood']);

  assert.equal(result.deleted, 2);
  assert.deepEqual(result.componentIds, ['iron', 'wood']);
  assert.deepEqual(
    recipeManager.updateCalls.map((call) => call.recipeId),
    [
      'recipe-iron',
      'recipe-none',
      'recipe-match-iron',
      'recipe-multistep-iron',
      'recipe-alias-iron',
      'recipe-assortment'
    ],
    'every referencing recipe is rewritten exactly once, in one pass over the recipe list'
  );
});

test('deleteComponents counts a SHARED recipe once rather than summing per component', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // `recipe-iron` names iron as an ingredient AND bar as its result.
  const result = await manager.deleteComponents('sys', ['iron', 'bar']);

  const ironRewrites = recipeManager.updateCalls.filter(
    (call) => call.recipeId === 'recipe-iron'
  );
  assert.equal(ironRewrites.length, 1, 'the shared recipe is written once, not once per component');
  assert.equal(
    result.recipesUpdated,
    new Set(recipeManager.updateCalls.map((call) => call.recipeId)).size,
    'the reported count is the DISTINCT recipe count'
  );
});

test('deleteComponents persists the recipe rewrites in ONE save, not one per recipe', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteComponents('sys', ['iron', 'wood']);

  assert.ok(recipeManager.updateCalls.length > 1, 'several recipes were rewritten');
  for (const call of recipeManager.updateCalls) {
    assert.equal(call.options.persist, false, 'no rewrite persists on its own');
    assert.equal(call.options.emitChange, false, 'no rewrite emits its own change');
    assert.equal(call.options.notify, false, 'per-recipe notification suppressed');
  }
  assert.equal(recipeManager.saveCalls, 1, 'exactly one trailing recipes save for the whole set');
});

test('deleteComponents reports the recipes it leaves uncraftable, and disables them', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // `bar` is the ONLY result of recipe-iron, recipe-match-iron and recipe-alias-iron, so deleting
  // it leaves each with nothing to produce.
  const enabledBefore = new Set(
    recipeManager
      .getRecipes({})
      .filter((recipe) => recipe.enabled !== false)
      .map((recipe) => recipe.id)
  );
  const result = await manager.deleteComponents('sys', ['bar']);

  const clamped = recipeManager.updateCalls.filter((call) => call.updates.enabled === false);
  const transitioned = clamped.filter((call) => enabledBefore.has(call.recipeId));
  assert.equal(
    result.recipesDisabled,
    transitioned.length,
    'the reported disable count equals the number actually taken from enabled to disabled'
  );
  assert.ok(result.recipesDisabled > 0, 'losing the only result disables the recipe');
  assert.ok(
    clamped.length > transitioned.length,
    'and an already-disabled recipe was clamped without being counted — otherwise the guard is unexercised'
  );
});

test('deleteComponents ignores unknown ids and is a no-op for an empty selection', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const empty = await manager.deleteComponents('sys', []);
  assert.deepEqual(empty, {
    deleted: 0,
    componentIds: [],
    membershipsParted: 0,
    recipesUpdated: 0,
    recipesDisabled: 0,
  });

  const unknown = await manager.deleteComponents('sys', ['nope', 'also-nope']);
  assert.deepEqual(unknown, {
    deleted: 0,
    componentIds: [],
    membershipsParted: 0,
    recipesUpdated: 0,
    recipesDisabled: 0,
  });
  assert.equal(recipeManager.updateCalls.length, 0, 'nothing is written for a no-op');
});

test('deleteComponents removes the components from the system', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteComponents('sys', ['iron', 'unused']);

  const remaining = manager.getSystem('sys').components.map((component) => component.id);
  assert.ok(!remaining.includes('iron'));
  assert.ok(!remaining.includes('unused'));
  assert.ok(remaining.includes('wood'), 'unselected components are untouched');
});

test('deleteComponents deletes a recipe-referenced component rather than refusing it', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // Warned, not blocked — the same rule the essence delete follows. `iron` is referenced by
  // three recipes and is deleted anyway.
  const result = await manager.deleteComponents('sys', ['iron']);

  assert.equal(result.deleted, 1, 'nothing is skipped on account of recipe usage');
  assert.ok(!manager.getSystem('sys').components.some((c) => c.id === 'iron'));
});

test('deleteItem and deleteComponents agree — the singular is the set of one', async () => {
  notifications.length = 0;
  const singleManagerRecipes = makeRecipeManager();
  const singleManager = makeManager(singleManagerRecipes);
  await singleManager.deleteItem('sys', 'iron');

  notifications.length = 0;
  const setManagerRecipes = makeRecipeManager();
  const setManager = makeManager(setManagerRecipes);
  await setManager.deleteComponents('sys', ['iron']);

  assert.deepEqual(
    setManagerRecipes.updateCalls.map((call) => call.recipeId),
    singleManagerRecipes.updateCalls.map((call) => call.recipeId),
    'both routes rewrite the same recipes'
  );
  assert.deepEqual(
    setManager.getSystem('sys').components.map((c) => c.id),
    singleManager.getSystem('sys').components.map((c) => c.id),
    'both routes leave the same components behind'
  );
});


test('deleting a component strips it from STEP ingredient sets too', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteComponents('sys', ['iron']);

  const update = recipeManager.updateCalls.find((call) => call.recipeId === 'recipe-multistep-iron');
  assert.ok(update, 'the converted multi-step recipe is detected as referencing iron');

  const stepSets = update.updates.steps?.[0]?.ingredientSets || [];
  const stepNamesIron = JSON.stringify(stepSets).includes('iron');
  assert.equal(
    stepNamesIron,
    false,
    'the STEP copy must be stripped too — it is the only path `getExecutionSteps()` executes'
  );
});

test('a converted multi-step recipe left with no executable path is DISABLED', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // The component delete cascade must read step ingredient sets as well as recipe-level ones, so
  // this recipe is disabled.
  await manager.deleteComponents('sys', ['iron']);

  const update = recipeManager.updateCalls.find((call) => call.recipeId === 'recipe-multistep-iron');
  assert.equal(
    update.updates.enabled,
    false,
    'losing its only ingredient in every copy makes it uncraftable, so it must be disabled'
  );
});


test('a three-step recipe left with one empty step is disabled by the component delete', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const step = (id, result) => ({
    id,
    ingredientSets: [
      {
        id: `${id}-set`,
        essences: {},
        ingredientGroups: [{ id: `${id}-g`, options: [{ componentId: 'wood' }] }]
      }
    ],
    resultGroups: [{ id: `${id}-rg`, results: [{ componentId: result }] }]
  });
  recipeManager.getRecipes({}).push(
    makeRecipe({
      id: 'recipe-three-step',
      name: 'Three Steps',
      craftingSystemId: 'sys',
      enabled: true,
      ingredientSets: [],
      resultGroups: [],
      steps: [step('st1', 'bar'), step('st2', 'iron'), step('st3', 'bar')]
    })
  );
  const manager = makeManager(recipeManager);

  await manager.deleteComponents('sys', ['iron']);

  const update = recipeManager.updateCalls.find((call) => call.recipeId === 'recipe-three-step');
  assert.ok(update, 'the recipe names iron as a step result');
  assert.deepEqual(update.updates.steps[1].resultGroups, [], 'step 2 lost its only result group');
  assert.equal(update.updates.enabled, false, 'one empty step makes the whole recipe uncraftable');
});

test('a batched delete emits exactly ONE recipes-changed signal, and never zero', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // Every rewrite is issued with `emitChange: false`, so without an explicit batch-level signal the
  // acting client would receive NOTHING: `settingChangeBridge` re-emits only when `reload()`
  // reports a change, and on the writing client the in-memory map already equals the saved setting.
  await manager.deleteComponents('sys', ['iron', 'wood']);

  assert.ok(recipeManager.updateCalls.length > 1, 'several recipes were rewritten');
  for (const call of recipeManager.updateCalls) {
    assert.equal(call.options.emitChange, false, 'no rewrite emits its own change');
  }
  assert.equal(recipeManager.notifyCalls, 1, 'exactly one signal for the whole batch');
});

test('the SINGULAR delete also emits a recipes-changed signal', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // `deleteItem` does not call `_notifySystemsChanged()`, so the batched recipes signal is
  // its ONLY change notification. Losing it is invisible to every other assertion here.
  await manager.deleteItem('sys', 'iron');

  assert.equal(recipeManager.notifyCalls, 1);
});

test('a delete that rewrites NOTHING emits no signal and saves nothing', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // `unused` is named by no recipe, so there is nothing to announce.
  await manager.deleteComponents('sys', ['unused']);

  assert.equal(recipeManager.updateCalls.length, 0);
  assert.equal(recipeManager.saveCalls, 0, 'no recipes write for a component no recipe names');
  assert.equal(recipeManager.notifyCalls, 0, 'and no spurious signal');
});

// The stated/executed contract, the write budget, and the GM gate. The central claim
// is that the numbers the bulk panel STATES are exactly what the write PERFORMS.

test('the STATED impact equals what the delete PERFORMS, on one fixture', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // The fixture is chosen so the three stated numbers are three DIFFERENT numbers, and in
  // particular so `recipesRewritten > recipesDisabled > 0`.
  const ids = ['iron', 'bar'];
  const enabledBefore = new Set(
    recipeManager
      .getRecipes({})
      .filter((recipe) => recipe.enabled !== false)
      .map((recipe) => recipe.id)
  );
  const stated = describeComponentDeleteImpact(ids, recipeManager.getRecipes({}));

  const performed = await manager.deleteComponents('sys', ids);

  assert.equal(
    performed.recipesUpdated,
    stated.recipesRewritten,
    'the panel promised a rewrite count the write did not match'
  );
  assert.equal(
    performed.recipesDisabled,
    stated.recipesDisabled,
    'the panel promised a disable count the write did not match'
  );
  assert.equal(performed.deleted, stated.deletable);

  // Negative controls. Any two of these three numbers being equal makes the comparison
  // above satisfiable by an implementation that returns the wrong one, so each pair is
  // separated explicitly rather than left to the fixture's good behaviour.
  assert.ok(stated.recipesRewritten > 1, 'more than one recipe is rewritten');
  assert.ok(stated.recipesDisabled > 0, 'and some of them are left uncraftable');
  assert.ok(
    stated.recipesRewritten > stated.recipesDisabled,
    'the rewrite count and the disable count are genuinely different numbers'
  );
  assert.ok(
    stated.deletable !== stated.recipesRewritten && stated.deletable !== stated.recipesDisabled,
    'and neither of them is the component count'
  );
  // The guard that makes `recipesDisabled` a transition count is only exercised while an
  // already-disabled recipe is actually part of the rewritten set.
  assert.ok(
    recipeManager.updateCalls.some((call) => call.recipeId === 'recipe-shelved-bar'),
    'the already-disabled recipe really is rewritten by this selection'
  );

  // And the executed numbers are what the write DID, not a third count computed beside it.
  assert.equal(
    new Set(recipeManager.updateCalls.map((call) => call.recipeId)).size,
    stated.recipesRewritten
  );
  assert.equal(
    recipeManager.updateCalls.filter(
      (call) => call.updates.enabled === false && enabledBefore.has(call.recipeId)
    ).length,
    stated.recipesDisabled,
    'the disable count is the enabled→disabled transitions, not every recipe left clamped'
  );
});

test('one craftingSystems write and one recipes write, regardless of set size', async () => {
  notifications.length = 0;
  const oneRecipes = makeRecipeManager();
  const one = makeManager(oneRecipes);
  await one.deleteComponents('sys', ['iron']);

  notifications.length = 0;
  const manyRecipes = makeRecipeManager();
  const many = makeManager(manyRecipes);
  await many.deleteComponents('sys', ['iron', 'wood', 'bar', 'potion', 'unused']);

  assert.equal(one.saveCalls, 1, 'a one-component delete issues one crafting-system write');
  assert.equal(many.saveCalls, 1, 'and so does a five-component delete — the budget is per CALL');
  assert.equal(oneRecipes.saveCalls, 1);
  assert.equal(
    manyRecipes.saveCalls,
    1,
    'one recipes write for five components across six recipes'
  );

  // The control that makes the equal counts mean batching rather than a delete that simply
  // did less: the larger set genuinely rewrote strictly more recipes.
  assert.ok(
    manyRecipes.updateCalls.length > oneRecipes.updateCalls.length,
    'the larger set genuinely rewrote more recipes'
  );
});

test('the CONTENTS the write persists are the rewritten ones, not the pre-delete bodies', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  await manager.deleteComponents('sys', ['iron', 'wood']);

  // Read at `save()` time, not at the end of the test.
  const persistedRecipes = recipeManager.savedRecipes.at(-1);
  assert.ok(persistedRecipes, 'the recipes save happened');
  assert.equal(
    JSON.stringify(persistedRecipes).includes('"iron"'),
    false,
    'no persisted recipe still names the deleted component'
  );
  assert.equal(JSON.stringify(persistedRecipes).includes('"wood"'), false);
  // Negative control: an unrelated reference survives in the same snapshot, so the two
  // assertions above are not passing against an empty or truncated payload.
  assert.equal(
    JSON.stringify(persistedRecipes).includes('"potion"'),
    true,
    'an unrelated reference survives — the snapshot is real'
  );

  assert.deepEqual(
    manager.savedComponentIds.at(-1),
    ['unused', 'potion', 'bar', 'plank'],
    'the crafting-system write persists exactly the surviving components'
  );
});

test('a NON-GM caller writes nothing through either delete', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // Every test double here is omnipotent — none of them refuses a write — so a missing GM gate is
  // invisible to every other assertion in this file, and the smoke harness runs as a GM.
  game.user.isGM = false;
  try {
    await assert.rejects(
      () => manager.deleteComponents('sys', ['iron']),
      { code: PERMISSION_CODES.GM_REQUIRED },
      'the set delete is GM-gated'
    );
    await assert.rejects(
      () => manager.deleteItem('sys', 'iron'),
      { code: PERMISSION_CODES.GM_REQUIRED },
      'and so is the singular delete it shares a body with'
    );
  } finally {
    game.user.isGM = true;
  }

  assert.equal(recipeManager.updateCalls.length, 0, 'no recipe was rewritten');
  assert.equal(recipeManager.saveCalls, 0, 'no recipes write');
  assert.equal(manager.saveCalls, 0, 'no crafting-system write');
  assert.ok(
    manager.getSystem('sys').components.some((component) => component.id === 'iron'),
    'and the component is still there'
  );
});

test('the batch-level cascade helpers run once per CALL, not once per component', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);
  // The alchemy reconcile is gated on the system's resolution mode, so the fixture opts in
  // before the helper can run at all.
  manager.getSystem('sys').resolutionMode = 'alchemy';

  const hooksBefore = globalThis.Hooks;
  const hookNames = [];
  globalThis.Hooks = { callAll: (name) => hookNames.push(name) };
  try {
    await manager.deleteComponents('sys', ['iron', 'wood', 'bar']);
  } finally {
    globalThis.Hooks = hooksBefore;
  }

  assert.equal(recipeManager.disableCalls.length, 1, 'one alchemy signature reconcile per call');
  assert.equal(recipeManager.notifyCalls, 1, 'one recipes-changed signal per call');
  assert.equal(recipeManager.saveCalls, 1, 'one recipes persist per call');
  assert.equal(manager.saveCalls, 1, 'one crafting-system persist per call');
  assert.equal(
    hookNames.filter((name) => name === 'fabricate.craftingSystemsChanged').length,
    1,
    'one systems-changed hook per call'
  );
  assert.equal(notifications.length, 1, 'one summary notification, not one per component');
});

test('salvage RUN cleanup is the one per-component pass, and is pinned as such', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const removed = [];
  const fabricateBefore = game.fabricate;
  game.fabricate = {
    ...fabricateBefore,
    getSalvageRunManager: () => ({
      async removeRunsForComponent(componentId) {
        removed.push(componentId);
      },
    }),
  };
  try {
    await manager.deleteComponents('sys', ['iron', 'wood', 'bar']);
  } finally {
    game.fabricate = fabricateBefore;
  }

  // Asserted rather than quietly tolerated.
  assert.deepEqual(removed, ['iron', 'wood', 'bar'], 'one pass per deleted component');
});

test('with no SalvageRunManager the cleanup walks every actor once per component', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  // The branch the case above does NOT reach.
  const reads = [];
  const writes = [];
  const makeActor = (id, history) => {
    const container = { history };
    return {
      id,
      getFlag(_scope, key) {
        reads.push(`${id}|${key}`);
        return key === 'fabricate.salvageRuns' ? container : null;
      },
      async setFlag(_scope, key, value) {
        writes.push({ actorId: id, key, componentIds: value.history.map((run) => run.componentId) });
        container.history = value.history;
      },
    };
  };

  const actorsBefore = game.actors;
  game.actors = [
    makeActor('actor-a', [
      { componentId: 'iron', craftingSystemId: 'sys' },
      { componentId: 'wood', craftingSystemId: 'sys' },
      // Another system's run for the same component: the filter is scoped by system, so this
      // must survive both passes.
      { componentId: 'iron', craftingSystemId: 'other-sys' },
    ]),
    makeActor('actor-b', [{ componentId: 'plank', craftingSystemId: 'sys' }]),
  ];
  try {
    await manager.deleteComponents('sys', ['iron', 'wood']);
  } finally {
    game.actors = actorsBefore;
  }

  assert.equal(
    reads.length,
    4,
    'every actor is re-read once per deleted component — actors x components, the cost a set-wise form would remove'
  );
  assert.deepEqual(
    writes.map((write) => write.actorId),
    ['actor-a', 'actor-a'],
    'only the actor whose history actually changed is written, once per matching component'
  );
  assert.deepEqual(
    writes.at(-1).componentIds,
    ['iron'],
    "the surviving entry is the OTHER system's run for the same component, not a leftover of this one"
  );
});

test('deleteComponents returns the exact field names its callers read by name', async () => {
  notifications.length = 0;
  const recipeManager = makeRecipeManager();
  const manager = makeManager(recipeManager);

  const result = await manager.deleteComponents('sys', ['iron']);

  // A SEAM, not a redundant shape check.
  assert.deepEqual(
    Object.keys(result).sort(),
    ['componentIds', 'deleted', 'membershipsParted', 'recipesDisabled', 'recipesUpdated'],
    'the returned field names are a published contract, not an implementation detail'
  );
  assert.equal(typeof result.deleted, 'number');
  assert.equal(typeof result.recipesUpdated, 'number');
  assert.equal(typeof result.recipesDisabled, 'number');
  assert.equal(typeof result.membershipsParted, 'number');
  assert.ok(Array.isArray(result.componentIds));

  // The no-op return travels a different code path and must carry the same names, or a delete
  // that matched nothing reports through a differently-shaped object.
  const noop = await manager.deleteComponents('sys', ['nothing-named-this']);
  assert.deepEqual(Object.keys(noop).sort(), Object.keys(result).sort());
});
