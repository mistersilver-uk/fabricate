/**
 * A `show('crafting', { recipeId })` request reaching the mounted Crafting view: it selects a
 * recipe the player's listing carries, draws its row, spends the request once,
 * and leaves a hidden or missing recipe unselected.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import {
  openStartingRecipe,
  resolveStartingRecipe,
} from '../../src/ui/svelte/apps/crafting/startingRecipe.js';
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
  const calls = { select: [] };
  const store = fakeCraftingStore({
    recipes,
    select: (id) => {
      calls.select.push(id);
    },
    ...overrides,
  });
  return { store, calls };
}

const services = (store) => ({ crafting: store, craftingSources: null, actorBar: null });
let requests = 0;
const request = (recipeId) => ({ tab: 'crafting', recipeId, requestId: ++requests });

describe('resolveStartingRecipe', () => {
  it('places a listed recipe in the list, and gives no place when the filters hide its row', () => {
    const args = { summaries: recipes, visibleRecipes: recipes };
    assert.deepEqual(resolveStartingRecipe({ ...args, recipeId: 'recipe-3' }), {
      recipeId: 'recipe-3',
      index: 3,
    });
    const filtered = { ...args, visibleRecipes: recipes.slice(0, 2), recipeId: 'recipe-3' };
    assert.deepEqual(resolveStartingRecipe(filtered), { recipeId: 'recipe-3', index: null });
  });

  it('places the first recipe at index 0, which is a place and not no place', () => {
    const start = resolveStartingRecipe({
      recipeId: 'recipe-0',
      summaries: recipes,
      visibleRecipes: recipes,
    });
    assert.deepEqual(start, { recipeId: 'recipe-0', index: 0 });
  });

  it('answers null for a recipe the listing does not carry, and for no id', () => {
    const args = { summaries: recipes, visibleRecipes: recipes };
    assert.equal(resolveStartingRecipe({ ...args, recipeId: 'recipe-hidden' }), null);
    assert.equal(resolveStartingRecipe({ ...args, recipeId: null }), null);
    assert.equal(resolveStartingRecipe({ ...args, summaries: null, recipeId: 'recipe-1' }), null);
  });
});

/** A store whose visible rows follow its five filters, as the crafting store's do. */
function filteringStore() {
  const store = {
    search: 'zzz',
    favouritesOnly: true,
    craftableOnly: true,
    systemFilter: 'other',
    categoryFilter: 'other',
    selectedRecipeId: null,
    get visibleRecipes() {
      const unfiltered =
        !this.search &&
        !this.favouritesOnly &&
        !this.craftableOnly &&
        !this.systemFilter &&
        !this.categoryFilter;
      return unfiltered ? recipes : [];
    },
    setSearch: (value) => (store.search = value),
    setFavouritesOnly: (value) => (store.favouritesOnly = value),
    setCraftableOnly: (value) => (store.craftableOnly = value),
    setSystemFilter: (value) => (store.systemFilter = value),
    setCategoryFilter: (value) => (store.categoryFilter = value),
    select: (id) => (store.selectedRecipeId = id),
  };
  return store;
}

describe('openStartingRecipe', () => {
  it('clears the filters that hide a listed recipe, then selects it and reports its place', () => {
    const store = filteringStore();
    assert.deepEqual(openStartingRecipe(store, { recipeId: 'recipe-3', summaries: recipes }), {
      recipeId: 'recipe-3',
      index: 3,
    });
    assert.deepEqual(
      [store.search, store.favouritesOnly, store.craftableOnly, store.systemFilter],
      ['', false, false, null]
    );
    assert.equal(store.categoryFilter, null);
    assert.equal(store.selectedRecipeId, 'recipe-3');
  });

  it('finds a recipe deep in a long list once the filters that hid it are cleared', () => {
    const many = Array.from({ length: 400 }, (_, index) => recipe({ id: `r${index}` }));
    const store = filteringStore();
    Object.defineProperty(store, 'visibleRecipes', {
      get: () => (store.search || store.favouritesOnly ? [] : many),
    });
    const start = openStartingRecipe(store, { recipeId: 'r350', summaries: many });
    assert.equal(start.index, 350);
    assert.equal(store.selectedRecipeId, 'r350');
  });

  it('leaves the filters alone for a recipe the listing does not carry', () => {
    const store = filteringStore();
    assert.equal(
      openStartingRecipe(store, { recipeId: 'recipe-hidden', summaries: recipes }),
      null
    );
    assert.equal(store.search, 'zzz');
    assert.equal(store.selectedRecipeId, null);
  });
});

describe('CraftingView starting recipe', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('selects a listed recipe and draws its row', async () => {
    const { store, calls } = spiedStore();
    await harness.mount({ services: services(store), startingSelection: request('recipe-3') });
    assert.deepEqual(calls.select, ['recipe-3']);
  });

  it('draws a starting recipe far beyond the first batch, and reveals it', async () => {
    const many = Array.from({ length: 400 }, (_, index) =>
      recipe({ id: `recipe-${index}`, name: `Recipe ${index}` })
    );
    const revealed = [];
    const original = globalThis.Element.prototype.scrollIntoView;
    globalThis.Element.prototype.scrollIntoView = function record() {
      revealed.push(this.getAttribute('data-recipe-id'));
    };
    try {
      const { store, calls } = spiedStore({ recipes: many });
      await harness.mount({ services: services(store), startingSelection: request('recipe-200') });
      await new Promise((settle) => setTimeout(settle, 0));
      assert.deepEqual(calls.select, ['recipe-200']);
      assert.ok(harness.target.querySelectorAll('[data-recipe-id]').length < 400, 'not all drawn');
      assert.deepEqual(revealed, ['recipe-200'], 'its row was drawn and scrolled to');
    } finally {
      globalThis.Element.prototype.scrollIntoView = original;
    }
  });

  it('scrolls the starting recipe’s row into view at its nearest edge', async () => {
    const original = globalThis.Element.prototype.scrollIntoView;
    const scrolled = [];
    globalThis.Element.prototype.scrollIntoView = function record(options) {
      scrolled.push([this.getAttribute('data-recipe-id'), options?.block]);
    };
    try {
      const { store } = spiedStore();
      await harness.mount({ services: services(store), startingSelection: request('recipe-3') });
      await new Promise((settle) => setTimeout(settle, 0));
      assert.deepEqual(scrolled, [['recipe-3', 'nearest']]);
    } finally {
      globalThis.Element.prototype.scrollIntoView = original;
    }
  });

  it('marks the selected row for assistive technology, not by a data attribute alone', async () => {
    const { store } = spiedStore({ selectedIndex: 0 });
    await harness.mount({ services: services(store) });
    const button = (id) =>
      harness.target.querySelector(`[data-recipe-id="${id}"] button[aria-pressed]`);
    assert.equal(button(store.selectedRecipeId).getAttribute('aria-pressed'), 'true');
    assert.equal(button('recipe-3').getAttribute('aria-pressed'), 'false');
  });

  it('selects nothing for a recipe the listing hides or no longer has', async () => {
    for (const id of ['recipe-hidden', 'recipe-deleted']) {
      const { store, calls } = spiedStore();
      await harness.mount({ services: services(store), startingSelection: request(id) });
      assert.deepEqual(calls, { select: [] }, id);
      harness.remount();
    }
  });

  it('keeps an already selected recipe, and its choices, by not selecting it again', async () => {
    const { store, calls } = spiedStore({ selectedRecipeId: 'recipe-1' });
    await harness.mount({ services: services(store), startingSelection: request('recipe-1') });
    assert.deepEqual(calls.select, []);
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
