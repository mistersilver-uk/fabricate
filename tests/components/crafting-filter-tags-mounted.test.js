/**
 * The library's active-filter tags, its no-match state and the time on its rows, on the mounted
 * Crafting view with the real crafting store.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-filter-tags-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/componentPicks.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const SUMMARIES = [
  recipe({ id: 'antitoxin', name: 'Antitoxin', browseStatus: 'available', durationMinutes: 20 }),
  recipe({
    id: 'barkskin',
    name: 'Barkskin',
    browseStatus: 'missingMaterials',
    durationMinutes: 45,
  }),
  recipe({ id: 'cordial', name: 'Cordial', browseStatus: 'available', durationMinutes: 0 }),
  recipe({ id: 'dagger', name: 'Dagger', browseStatus: 'missingMaterials', durationMinutes: 600 }),
];

let createCraftingStore;

async function mountWithStore() {
  const services = {
    getSelectedCraftingActorId: () => 'actor-1',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries: SUMMARIES,
      total: SUMMARIES.length,
      counts: { available: 2, total: SUMMARIES.length },
    }),
    hydrateCraftingRecipe: () => null,
  };
  services.crafting = createCraftingStore({ services });
  services.crafting.setScreen('library');
  const target = await harness.mount({ services });
  return { target, store: services.crafting };
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};
const rows = (target) =>
  [...target.querySelectorAll(':scope [data-recipe-id]')].map((row) => row.dataset.recipeId);
const tags = (target) => [...target.querySelectorAll(':scope [data-crafting-filter-tag]')];
const removeOf = (chip) => chip.querySelector('[data-chip-remove]');
const drops = (target) => [...target.querySelectorAll(':scope [data-empty-suggestion]')];

describe('The library tags, no-match state and row times', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('draws one removable tag per active value and removes only that value', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    assert.equal(tags(target).length, 0, 'no tags while nothing is ticked');

    store.setShow(['craftable', 'favourites']);
    store.setTimeBands(['0', '30']);
    await settle();
    assert.deepEqual(
      tags(target).map((chip) => chip.dataset.craftingFilterTag),
      ['show', 'show', 'time'],
      'neighbouring time bands are one tag'
    );

    removeOf(tags(target)[0]).click();
    await settle();
    assert.deepEqual(store.show, ['favourites']);
    assert.deepEqual(store.timeBands, ['0', '30']);
    assert.equal(tags(target).length, 2);
    assert.ok(
      target.querySelector(':scope [data-crafting-tags-clear]'),
      'Clear all is offered while a Show tick remains'
    );
  });

  it('keeps focus on a remove control, then on the count once the last tag goes', async () => {
    const { target, store } = await mountWithStore();
    store.setTimeBands(['240']);
    await settle();
    removeOf(tags(target)[0]).click();
    await settle();
    assert.equal(tags(target).length, 0);
    assert.equal(
      document.activeElement?.hasAttribute('data-crafting-browser-count'),
      true,
      'focus stays on the page, at the count that announces the result'
    );
  });

  it('clears everything from the tags and leaves focus on the search', async () => {
    const { target, store } = await mountWithStore();
    store.setSearch('a');
    store.setShow(['craftable']);
    store.setTimeBands(['60']);
    await settle();
    target.querySelector(':scope [data-crafting-tags-clear]').click();
    await settle();
    assert.equal(store.filtersActive, false);
    assert.equal(tags(target).length, 0);
    assert.ok(
      document.activeElement === target.querySelector(':scope .crafting-browser-search input'),
      'the search field itself holds focus'
    );
  });

  it('says nothing matches, and each suggestion restores the recipes it counts', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mountWithStore();
    store.setSearch('zzz');
    store.setShow(['craftable']);
    await settle();
    assert.deepEqual(rows(target), []);
    assert.equal(
      target.querySelector(':scope [data-crafting-filter-none] h3')?.textContent.trim(),
      localized('FABRICATE.App.Crafting.Filters.None.Title')
    );
    const buttons = drops(target);
    assert.equal(buttons.length, 1, 'only a narrowing that brings recipes back is offered');
    assert.equal(buttons[0].dataset.emptySuggestion, 'search:');

    buttons[0].click();
    await settle();
    assert.equal(store.search, '');
    assert.deepEqual(store.show, ['craftable'], 'the other filter stays');
    assert.deepEqual(rows(target), ['antitoxin', 'cordial']);
  });

  it('offers Clear everything alone when no single removal brings a recipe back', async () => {
    const { target, store } = await mountWithStore();
    store.setShow(['favourites']);
    store.setTimeBands(['longer']);
    await settle();
    assert.equal(drops(target).length, 0);
    const clear = target.querySelector(':scope [data-crafting-clear-everything]');
    assert.ok(Boolean(clear));
    clear.click();
    await settle();
    assert.equal(store.filtersActive, false);
    assert.equal(rows(target).length, 4);
  });

  it("states each row's time only while a time filter is on", async () => {
    const { target, store } = await mountWithStore();
    await settle();
    assert.equal(target.querySelectorAll(':scope [data-recipe-time]').length, 0);
    store.setTimeBands(['30', '60', '240', '1440']);
    await settle();
    const timed = [...target.querySelectorAll(':scope [data-recipe-id]')].filter((row) =>
      row.querySelector('[data-recipe-time]')
    );
    assert.equal(timed.length, rows(target).length, 'every listed row carries its time');
  });

  it("names the narrow layout's drawer button for the filters, with how many are on", async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mountWithStore();
    await settle();
    const button = () => target.querySelector(':scope [data-crafting-browse]');
    assert.equal(button().textContent.trim(), localized('FABRICATE.App.Crafting.Filters.Open'));
    store.setShow(['craftable']);
    store.setTimeBands(['60']);
    await settle();
    assert.equal(
      button().textContent.trim(),
      localized('FABRICATE.App.Crafting.Filters.OpenCount', { count: 2 })
    );
  });

  it('draws the tags above the result count', async () => {
    const { target, store } = await mountWithStore();
    store.setShow(['craftable']);
    await settle();
    const list = target.querySelector(':scope [data-crafting-filter-tags]');
    const count = target.querySelector(':scope [data-crafting-browser-count]');
    assert.ok(Boolean(list.compareDocumentPosition(count) & 4), 'the count follows the tags');
  });

  it('tags the system, counts it toward Clear all, and agrees with the drawer button', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mountWithStore();
    store.setSystemFilter('system-1');
    await settle();
    assert.deepEqual(
      tags(target).map((chip) => chip.dataset.craftingFilterTag),
      ['system']
    );
    assert.equal(store.filterCount, tags(target).length);
    store.setTimeBands(['0', '120']);
    await settle();
    assert.equal(tags(target).length, 3, 'two separate time runs are two tags');
    assert.equal(store.filterCount, 3, 'and the drawer button counts them the same');
    assert.ok(target.querySelector(':scope [data-crafting-tags-clear]'));
  });

  it('removes a middle tag and keeps the ones either side', async () => {
    const { target, store } = await mountWithStore();
    store.setShow(['craftable']);
    store.setSystemFilter('system-1');
    store.setTimeBands(['0']);
    await settle();
    assert.equal(tags(target).length, 3);
    removeOf(tags(target)[1]).click();
    await settle();
    assert.equal(store.systemFilter, null);
    assert.deepEqual(store.show, ['craftable']);
    assert.deepEqual(store.timeBands, ['0']);
    assert.ok(
      document.activeElement?.closest('[data-crafting-filter-tag]'),
      'focus stays on a remaining tag'
    );
  });

  it('draws no tag for a system or category the listing no longer offers', async () => {
    const { target, store } = await mountWithStore();
    store.setSystemFilter('gone-system');
    store.setCategories(['gone-system/gone-category']);
    await settle();
    assert.equal(tags(target).length, 0);
    assert.equal(store.filterCount, 0);
    assert.equal(store.filtersActive, false);
  });

  it('keeps focus on the count after a suggestion row is pressed', async () => {
    const { target, store } = await mountWithStore();
    store.setSearch('zzz');
    store.setShow(['craftable']);
    await settle();
    drops(target)[0].click();
    await settle();
    assert.ok(
      document.activeElement === target.querySelector(':scope [data-crafting-browser-count]'),
      'focus stays on the count'
    );
  });

  it('takes every time band off with one suggestion', async () => {
    const { target, store } = await mountWithStore();
    store.setSearch('cordial');
    store.setTimeBands(['120', '1440']);
    await settle();
    const found = drops(target).map((button) => button.dataset.emptySuggestion);
    assert.equal(found.filter((id) => id.startsWith('time')).length, 1);
    target.querySelector(':scope [data-empty-suggestion^="time"]').click();
    await settle();
    assert.deepEqual(store.timeBands, []);
    assert.deepEqual(rows(target), ['cordial']);
  });
});
