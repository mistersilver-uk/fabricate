/**
 * The crafting store's category tree over a listing whose summaries carry their tree placement:
 * ticks across systems, a tick the listing no longer draws, the system filter, and folds.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

const summary = (id, category, categoryParent = '', categoryRank = 0, systemId = 'sys-a') => ({
  id,
  name: id,
  systemId,
  systemName: systemId,
  category,
  categoryLabel: category === 'general' ? 'General' : category,
  categoryParent,
  categoryRank,
});

const FULL = [
  summary('blade', 'Blades', 'Smithing', 1),
  summary('salve', 'Salves', '', 3),
  summary('oddment', 'general', '', 4),
  summary('tonic', 'Salves', '', 1, 'sys-b'),
];
const SMITHING = 'sys-a/smithing';
const SALVES_A = 'sys-a/salves';
const SALVES_B = 'sys-b/salves';

describe('craftingStore category tree', () => {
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
  const loaded = async () => {
    const store = createCraftingStore({ services });
    await store.load();
    flushSync();
    return store;
  };

  it('ticks several categories across systems, and starts the list over', async () => {
    summaries = FULL;
    const store = await loaded();
    store.setRenderedRows(120);
    const epoch = store.listEpoch;
    store.setCategories([SMITHING, SALVES_B]);
    flushSync();
    assert.equal(store.renderedRows, 0, 'ticking starts the list over');
    assert.ok(store.listEpoch > epoch, 'ticking raises the list epoch');
    assert.deepEqual(visible(store), ['blade', 'tonic']);
    assert.ok(!visible(store).includes('salve'), 'a same-named category elsewhere stays apart');
    store.setRenderedRows(120);
    const ticked = store.listEpoch;
    store.setCategories([SMITHING]);
    flushSync();
    assert.ok(store.listEpoch > ticked, 'unticking raises the list epoch');
    assert.equal(store.renderedRows, 0, 'unticking starts the list over');
  });

  it('reads a tick no longer drawn as none, and keeps it for when it returns', async () => {
    summaries = FULL;
    const store = await loaded();
    store.setCategories([SALVES_A]);
    summaries = FULL.filter(({ id }) => id !== 'salve');
    await store.load();
    flushSync();
    assert.deepEqual(store.categoryTicks, []);
    assert.equal(visible(store).length, 3);
    summaries = FULL;
    await store.load();
    flushSync();
    assert.deepEqual(visible(store), ['salve']);
  });

  it('keeps only the chosen system’s ticks, and clears them with the filters', async () => {
    summaries = FULL;
    const store = await loaded();
    store.setCategories([SALVES_A, SALVES_B]);
    store.setSystemFilter('sys-b');
    flushSync();
    assert.deepEqual(store.categoryTicks, [SALVES_B]);
    store.clearFilters();
    flushSync();
    assert.deepEqual(store.categoryTicks, []);
  });

  it('builds the tree once per listing, whatever the search, the ticks or the folds', async () => {
    summaries = FULL;
    const store = await loaded();
    const shape = store.categoryShape;
    store.setSearch('bl');
    store.setCategories([SMITHING]);
    store.setCategoryFolded(SMITHING, false);
    flushSync();
    assert.ok(store.categoryShape === shape, 'the same shape object');
    assert.equal(store.categoryCounts.get(SMITHING).total, 1, 'the counts follow the search');
    assert.equal(store.categoryCounts.get(SALVES_A), undefined);
    assert.equal(store.categoryFolds[SMITHING], false, 'the fold is kept');
    store.clearFilters();
    flushSync();
    assert.equal(store.categoryFolds[SMITHING], false, 'clearing the filters keeps the folds');
  });
});
