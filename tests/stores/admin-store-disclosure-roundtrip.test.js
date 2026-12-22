/**
 * Disclosures through the real `createAdminStore`: the editor's draft carries them, and they survive
 * save, reload, an unrelated edit and duplicate; a row re-pointed in the draft loses its own.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { get } from 'svelte/store';

import { fromValue, toValue } from '../../src/ui/svelte/components/pickerRowKinds.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';

const { createAdminStore } = await import('../../src/ui/svelte/stores/adminStore.js');
const { RecipeManager } = await import('../../src/systems/RecipeManager.js');
const { Recipe } = await import('../../src/models/Recipe.js');

const SHOWN = Object.freeze({ description: 'component', openSheet: true });
const HIDDEN = Object.freeze({ hidden: true, hiddenName: 'Strange draught' });

const RECIPE = Object.freeze({
  id: 'r-1',
  name: 'Healing Draught',
  craftingSystemId: 'sys1',
  enabled: false,
  toolIds: ['tool-still'],
  toolDisclosures: { 'tool-still': SHOWN },
  ingredientSets: [
    {
      id: 'set-1',
      ingredientGroups: [
        {
          id: 'grp-1',
          options: [
            {
              quantity: 1,
              match: { type: 'component', componentId: 'cmp-herb' },
              disclosure: SHOWN,
            },
          ],
        },
      ],
    },
  ],
  resultGroups: [
    {
      id: 'rg-1',
      name: 'On success',
      results: [{ id: 'res-1', componentId: 'cmp-potion', quantity: 1, disclosure: HIDDEN }],
    },
  ],
});

let previous;
before(() => {
  previous = { foundry: globalThis.foundry, game: globalThis.game, ui: globalThis.ui };
});
after(() => {
  Object.assign(globalThis, previous);
});

describe('disclosures through the admin store', () => {
  let recipeManager;
  let store;

  async function loadStore() {
    store = createAdminStore(
      createServices(makeSystem({ items: [{ id: 'cmp-herb' }, { id: 'cmp-potion' }] }), [], [], {
        getRecipeManager: () => recipeManager,
        getAccessCharacterActors: () => [],
        notify: { info: () => {}, warn: () => {}, error: () => {} },
      })
    );
    await store.refresh();
  }

  function seed(recipe) {
    recipeManager = new RecipeManager();
    recipeManager.recipes.set(recipe.id, Recipe.fromJSON(recipe));
    recipeManager.initialized = true;
  }

  beforeEach(async () => {
    let seq = 0;
    Object.assign(globalThis, {
      foundry: { utils: { randomID: () => `rid-${(seq += 1)}` } },
      game: { user: { isGM: true }, settings: { get: () => [], set: async () => {} } },
      ui: { notifications: { info: () => {}, warn: () => {}, error: () => {} } },
    });
    seed(RECIPE);
    await loadStore();
  });

  const persisted = (id) => recipeManager.getRecipe(id).toJSON();
  const draftOf = (id) =>
    JSON.parse(JSON.stringify(get(store.viewState).recipes.find((row) => row.id === id)));

  it('the draft carries every disclosure, and save → reload → edit → save keeps them', async () => {
    const draft = draftOf(RECIPE.id);
    assert.deepEqual(draft.toolDisclosures, { 'tool-still': SHOWN });
    assert.deepEqual(draft.ingredientSets[0].ingredientGroups[0].options[0].disclosure, SHOWN);
    assert.deepEqual(draft.resultGroups[0].results[0].disclosure, HIDDEN);

    const saved = persisted(RECIPE.id);
    seed(saved);
    await loadStore();
    const renamed = { ...draftOf(RECIPE.id), name: 'Revised' };
    assert.equal(await store.updateRecipe(RECIPE.id, renamed, { allowIncomplete: true }), true);
    assert.deepEqual(persisted(RECIPE.id), { ...saved, name: 'Revised' });
  });

  it('a row re-pointed to another component saves without its disclosure', async () => {
    const draft = draftOf(RECIPE.id);
    const [result] = draft.resultGroups[0].results;
    draft.resultGroups[0].results = [fromValue(result, { ...toValue(result), id: 'cmp-herb' })];
    assert.equal(await store.updateRecipe(RECIPE.id, draft, { allowIncomplete: true }), true);
    const saved = persisted(RECIPE.id).resultGroups[0].results[0];
    assert.equal(saved.componentId, 'cmp-herb');
    assert.equal(Object.hasOwn(saved, 'disclosure'), false);
  });

  it('a Tool the recipe stops naming takes its disclosure with it', async () => {
    const draft = { ...draftOf(RECIPE.id), toolIds: [] };
    assert.equal(await store.updateRecipe(RECIPE.id, draft, { allowIncomplete: true }), true);
    assert.equal(Object.hasOwn(persisted(RECIPE.id), 'toolDisclosures'), false);
  });

  it('a duplicate keeps every disclosure', async () => {
    assert.equal(await store.duplicateRecipe(RECIPE.id), true);
    const copy = recipeManager
      .getRecipes()
      .find((recipe) => recipe.id !== RECIPE.id)
      .toJSON();
    const original = persisted(RECIPE.id);
    assert.deepEqual(copy.toolDisclosures, original.toolDisclosures);
    assert.deepEqual(copy.ingredientSets, original.ingredientSets);
    assert.deepEqual(copy.resultGroups, original.resultGroups);
  });
});
