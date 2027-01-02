/**
 * The workshop on the mounted Crafting view with the real crafting store: the landing page, its
 * shelves (each drawn only when it holds items, at most 12 of them), View all opening the matching
 * page, a system card opening the library filtered to that system, and "Find any recipe" opening
 * Search results.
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
  tmpPrefix: 'fabricate-workshop-page-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    'src/ui/svelte/stores/browseListing.svelte.js',
    'src/ui/svelte/stores/playerResultOrder.svelte.js',
    'src/ui/svelte/stores/favouriteRecipes.svelte.js',
    'src/ui/svelte/stores/recipeScope.svelte.js',
    'src/ui/svelte/stores/craftingStore.svelte.js',
    'src/ui/svelte/stores/undoNotice.svelte.js',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const NOW = 1_000_000;
const DAY = 86_400;
const SYSTEMS = [
  { id: 'alchemy', name: 'Alchemy', description: 'Brew potions.', img: 'icons/alchemy.webp' },
  { id: 'cooking', name: 'Cooking', description: 'Meals for the road.', img: null },
];

const make = (id, extra = {}) =>
  recipe({
    id,
    name: `Recipe ${id}`,
    systemId: 'alchemy',
    systemName: 'Alchemy',
    browseStatus: 'missingMaterials',
    requirementGap: { kind: 'components', count: 3, almost: false },
    description: `What ${id} does.`,
    durationMinutes: 30,
    ...extra,
  });
const craftable = (id, extra = {}) =>
  make(id, { browseStatus: 'available', requirementGap: null, ...extra });
const almost = (id, extra = {}) =>
  make(id, {
    requirementGap: { kind: 'component', almost: true, quantity: 1, name: 'Ash' },
    ...extra,
  });

let createCraftingStore;

async function mountWorkshop(summaries, { favourites = [], systems = SYSTEMS } = {}) {
  const services = {
    getSelectedCraftingActorId: () => 'actor-1',
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [...favourites],
    canEditFavouriteRecipes: () => true,
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries,
      systems,
      total: summaries.length,
      counts: { available: 0, total: summaries.length },
    }),
    hydrateCraftingRecipe: () => null,
    getWorldTime: () => NOW,
    getWorldTimeComponents: () => ({ secondsPerDay: DAY }),
    actorBar: { selectedActorId: 'actor-1', selectedActor: { name: 'Brenna Karrunsdottir' } },
  };
  services.crafting = createCraftingStore({ services });
  const target = await harness.mount({ services });
  await settle();
  return { target, store: services.crafting };
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 5));
  flushSync();
};
const shelf = (target, kind) => target.querySelector(`:scope [data-workshop-shelf="${kind}"]`);
const shelves = (target) =>
  [...target.querySelectorAll(':scope [data-workshop-shelf]')].map(
    (node) => node.dataset.workshopShelf
  );
const cards = (target, kind) =>
  [...shelf(target, kind).querySelectorAll('[data-recipe-id]')].map(
    (node) => node.dataset.recipeId
  );
const viewAll = (target, kind) =>
  shelf(target, kind).querySelector(':scope .fab-shelf-actions button');
const press = async (node) => {
  node.click();
  await settle();
};

describe('The workshop on the mounted crafting view', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('opens on the workshop, with Workshop first in the column and its row current', async () => {
    const { target, store } = await mountWorkshop([craftable('a')]);
    assert.equal(store.screen, 'workshop');
    assert.ok(target.querySelector(':scope [data-crafting-workshop]'));
    const first = target.querySelector(':scope [data-crafting-page-link]');
    assert.equal(first.dataset.craftingPageLink, 'workshop');
    assert.equal(first.getAttribute('aria-current'), 'page');
    assert.ok(target.querySelector(':scope [data-crafting-scope-list]') === null, 'no scope page');
  });

  it('names the workshop for the character by their first word', async () => {
    const t = installKeyedI18n();
    try {
      const { target } = await mountWorkshop([craftable('a')]);
      const title = target.querySelector(':scope [data-workshop-title]').textContent;
      assert.ok(
        title.includes(localized('FABRICATE.App.Crafting.Workshop.Title', { name: 'Brenna' }))
      );
    } finally {
      t();
    }
  });

  it('draws a shelf only when it holds items, in the prototype order', async () => {
    const summaries = [
      craftable('c1'),
      almost('n1'),
      make('far'),
      craftable('new1', { learnedAtWorld: NOW - DAY }),
    ];
    const { target } = await mountWorkshop(summaries);
    assert.deepEqual(shelves(target), ['newly', 'systems', 'craftable', 'almost']);
  });

  it('adds the favourites and shopping shelves when there are favourites and a shopping list', async () => {
    const { target, store } = await mountWorkshop([craftable('a'), craftable('b')], {
      favourites: ['b'],
    });
    store.addToShoppingList?.('a');
    await settle();
    assert.deepEqual(shelves(target), ['shopping', 'systems', 'favourites', 'craftable']);
    assert.deepEqual(cards(target, 'favourites'), ['b']);
  });

  it('draws at most 12 cards and leaves View all to count the rest', async () => {
    const many = Array.from({ length: 15 }, (_, index) =>
      craftable(`r${String(index).padStart(2, '0')}`)
    );
    const { target } = await mountWorkshop(many);
    assert.equal(cards(target, 'craftable').length, 12);
    assert.ok(viewAll(target, 'craftable'));
  });

  it('puts favourites first among the craftable, then A to Z', async () => {
    const { target } = await mountWorkshop([craftable('a'), craftable('b'), craftable('c')], {
      favourites: ['c'],
    });
    assert.deepEqual(cards(target, 'craftable'), ['c', 'a', 'b']);
  });

  it('shows a redacted recipe as a teaser: no effect, no time, never newly learned or counted', async () => {
    const teaser = make('secret', {
      browseStatus: 'discovery',
      description: '',
      durationMinutes: null,
      requirementGap: null,
      learnedAtWorld: NOW - DAY,
      redaction: { redacted: true, hiddenFields: ['description'] },
    });
    const { target } = await mountWorkshop([teaser, craftable('a')]);
    assert.deepEqual(shelves(target), ['systems', 'craftable']);
    const word = target.querySelector(
      ':scope [data-system-id="alchemy"] [data-workshop-system-counts]'
    );
    assert.ok(word.textContent.includes('1'), 'one craftable');
    assert.ok(word.textContent.includes('2'), 'of the two listed');
  });

  it('draws a system card with its own picture, or a glyph when it has none', async () => {
    const { target } = await mountWorkshop([
      craftable('a'),
      craftable('b', { systemId: 'cooking', systemName: 'Cooking' }),
    ]);
    const art = (id) => target.querySelector(`:scope [data-system-id="${id}"] .fab-medallion-img`);
    assert.equal(art('alchemy').getAttribute('src'), 'icons/alchemy.webp');
    assert.equal(art('cooking'), null);
  });

  it('opens the library filtered to a system from its card', async () => {
    const { target, store } = await mountWorkshop([
      craftable('a'),
      craftable('b', { systemId: 'cooking', systemName: 'Cooking' }),
    ]);
    await press(target.querySelector(':scope [data-system-id="cooking"] button'));
    assert.equal(store.screen, 'library');
    assert.equal(store.systemFilter, 'cooking');
    assert.deepEqual(
      [...target.querySelectorAll(':scope [data-crafting-browser-list] [data-recipe-id]')].map(
        (row) => row.dataset.recipeId
      ),
      ['b']
    );
  });

  it('opens the whole library from Crafting systems and the ready tick from the ready shelves', async () => {
    const { target, store } = await mountWorkshop([craftable('a'), almost('b')]);
    await press(viewAll(target, 'systems'));
    assert.deepEqual([store.screen, store.show, store.systemFilter], ['library', [], null]);

    store.setScreen('workshop');
    await settle();
    await press(viewAll(target, 'almost'));
    assert.deepEqual([store.screen, store.show], ['library', ['almost']]);

    store.setScreen('workshop');
    await settle();
    await press(viewAll(target, 'craftable'));
    assert.deepEqual([store.screen, store.show], ['library', ['craftable']]);
  });

  it('opens the favourites and newly learned pages from their View all', async () => {
    const { target, store } = await mountWorkshop(
      [craftable('a', { learnedAtWorld: NOW - DAY }), craftable('b')],
      { favourites: ['b'] }
    );
    await press(viewAll(target, 'favourites'));
    assert.equal(store.screen, 'favourites');
    store.setScreen('workshop');
    await settle();
    await press(viewAll(target, 'newly'));
    assert.equal(store.screen, 'newly');
    const listed = [
      ...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]'),
    ];
    assert.deepEqual(
      listed.map((row) => row.dataset.recipeId),
      ['a']
    );
  });

  it('does not treat a recipe learned long ago as new', async () => {
    const { target } = await mountWorkshop([craftable('old', { learnedAtWorld: NOW - 20 * DAY })]);
    assert.equal(shelf(target, 'newly'), null);
    assert.equal(
      target.querySelector(':scope [data-crafting-page-link="newly"]').textContent.includes('1'),
      false
    );
  });

  it('opens Search results from Find any recipe, with the text carried over and focus on its field', async () => {
    const { target, store } = await mountWorkshop([
      craftable('apple', { name: 'Apple tart' }),
      craftable('bread', { name: 'Bread' }),
    ]);
    const field = target.querySelector(':scope [data-crafting-workshop] input');
    field.value = 'app';
    field.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    await settle();
    assert.equal(store.screen, 'search');
    assert.equal(store.scope.view.search, 'app');
    const listed = [
      ...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]'),
    ];
    assert.deepEqual(
      listed.map((row) => row.dataset.recipeId),
      ['apple']
    );
    const current = target.querySelector(':scope [data-crafting-page-link][aria-current="page"]');
    assert.equal(current.dataset.craftingPageLink, 'workshop', 'the workshop row stays marked');
  });

  it('lists a recipe card with its name, status and time, and opens its details on a press', async () => {
    const { target, store } = await mountWorkshop([craftable('a', { durationMinutes: 90 })]);
    const card = shelf(target, 'craftable').querySelector('[data-recipe-id="a"]');
    assert.ok(card.querySelector('[data-workshop-card-effect]'));
    assert.ok(card.querySelector('[data-workshop-card-time]'));
    assert.equal(card.querySelector('[data-crafting-status]').dataset.craftingStatus, 'available');
    await press(card.querySelector('button'));
    assert.equal(store.selectedRecipeId, 'a');
  });

  it('draws the system picture as the system glyph on a library row', async () => {
    const { target, store } = await mountWorkshop([craftable('a')]);
    store.setScreen('library');
    await settle();
    const img = target.querySelector(':scope [data-recipe-id="a"] .crafting-recipe-row-system-img');
    assert.equal(img.getAttribute('src'), 'icons/alchemy.webp');
  });
});
