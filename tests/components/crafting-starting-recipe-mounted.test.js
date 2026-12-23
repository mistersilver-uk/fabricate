/**
 * A `show('crafting', { recipeId })` request reaching the mounted Crafting view: it selects a
 * recipe the player's listing carries, pages the browser to its row, spends the request once,
 * and leaves a hidden or missing recipe unselected.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { resolveStartingRecipe } from '../../src/ui/svelte/apps/crafting/startingRecipe.js';
import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-starting-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const recipes = Array.from({ length: 5 }, (_, index) =>
  recipe({ id: `recipe-${index}`, name: `Recipe ${index}` })
);

function spiedStore(overrides = {}) {
  const calls = { select: [], setPage: [] };
  const store = fakeCraftingStore({
    recipes,
    pageSize: 2,
    select: (id) => {
      calls.select.push(id);
    },
    setPage: (page) => {
      calls.setPage.push(page);
    },
    ...overrides,
  });
  return { store, calls };
}

const services = (store) => ({ crafting: store, craftingSources: null, actorBar: null });
let requests = 0;
const request = (recipeId) => ({ tab: 'crafting', recipeId, requestId: ++requests });

describe('resolveStartingRecipe', () => {
  it('pages to a listed recipe, and gives no page when the filters hide its row', () => {
    const args = { summaries: recipes, visibleRecipes: recipes, pageSize: 2 };
    assert.deepEqual(resolveStartingRecipe({ ...args, recipeId: 'recipe-3' }), {
      recipeId: 'recipe-3',
      page: 1,
    });
    const filtered = { ...args, visibleRecipes: recipes.slice(0, 2), recipeId: 'recipe-3' };
    assert.deepEqual(resolveStartingRecipe(filtered), { recipeId: 'recipe-3', page: null });
  });

  it('answers null for a recipe the listing does not carry, and for no id', () => {
    const args = { summaries: recipes, visibleRecipes: recipes, pageSize: 2 };
    assert.equal(resolveStartingRecipe({ ...args, recipeId: 'recipe-hidden' }), null);
    assert.equal(resolveStartingRecipe({ ...args, recipeId: null }), null);
    assert.equal(resolveStartingRecipe({ ...args, summaries: null, recipeId: 'recipe-1' }), null);
  });
});

describe('CraftingView starting recipe', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('selects a listed recipe and pages the browser to its row', async () => {
    const { store, calls } = spiedStore();
    await harness.mount({ services: services(store), startingSelection: request('recipe-3') });
    assert.deepEqual(calls.select, ['recipe-3']);
    assert.deepEqual(calls.setPage, [1]);
  });

  it('selects nothing for a recipe the listing hides or no longer has', async () => {
    for (const id of ['recipe-hidden', 'recipe-deleted']) {
      const { store, calls } = spiedStore();
      await harness.mount({ services: services(store), startingSelection: request(id) });
      assert.deepEqual(calls, { select: [], setPage: [] }, id);
      harness.remount();
    }
  });

  it('keeps an already selected recipe, and its choices, by not selecting it again', async () => {
    const { store, calls } = spiedStore({ selectedRecipeId: 'recipe-1' });
    await harness.mount({ services: services(store), startingSelection: request('recipe-1') });
    assert.deepEqual(calls.select, []);
    assert.deepEqual(calls.setPage, [0]);
  });

  it('spends a request once, and applies a repeated request again', async () => {
    const { store, calls } = spiedStore();
    const first = request('recipe-3');
    await harness.mount({ services: services(store), startingSelection: first });
    await harness.setProps({ startingSelection: { ...first } });
    assert.deepEqual(calls.select, ['recipe-3'], 'the same request does not apply twice');
    await harness.setProps({ startingSelection: null });
    assert.deepEqual(calls.select, ['recipe-3'], 'clearing the request selects nothing');
    await harness.setProps({ startingSelection: request('recipe-3') });
    assert.deepEqual(calls.select, ['recipe-3', 'recipe-3'], 'a new request applies');
  });

  it('waits for a settled listing before deciding', async () => {
    const loading = spiedStore({ loading: true });
    const start = request('recipe-2');
    await harness.mount({ services: services(loading.store), startingSelection: start });
    assert.deepEqual(loading.calls.select, [], 'nothing is decided mid-load');
    const settled = spiedStore();
    await harness.setProps({ services: services(settled.store) });
    assert.deepEqual(settled.calls.select, ['recipe-2']);
  });
});
