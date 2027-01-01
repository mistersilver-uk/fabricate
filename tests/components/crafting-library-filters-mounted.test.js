/**
 * "Filter recipes" on the mounted Crafting view with the real crafting store: Show and Time to make
 * take several ticks, each option shows its count, the list and its announced count follow, and
 * Clear all clears everything and keeps focus in the column.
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
  tmpPrefix: 'fabricate-crafting-library-filters-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  // The pickers portal their panels to the nearest application root.
  rootClass: 'fabricate-app',
});

const ALMOST = { kind: 'component', almost: true };
const SUMMARIES = [
  recipe({ id: 'antitoxin', name: 'Antitoxin', browseStatus: 'available', durationMinutes: 20 }),
  recipe({
    id: 'barkskin',
    name: 'Barkskin',
    browseStatus: 'missingMaterials',
    requirementGap: ALMOST,
    durationMinutes: 45,
  }),
  recipe({ id: 'cordial', name: 'Cordial', browseStatus: 'available', durationMinutes: 0 }),
  recipe({ id: 'dagger', name: 'Dagger', browseStatus: 'missingMaterials', durationMinutes: 600 }),
];

let createCraftingStore;

function mountWithStore(favourites = []) {
  const services = {
    getSelectedCraftingActorId: () => 'actor-1',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [...favourites],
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
  return harness.mount({ services }).then((target) => ({ target, store: services.crafting }));
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};
const rows = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-browser-list] [data-recipe-id]')].map(
    (row) => row.dataset.recipeId
  );
const trigger = (target, hook) =>
  target.querySelector(`:scope [data-crafting-filter-trigger="${hook}"]`);

async function tickOption(target, hook, id) {
  const opener = trigger(target, hook);
  if (opener.getAttribute('aria-expanded') !== 'true') opener.click();
  await settle();
  const option = target.querySelector(`:scope [data-crafting-filter-option="${id}"]`);
  assert.ok(Boolean(option), `${hook} offers ${id}`);
  option.click();
  await settle();
}

const countOf = (target, id) =>
  Number(target.querySelector(`:scope [data-crafting-filter-count="${id}"]`)?.textContent);

describe('Filter recipes on the mounted crafting view', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('shows craftable and almost craftable recipes with the counts each tick would list', async () => {
    const { target, store } = await mountWithStore(['barkskin']);
    await settle();
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin', 'cordial', 'dagger']);

    await tickOption(target, 'show', 'craftable');
    assert.deepEqual(rows(target), ['antitoxin', 'cordial']);
    assert.deepEqual(store.show, ['craftable']);
    assert.deepEqual(
      [countOf(target, 'craftable'), countOf(target, 'almost'), countOf(target, 'favourites')],
      [2, 1, 0],
      'Almost replaces Craftable, and Favourites joins it'
    );
    const option = target.querySelector(':scope [data-crafting-filter-option="craftable"]');
    assert.equal(option.getAttribute('aria-selected'), 'true');

    await tickOption(target, 'show', 'almost');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin', 'cordial'], 'either readiness');
    await tickOption(target, 'show', 'favourites');
    assert.deepEqual(rows(target), ['barkskin'], 'Favourites narrows them');
  });

  it('bands by time to make, and announces the new count', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWithStore();
    await settle();
    await tickOption(target, 'time', '30');
    await tickOption(target, 'time', '60');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin']);
    const count = target.querySelector(':scope [data-crafting-browser-count]');
    assert.equal(count.getAttribute('aria-live'), 'polite');
    assert.equal(
      count.textContent.trim(),
      localized('FABRICATE.App.Crafting.Browser.CountOf', { count: 2, total: 4 })
    );
    assert.equal(countOf(target, 'any'), 4, 'Any time counts the list with no band');

    await tickOption(target, 'time', 'any');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin', 'cordial', 'dagger']);
  });

  it('offers Clear all only while something narrows the list, and keeps focus in the column', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    const clear = () => target.querySelector(':scope [data-crafting-filters-clear]');
    assert.ok(!clear(), 'nothing to clear');

    store.setSearch('a');
    await tickOption(target, 'show', 'craftable');
    trigger(target, 'show').click();
    await settle();
    clear().click();
    await settle();
    assert.ok(!clear(), 'gone once everything is cleared');
    assert.equal(store.search, '');
    assert.equal(store.filtersActive, false);
    assert.equal(
      document.activeElement?.dataset?.craftingFilterTrigger,
      'show',
      'focus lands on the Show trigger rather than the page'
    );
    assert.equal(rows(target).length, 4);
  });

  it('names each several-ticks trigger by its caption and what it shows', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWithStore();
    await settle();
    const label = trigger(target, 'time').getAttribute('aria-label');
    assert.equal(
      label,
      localized('FABRICATE.App.Crafting.Filters.Name', {
        label: localized('FABRICATE.App.Crafting.Filters.Time.Label'),
        summary: localized('FABRICATE.App.Crafting.Filters.Time.Any'),
      })
    );
  });
});
