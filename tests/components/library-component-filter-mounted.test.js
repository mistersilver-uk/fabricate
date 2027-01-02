/**
 * The library's "Uses component" filter on the mounted Crafting view with the real crafting store:
 * the chosen components as rows with a remove button each, the picker, Any or All, the tags, Clear
 * all, its state apart from By component's ticks, the search's suggested components, and focus.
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
  tmpPrefix: 'fabricate-library-component-filter-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/componentPicks.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
    'src/ui/svelte/stores/undoNotice.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const component = (id, name, category, categoryLabel, held) => ({
  id,
  name,
  img: null,
  held,
  category,
  categoryLabel,
  categoryParent: '',
  categoryRank: 0,
});
const COMPONENTS = [
  component('wax', 'Beeswax', 'parts', 'Creature parts', 3),
  component('feather', 'Raven Feather', 'parts', 'Creature parts', 0),
  component('spirit', 'Clear Spirit', 'liquids', 'Liquids', 2),
];
const make = (id, uses, makes = []) =>
  recipe({
    id,
    name: `Recipe ${id}`,
    systemId: 'alchemy',
    systemName: 'Alchemy',
    browseStatus: 'available',
    usesComponentIds: uses,
    makesComponentIds: makes,
  });
const SUMMARIES = [
  make('candle', ['wax', 'spirit']),
  make('arrows', ['feather']),
  make('tonic', ['spirit'], ['wax']),
  make('plain', []),
  recipe({
    id: 'secret',
    name: 'Recipe secret',
    systemId: 'alchemy',
    systemName: 'Alchemy',
    redaction: { redacted: true, hiddenFields: [] },
  }),
];

let createCraftingStore;

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 5));
  flushSync();
};
const press = async (node) => {
  node.click();
  await settle();
};

async function mountLibrary({ summaries = SUMMARIES, systems = null } = {}) {
  let actorId = 'actor-1';
  let components = COMPONENTS;
  const recipes = summaries;
  const services = {
    getSelectedCraftingActorId: () => actorId,
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries: recipes,
      systems: systems ?? [{ id: 'alchemy', name: 'Alchemy', description: '', img: null }],
      components,
      recentlyCraftedIds: [],
      total: recipes.length,
      counts: { available: 0, total: recipes.length },
    }),
    hydrateCraftingRecipe: () => null,
    getWorldTime: () => 0,
    getWorldTimeComponents: () => ({ secondsPerDay: 86_400 }),
    actorBar: { selectedActorId: 'actor-1', selectedActor: { name: 'Brenna' } },
  };
  services.crafting = createCraftingStore({ services });
  const target = await harness.mount({ services });
  await settle();
  services.crafting.setScreen('library');
  await settle();
  const switchActor = async (next) => {
    actorId = next;
    await services.crafting.load(true);
    await settle();
  };
  const relist = async (nextComponents) => {
    components = nextComponents;
    await services.crafting.load(true);
    await settle();
  };
  return { target, store: services.crafting, switchActor, relist };
}

const doc = (target) => target.ownerDocument;
const filter = (target) => target.querySelector(':scope [data-component-filter]');
const choose = (target) => filter(target).querySelector('[data-component-filter-choose]');
const removes = (target) => [...filter(target).querySelectorAll('[data-component-filter-remove]')];
const picker = (target) => doc(target).querySelector('[data-component-filter-picker]');
const boxOf = (target, id) =>
  [...picker(target).querySelectorAll('[data-tree-table-row]')]
    .find((row) => row.dataset.treeTableRow === id)
    ?.querySelector('input[type="checkbox"]');
const listed = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-browser-list] [data-recipe-id]')].map(
    (row) => row.dataset.recipeId
  );
const byId = (left, right) => left.localeCompare(right);
const openPicker = async (target) => {
  await press(choose(target));
  assert.ok(Boolean(picker(target)), 'the picker opened');
};
const tagCount = (target) =>
  target.querySelectorAll(':scope [data-crafting-filter-tag="term"]').length;

describe('the library Uses component filter', () => {
  let restoreI18n = () => {};
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('opens a picker of every component, ticks one, and lists only the recipes that use or make it', async () => {
    const { target } = await mountLibrary();
    assert.equal(listed(target).length, SUMMARIES.length);
    assert.equal(removes(target).length, 0);
    await openPicker(target);
    assert.equal(choose(target).getAttribute('aria-expanded'), 'true');
    assert.ok(Boolean(boxOf(target, 'item:feather')), 'a component that is not held is offered');
    await press(boxOf(target, 'item:wax'));
    assert.deepEqual(listed(target).toSorted(byId), ['candle', 'tonic']);
    assert.equal(removes(target).length, 1);
    assert.equal(tagCount(target), 1);
    assert.ok(
      choose(target).textContent.includes(
        localized('FABRICATE.App.Crafting.Filters.Component.Another')
      )
    );
  });

  it('never lists an undiscovered recipe once a component is chosen, nor counts it', async () => {
    const { target, store } = await mountLibrary();
    assert.ok(listed(target).includes('secret'));
    store.libraryComponents.setTerms([{ kind: 'component', id: 'spirit' }]);
    await settle();
    assert.ok(!listed(target).includes('secret'));
    assert.equal(store.visibleRecipes.length, listed(target).length);
    const count = target.querySelector(':scope [data-crafting-browser-count]');
    assert.ok(
      count.textContent.includes(String(listed(target).length)),
      'the count reads the matched recipes only'
    );
  });

  it('asks Any or All once two are chosen, as By component does', async () => {
    const { target } = await mountLibrary();
    await openPicker(target);
    await press(boxOf(target, 'item:wax'));
    assert.ok(!filter(target).querySelector('[data-component-filter-mode]'));
    await press(boxOf(target, 'item:spirit'));
    assert.equal(removes(target).length, 2);
    assert.deepEqual(listed(target).toSorted(byId), ['candle', 'tonic']);
    await press(filter(target).querySelector('[data-component-filter-mode="all"]'));
    assert.deepEqual(listed(target), ['candle']);
  });

  it('names each remove button for its own component', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([
      { kind: 'component', id: 'wax' },
      { kind: 'component', id: 'spirit' },
    ]);
    await settle();
    const names = removes(target).map((button) => button.getAttribute('aria-label'));
    assert.deepEqual(names, [
      localized('FABRICATE.App.Crafting.Filters.Component.Remove', { name: 'Beeswax' }),
      localized('FABRICATE.App.Crafting.Filters.Component.Remove', { name: 'Clear Spirit' }),
    ]);
  });

  it('removes a component from its row and hands focus to the next remove button, then to Choose', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([
      { kind: 'component', id: 'wax' },
      { kind: 'component', id: 'spirit' },
    ]);
    await settle();
    await press(removes(target)[0]);
    assert.equal(store.libraryComponents.terms.length, 1);
    assert.ok(doc(target).activeElement === removes(target)[0], 'focus moved to the next remove');
    await press(removes(target)[0]);
    assert.equal(store.libraryComponents.terms.length, 0);
    assert.ok(doc(target).activeElement === choose(target), 'focus moved to Choose components');
  });

  it('removes a component from its tag and clears with Clear all', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([
      { kind: 'component', id: 'wax' },
      { kind: 'component', id: 'spirit' },
    ]);
    await settle();
    assert.equal(tagCount(target), 2);
    await press(target.querySelector(':scope [data-crafting-filter-tag="term"] button'));
    assert.equal(store.libraryComponents.terms.length, 1);
    await press(target.querySelector(':scope [data-crafting-filters-clear]'));
    assert.equal(store.libraryComponents.terms.length, 0);
    assert.equal(removes(target).length, 0);
    assert.equal(listed(target).length, SUMMARIES.length);
  });

  it('keeps the library filter apart from By component ticks', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([{ kind: 'component', id: 'wax' }]);
    await settle();
    assert.equal(store.componentPicks.terms.length, 0);
    store.componentPicks.setTerms([{ kind: 'component', id: 'feather' }]);
    await settle();
    assert.equal(store.libraryComponents.terms.length, 1);
    assert.deepEqual(listed(target).toSorted(byId), ['candle', 'tonic']);
  });

  it('starts over for another character', async () => {
    const { store, switchActor } = await mountLibrary();
    store.libraryComponents.setTerms([{ kind: 'component', id: 'wax' }]);
    await switchActor('actor-2');
    assert.equal(store.libraryComponents.terms.length, 0);
  });

  it('hands focus back to Choose components when the picker closes', async () => {
    const { target } = await mountLibrary();
    await openPicker(target);
    await press(picker(target).querySelector('[data-component-filter-done]'));
    assert.ok(!picker(target), 'the picker closed');
    assert.ok(doc(target).activeElement === choose(target), 'focus is on Choose components');
    await openPicker(target);
    const { KeyboardEvent } = doc(target).defaultView;
    picker(target).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    assert.ok(!picker(target), 'Escape closed it');
    assert.ok(doc(target).activeElement === choose(target), 'focus is on Choose components');
  });

  it('closes on Escape pressed on a category row, and returns focus to its button', async () => {
    const { target } = await mountLibrary();
    await openPicker(target);
    const row = picker(target).querySelector('[data-tree-table-row][aria-expanded="true"]');
    assert.ok(Boolean(row), 'a category row is drawn open');
    row.focus();
    const { KeyboardEvent } = doc(target).defaultView;
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    assert.ok(!picker(target), 'Escape closed it');
    assert.ok(doc(target).activeElement === choose(target), 'focus is on Choose components');
  });

  it('hands focus to Choose components when Done is pressed with focus elsewhere', async () => {
    const { target } = await mountLibrary();
    await openPicker(target);
    doc(target).activeElement?.blur?.();
    picker(target).querySelector('[data-component-filter-done]').click();
    await settle();
    assert.ok(!picker(target), 'the picker closed');
    assert.ok(doc(target).activeElement === choose(target), 'focus is on Choose components');
  });

  it('counts the library once, in the list count the page already announces', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([{ kind: 'component', id: 'wax' }]);
    await settle();
    const live = [...target.querySelectorAll(':scope [aria-live]')].filter(
      (node) =>
        node.closest('[data-component-filter]') === null &&
        node.hasAttribute('data-crafting-browser-count')
    );
    assert.equal(live.length, 1);
    assert.equal(target.querySelectorAll(':scope [data-component-filter] [aria-live]').length, 0);
  });

  it('counts the picker over the recipes the other filters list', async () => {
    const { target, store } = await mountLibrary();
    store.setSearch('candle');
    await settle();
    assert.deepEqual(
      store.componentPool.map((item) => item.id),
      ['candle']
    );
    await openPicker(target);
    assert.ok(
      picker(target)
        .querySelector('[data-crafting-components-total]')
        .textContent.includes(String(COMPONENTS.length))
    );
  });
});

describe('the search offers components', () => {
  let restoreI18n = () => {};
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('suggests a component by name with its recipe count, and choosing it filters and empties the search', async () => {
    const { target, store } = await mountLibrary();
    store.setSearch('wax');
    await settle();
    const chips = target.querySelectorAll(':scope [data-crafting-component-suggestion]');
    assert.deepEqual(
      [...chips].map((chip) => chip.dataset.craftingComponentSuggestion),
      ['wax']
    );
    assert.ok(chips[0].textContent.includes('2'));
    await press(chips[0]);
    assert.equal(store.search, '');
    assert.equal(store.libraryComponents.terms.length, 1);
    assert.deepEqual(listed(target).toSorted(byId), ['candle', 'tonic']);
    assert.ok(target.contains(doc(target).activeElement));
    assert.ok(
      doc(target).activeElement.closest('.crafting-browser-search'),
      'focus is on the search'
    );
    assert.equal(target.querySelectorAll(':scope [data-crafting-component-suggestion]').length, 0);
  });

  const CHIP = ':scope [data-crafting-component-suggestion]';
  const chipOf = (target, id) =>
    [...target.querySelectorAll(CHIP)].find(
      (chip) => chip.dataset.craftingComponentSuggestion === id
    );
  const countOf = (chip) => Number(chip.textContent.match(/\d+/)?.[0]);
  const forged = ['f1', 'f2', 'f3'].map((id) =>
    recipe({
      id,
      name: `Recipe ${id}`,
      systemId: 'smithing',
      systemName: 'Smithing',
      browseStatus: 'available',
      usesComponentIds: ['wax'],
    })
  );
  const TWO_SYSTEMS = [
    { id: 'alchemy', name: 'Alchemy', description: '', img: null },
    { id: 'smithing', name: 'Smithing', description: '', img: null },
  ];

  it('counts what pressing the suggestion lists, under the system filter', async () => {
    const { target, store } = await mountLibrary({
      summaries: [...SUMMARIES, ...forged],
      systems: TWO_SYSTEMS,
    });
    store.setSystemFilter('alchemy');
    store.setSearch('wax');
    await settle();
    const counted = countOf(chipOf(target, 'wax'));
    await press(chipOf(target, 'wax'));
    assert.equal(counted, listed(target).length);
    assert.equal(counted, 2);
  });

  it('counts under All with one component already chosen, and offers none that lists nothing', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([{ kind: 'component', id: 'spirit' }]);
    store.libraryComponents.setMode('all');
    store.setSearch('wax');
    await settle();
    const counted = countOf(chipOf(target, 'wax'));
    await press(chipOf(target, 'wax'));
    assert.equal(counted, listed(target).length);
    assert.equal(counted, 1);
    store.libraryComponents.setTerms([{ kind: 'component', id: 'spirit' }]);
    store.setSearch('feather');
    await settle();
    assert.ok(!chipOf(target, 'feather'), 'a component that lists nothing is not offered');
  });

  it('keeps the chosen components and Any or All when the component sources change', async () => {
    const { store, relist } = await mountLibrary();
    store.libraryComponents.setTerms([{ kind: 'component', id: 'wax' }]);
    store.libraryComponents.setMode('all');
    await relist(COMPONENTS.map((entry) => ({ ...entry, held: entry.held + 4 })));
    assert.equal(store.libraryComponents.terms.length, 1);
    assert.equal(store.libraryComponents.mode, 'all');
  });

  it('keeps the chosen components when the library is left and returned to', async () => {
    const { target, store } = await mountLibrary();
    store.libraryComponents.setTerms([{ kind: 'component', id: 'wax' }]);
    await settle();
    store.setScreen('workshop');
    await settle();
    store.setScreen('library');
    await settle();
    assert.equal(removes(target).length, 1);
    assert.deepEqual(listed(target).toSorted(byId), ['candle', 'tonic']);
  });

  it('restores Any or All with the chosen components when filters are set', async () => {
    const { store } = await mountLibrary();
    store.setFilters({
      components: { terms: [{ kind: 'component', id: 'wax' }], mode: 'all' },
    });
    assert.equal(store.libraryComponents.mode, 'all');
    store.setFilters({ components: { terms: [{ kind: 'component', id: 'wax' }] } });
    assert.equal(store.libraryComponents.mode, 'any');
  });

  it('names each chip with its recipe count in words', async () => {
    const { target, store } = await mountLibrary();
    store.setSearch('wax');
    await settle();
    const chip = chipOf(target, 'wax');
    const name = chip.getAttribute('aria-label');
    assert.ok(name.includes('Browser.SuggestedName'), 'it is the chip name');
    assert.ok(name.includes('Components.Recipes'), 'it says the number is recipes');
    assert.ok(name.includes('Beeswax'), 'it names the component');
    assert.equal(chip.getAttribute('title'), name);
  });

  it('says the offers once, after typing pauses', async () => {
    const { target, store } = await mountLibrary();
    const status = () => target.querySelector(':scope [data-crafting-suggest-status]');
    assert.equal(status().getAttribute('aria-live'), 'polite');
    store.setSearch('wa');
    await settle();
    store.setSearch('wax');
    await settle();
    assert.equal(status().textContent.trim(), '', 'nothing is said while typing');
    await new Promise((done) => setTimeout(done, 700));
    flushSync();
    assert.ok(status().textContent.includes('Beeswax'), 'the pause says the offers');
    store.setSearch('');
    await settle();
    assert.equal(status().textContent.trim(), '', 'no offers, nothing said');
  });

  it('offers nothing for one letter, or for text no listed component has', async () => {
    const { target, store } = await mountLibrary();
    store.setSearch('w');
    await settle();
    assert.equal(target.querySelectorAll(':scope [data-crafting-component-suggestion]').length, 0);
    store.setSearch('zzz');
    await settle();
    assert.equal(target.querySelectorAll(':scope [data-crafting-component-suggestion]').length, 0);
  });
});

describe('finding recipes with a component', () => {
  let restoreI18n = () => {};
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('opens By component with only that component ticked, and refuses one the listing does not name', async () => {
    const { target, store } = await mountLibrary();
    store.componentPicks.setTerms([{ kind: 'component', id: 'spirit' }]);
    assert.equal(store.findRecipesWith('missing'), false);
    assert.equal(store.screen, 'library');
    assert.equal(store.findRecipesWith('feather'), true);
    await settle();
    assert.equal(store.screen, 'components');
    assert.deepEqual(store.componentPicks.terms, [{ kind: 'component', id: 'feather' }]);
    assert.equal(store.componentPicks.owned, false, 'a component not held shows all');
    assert.deepEqual(
      [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')].map(
        (row) => row.dataset.recipeId
      ),
      ['arrows']
    );
  });
});
