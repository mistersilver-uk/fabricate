/**
 * The library's sort, grouping and folds in the crafting store, and the same three on a scope
 * page: each survives a cleared filter, a new grouping unfolds, and a new sort or grouping starts
 * the list over while a fold does not.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

describe('craftingStore arrangement', () => {
  let compiler;
  let createCraftingStore;
  let createRecipeScope;
  const services = {
    listCraftingForActor: async () => ({ summaries: [{ id: 'a', name: 'a', systemId: 's' }] }),
    hydrateCraftingRecipe: () => null,
    getCraftingSourceActors: () => [],
    getSelectedCraftingActorId: () => 'actor-1',
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    localize: (key) => key,
  };

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-crafting-arrangement-');
    ({ createCraftingStore } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
    ({ createRecipeScope } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/recipeScope.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  it('starts A to Z and Automatic, with nothing folded', () => {
    const { arrangement } = createCraftingStore({ services });
    assert.deepEqual(
      [arrangement.sort, arrangement.group, arrangement.folds],
      ['name', 'auto', []]
    );
  });

  it('starts the list over on a new sort or grouping, and not on a fold', async () => {
    const store = createCraftingStore({ services });
    await store.load();
    flushSync();
    const epoch = store.listEpoch;
    store.arrangement.setSort('shortest');
    assert.equal(store.listEpoch, epoch + 1);
    store.arrangement.setGroup('readiness');
    assert.equal(store.listEpoch, epoch + 2);
    store.arrangement.setFolded('readiness:craftable', true);
    assert.equal(store.listEpoch, epoch + 2);
    assert.deepEqual(store.arrangement.folds, ['readiness:craftable']);
  });

  it('unfolds every group on a new grouping, and reads an unknown one as Automatic', () => {
    const { arrangement } = createCraftingStore({ services });
    arrangement.setGroup('category');
    arrangement.setFolded('category:s/potions', true);
    arrangement.setGroup('nonsense');
    assert.equal(arrangement.group, 'auto');
    assert.deepEqual(arrangement.folds, []);
  });

  it('keeps the sort, grouping and folds when the filters are cleared', () => {
    const store = createCraftingStore({ services });
    store.arrangement.setSort('favourites');
    store.arrangement.setGroup('system');
    store.arrangement.setFolded('system:s', true);
    store.clearFilters();
    const { sort, group, folds } = store.arrangement;
    assert.deepEqual([sort, group, folds], ['favourites', 'system', ['system:s']]);
  });

  it('keeps a scope page’s grouping through Clear, and starts it over on open', () => {
    const scope = createRecipeScope();
    scope.setGroup('readiness');
    const epoch = scope.epoch;
    const view = scope.view;
    scope.setFolded('readiness:almost', true);
    assert.equal(scope.epoch, epoch, 'a fold keeps the list where it is');
    assert.ok(scope.view === view, 'a fold leaves the view, so nothing narrows or sorts again');
    scope.clear();
    assert.equal(scope.view.group, 'readiness');
    assert.deepEqual(scope.folds, ['readiness:almost']);
    scope.setFolded('readiness:almost', false);
    assert.deepEqual(scope.folds, []);
    scope.setFolded('readiness:almost', true);
    scope.open('manual');
    assert.equal(scope.view.group, 'auto');
    assert.deepEqual(scope.folds, [], 'a scope opens with nothing folded');
  });
});
