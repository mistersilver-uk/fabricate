/**
 * "Filter recipes" on the mounted Crafting view with the real crafting store: Show and Time to make
 * take several ticks, each option shows its count, the list and its announced count follow, and
 * Clear all clears everything and keeps focus in the column.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { timeRunLabels } from '../../src/ui/svelte/apps/crafting/timeBandLabels.js';
import { formatList, localize } from '../../src/ui/svelte/util/foundryBridge.js';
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
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/componentPicks.svelte.js',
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

const FILED = [
  recipe({
    id: 'dagger',
    name: 'Dagger',
    systemId: 'sys-a',
    systemName: 'Smithing',
    category: 'blades',
    categoryLabel: 'Blades',
  }),
  recipe({
    id: 'tonic',
    name: 'Tonic',
    systemId: 'sys-b',
    systemName: 'Apothecary',
    category: 'potions',
    categoryLabel: 'Potions',
  }),
];
const visible = (store) => store.visibleRecipes.map((entry) => entry.id);

let createCraftingStore;

function mountWithStore(favourites = [], list = () => SUMMARIES) {
  const services = {
    getSelectedCraftingActorId: () => 'actor-1',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [...favourites],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries: list(),
      total: list().length,
      counts: { available: 2, total: list().length },
    }),
    hydrateCraftingRecipe: () => null,
  };
  services.crafting = createCraftingStore({ services });
  services.crafting.setScreen('library');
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

  it('sums up the ticks on each trigger, neighbouring times as one span', async () => {
    const { target } = await mountWithStore();
    await settle();
    const summary = (hook) => trigger(target, hook).textContent.trim();
    const label = (id) =>
      target
        .querySelector(`:scope [data-crafting-filter-option="${id}"] .crafting-filter-name`)
        .textContent.trim();

    await tickOption(target, 'show', 'craftable');
    const craftable = label('craftable');
    assert.equal(summary('show'), craftable);
    await tickOption(target, 'show', 'favourites');
    assert.equal(
      summary('show'),
      formatList([craftable, label('favourites')], { style: 'short', type: 'unit' })
    );

    await tickOption(target, 'time', '0');
    await tickOption(target, 'time', '30');
    const span = timeRunLabels(['0', '30'], localize);
    assert.equal(span.length, 1);
    assert.equal(summary('time'), span[0]);
    await tickOption(target, 'time', '480');
    const runs = timeRunLabels(['0', '30', '480'], localize);
    assert.equal(runs.length, 2);
    assert.equal(summary('time'), formatList(runs, { style: 'short', type: 'unit' }));
  });

  it('ticks Any time only while no time is chosen', async () => {
    const { target } = await mountWithStore();
    await settle();
    const ticked = (id) =>
      target
        .querySelector(`:scope [data-crafting-filter-option="${id}"]`)
        .getAttribute('aria-selected');
    trigger(target, 'time').click();
    await settle();
    assert.equal(ticked('any'), 'true');
    await tickOption(target, 'time', '30');
    assert.deepEqual([ticked('any'), ticked('30')], ['false', 'true']);
    await tickOption(target, 'time', 'any');
    assert.deepEqual([ticked('any'), ticked('30')], ['true', 'false']);
  });

  it('unticks every Show option from the menu, which then closes', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    const clear = () => target.querySelector(':scope [data-crafting-filter-clear="show"]');
    trigger(target, 'show').click();
    await settle();
    assert.equal(clear().disabled, true, 'nothing is ticked yet');
    await tickOption(target, 'show', 'craftable');
    assert.equal(clear().disabled, false);
    clear().click();
    await settle();
    assert.deepEqual(store.show, []);
    assert.equal(rows(target).length, 4);
    assert.ok(!clear(), 'the menu closed');
    assert.equal(trigger(target, 'show').getAttribute('aria-expanded'), 'false');
  });

  it('ticks with the keyboard and keeps the menu open', async () => {
    const { target, store } = await mountWithStore();
    await settle();
    const opener = trigger(target, 'show');
    opener.focus();
    const press = async (key) => {
      document.activeElement.dispatchEvent(
        new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
      await settle();
    };
    await press('ArrowDown');
    assert.equal(opener.getAttribute('aria-expanded'), 'true');
    await press('ArrowDown');
    await press('Enter');
    assert.equal(store.show.length, 1, 'the row under the cursor is ticked');
    assert.equal(opener.getAttribute('aria-expanded'), 'true', 'the menu stays open');
    await press('Enter');
    assert.deepEqual(store.show, [], 'the same row unticks');
    assert.equal(opener.getAttribute('aria-expanded'), 'true');
  });

  it('counts the favourites a tick would list', async () => {
    const { target, store } = await mountWithStore(['antitoxin', 'barkskin']);
    await settle();
    trigger(target, 'show').click();
    await settle();
    assert.equal(countOf(target, 'favourites'), 2);
    await tickOption(target, 'show', 'craftable');
    assert.equal(countOf(target, 'favourites'), 1, 'only the craftable favourite');
    assert.equal(store.visibleRecipes.length, 2);
  });

  it('clears the system and category too, and starts the list over for each', async () => {
    const { store } = await mountWithStore([], () => FILED);
    await settle();
    const epoch = store.listEpoch;
    store.setCategories(['sys-a/blades']);
    flushSync();
    assert.equal(store.listEpoch, epoch + 1);
    store.setSystemFilter('sys-a');
    flushSync();
    assert.deepEqual([store.systemFilter, store.categoryTicks], ['sys-a', ['sys-a/blades']]);
    assert.deepEqual(visible(store), ['dagger']);

    store.clearFilters();
    flushSync();
    assert.deepEqual([store.systemFilter, store.categoryTicks], [null, []]);
    assert.equal(store.filtersActive, false);
    assert.equal(visible(store).length, FILED.length);
  });

  for (const [name, choose] of [
    ['system', (store) => store.setSystemFilter('sys-a')],
    ['category', (store) => store.setCategories(['sys-a/blades'])],
  ]) {
    it(`reads a chosen ${name} the listing no longer offers as none`, async () => {
      let listed = FILED;
      const { store } = await mountWithStore([], () => listed);
      await settle();
      choose(store);
      flushSync();
      assert.deepEqual(visible(store), ['dagger']);

      listed = FILED.filter((entry) => entry.id !== 'dagger');
      await store.load();
      flushSync();
      assert.deepEqual(visible(store), ['tonic']);
      assert.equal(store.filtersActive, false);

      listed = FILED;
      await store.load();
      flushSync();
      assert.deepEqual(visible(store), ['dagger'], 'and applies again once it is offered');
    });
  }
});
