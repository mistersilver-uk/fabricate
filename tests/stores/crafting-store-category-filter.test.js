/**
 * The crafting store's category filter over a listing whose summaries carry their tree placement:
 * a parent shows its children's recipes, and a filter the listing no longer offers reads as none.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

const summary = (id, category, categoryParent = '', categoryRank = 0) => ({
  id,
  name: id,
  systemId: 'sys-a',
  category,
  categoryLabel: category === 'general' ? 'General' : category,
  categoryParent,
  categoryRank,
});

const FULL = [
  summary('blade', 'Blades', 'Smithing', 1),
  summary('salve', 'Salves', '', 3),
  summary('oddment', 'general', '', 4),
];

describe('craftingStore category filter', () => {
  let compiler;
  let createCraftingStore;
  let summaries = FULL;
  const services = {
    listCraftingForActor: async () => ({ summaries }),
    hydrateCraftingRecipe: () => null,
    getCraftingSourceActors: () => [],
    getSelectedCraftingActorId: () => 'actor-1',
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    localize: (key) => key,
  };

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-crafting-category-filter-');
    ({ createCraftingStore } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  const visible = (store) => store.visibleRecipes.map(({ id }) => id);

  it('offers the tree, General last, and a parent shows its child’s recipe', async () => {
    summaries = FULL;
    const store = createCraftingStore({ services });
    await store.load();
    flushSync();
    assert.deepEqual(
      store.availableCategories.map(({ id, level }) => [id, level]),
      [
        ['smithing', 0],
        ['blades', 1],
        ['salves', 0],
        ['general', 0],
      ]
    );
    store.setRenderedRows(120);
    const epoch = store.listEpoch;
    store.setCategoryFilter('Smithing');
    flushSync();
    assert.equal(store.renderedRows, 0, 'choosing a category starts the list over');
    assert.notEqual(store.listEpoch, epoch);
    assert.deepEqual(visible(store), ['blade']);
    assert.equal(store.categoryFilter, 'smithing');
  });

  it('reads a filter no longer offered as none, and keeps it for when it returns', async () => {
    summaries = FULL;
    const store = createCraftingStore({ services });
    await store.load();
    store.setCategoryFilter('salves');
    summaries = FULL.filter(({ id }) => id !== 'salve');
    await store.load();
    flushSync();
    assert.equal(store.categoryFilter, null);
    assert.deepEqual(visible(store), ['blade', 'oddment']);
    summaries = FULL;
    await store.load();
    flushSync();
    assert.deepEqual(visible(store), ['salve']);
  });
});
