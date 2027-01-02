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
    'src/ui/svelte/stores/componentPicks.svelte.js',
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

async function mountWorkshop(
  summaries,
  {
    favourites = [],
    systems = SYSTEMS,
    actorName = 'Brenna Karrunsdottir',
    hydrate = () => null,
    craftedIds = [],
  } = {}
) {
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
      recentlyCraftedIds: craftedIds,
      total: summaries.length,
      counts: { available: 0, total: summaries.length },
    }),
    hydrateCraftingRecipe: hydrate,
    getWorldTime: () => NOW,
    getWorldTimeComponents: () => ({ secondsPerDay: DAY }),
    actorBar: { selectedActorId: 'actor-1', selectedActor: { name: actorName } },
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
    assert.deepEqual(shelves(target), ['newly', 'collections', 'systems', 'craftable', 'almost']);
  });

  it('adds the favourites and shopping shelves when there are favourites and a shopping list', async () => {
    const { target, store } = await mountWorkshop([craftable('a'), craftable('b')], {
      favourites: ['b'],
    });
    store.addToShoppingList?.('a');
    await settle();
    assert.deepEqual(shelves(target), [
      'shopping',
      'collections',
      'systems',
      'favourites',
      'craftable',
    ]);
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
    assert.deepEqual(shelves(target), ['collections', 'systems', 'craftable']);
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

  it('lists what was crafted latest first on the shelf and page, and none a teaser or missing', async () => {
    const teaser = craftable('teaser', { redaction: { redacted: true, hiddenFields: [] } });
    const { target, store } = await mountWorkshop(
      [craftable('a'), craftable('b'), craftable('c'), teaser],
      { craftedIds: ['c', 'teaser', 'gone', 'a'] }
    );
    assert.deepEqual(shelves(target).at(-1), 'crafted');
    assert.deepEqual(cards(target, 'crafted'), ['c', 'a']);
    assert.ok(
      target.querySelector(':scope [data-crafting-page-link="crafted"]').textContent.includes('2')
    );
    await press(viewAll(target, 'crafted'));
    assert.equal(store.screen, 'crafted');
    assert.equal(store.scope.view.sort, 'recent');
    const rows = [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')];
    assert.deepEqual(
      rows.map((row) => row.dataset.recipeId),
      ['c', 'a']
    );
  });

  it('draws no shelf and an empty page when nothing was crafted', async () => {
    const { target, store } = await mountWorkshop([craftable('a')]);
    assert.equal(shelf(target, 'crafted'), null);
    store.openScreen('crafted');
    await settle();
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-scope-empty]')));
  });

  it('updates the page when a later listing holds a new craft', async () => {
    const { target, store } = await mountWorkshop([craftable('a'), craftable('b')], {
      craftedIds: ['a'],
    });
    store.openScreen('crafted');
    await settle();
    const listed = () =>
      [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')].map(
        (row) => row.dataset.recipeId
      );
    assert.deepEqual(listed(), ['a']);
    store.listing.recentlyCraftedIds.unshift('b');
    await store.load(true);
    await settle();
    assert.deepEqual(listed(), ['b', 'a']);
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

  it('names the workshop with the whole name when its first word is only an article', async () => {
    const t = installKeyedI18n();
    try {
      const { target } = await mountWorkshop([craftable('a')], { actorName: 'The Warden' });
      const title = target.querySelector(':scope [data-workshop-title]').textContent;
      assert.ok(
        title.includes(localized('FABRICATE.App.Crafting.Workshop.Title', { name: 'The Warden' }))
      );
    } finally {
      t();
    }
  });

  it('lists the most recently learned first on the shelf and on the page, with no New mark', async () => {
    const { target, store } = await mountWorkshop([
      craftable('old', { learnedAtWorld: NOW - 9 * DAY }),
      craftable('fresh', { learnedAtWorld: NOW - DAY }),
      craftable('mid', { learnedAtWorld: NOW - 4 * DAY }),
    ]);
    assert.deepEqual(cards(target, 'newly'), ['fresh', 'mid', 'old']);
    assert.ok(target.querySelector(':scope [data-recipe-new]') === null, 'cards carry no New mark');
    await press(viewAll(target, 'newly'));
    const rows = [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')];
    assert.deepEqual(
      rows.map((row) => row.dataset.recipeId),
      ['fresh', 'mid', 'old']
    );
    assert.equal(store.scope.view.sort, 'recent');
    assert.ok(target.querySelector(':scope [data-recipe-new]') === null, 'every row is new');
    store.setScreen('library');
    await settle();
    assert.ok(target.querySelector(':scope [data-recipe-new]') !== null, 'the library marks them');
  });

  it('draws the footer as an outlined status chip and the time, and opens from the footer too', async () => {
    const { target, store } = await mountWorkshop([craftable('a', { durationMinutes: 90 })]);
    const card = shelf(target, 'craftable').querySelector('[data-recipe-id="a"]');
    const foot = card.querySelector('.workshop-card-foot');
    assert.ok(foot !== null, 'a footer under the card');
    const chip = foot.querySelector('[data-crafting-status]');
    assert.ok(chip.classList.contains('is-outlined') || !chip.className.includes('is-plain'));
    assert.ok(foot.querySelector('[data-workshop-card-time]') !== null);
    const first = card.querySelector('.fabricate-list-row') ?? card;
    assert.ok(
      first.contains(foot) === false && card.contains(foot),
      'the footer sits under the row'
    );
    await press(card.querySelector('button'));
    assert.equal(store.selectedRecipeId, 'a');
  });

  it('says a system has no description in its own words', async () => {
    const t = installKeyedI18n();
    try {
      const { target } = await mountWorkshop(
        [craftable('a'), craftable('b', { systemId: 'cooking', systemName: 'Cooking' })],
        { systems: [SYSTEMS[0], { ...SYSTEMS[1], description: '' }] }
      );
      const words = (id) =>
        target.querySelector(`:scope [data-system-id="${id}"] [data-workshop-system-words]`);
      assert.ok(
        words('alchemy').textContent.includes('Brew potions.'),
        'a described system shows it'
      );
      assert.ok(
        words('cooking').textContent.includes(
          localized('FABRICATE.App.Crafting.Workshop.Systems.NoDescription')
        ) || words('cooking').classList.contains('is-none')
      );
    } finally {
      t();
    }
  });

  it('lists a scope the player does not order in two columns, and their own order in one', async () => {
    const { target, store } = await mountWorkshop(
      [
        craftable('a', { learnedAtWorld: NOW - DAY }),
        craftable('b', { learnedAtWorld: NOW - 2 * DAY }),
      ],
      { favourites: ['a', 'b'] }
    );
    const columns = () =>
      target.querySelector(':scope [data-crafting-scope-list]').classList.contains('is-columns');
    store.openScreen('search');
    await settle();
    assert.equal(columns(), true, 'search results');
    store.openScreen('newly');
    await settle();
    assert.equal(columns(), true, 'newly learned');
    store.openScreen('favourites');
    await settle();
    assert.equal(
      columns(),
      false,
      'favourites in the player order keep their arrows in one column'
    );
    store.scope.setSort('name');
    await settle();
    assert.equal(columns(), true, 'favourites in another sort');
  });

  it('holds Browse in the workshop header, and on its own row on the other pages', async () => {
    const { target, store } = await mountWorkshop([craftable('a')]);
    assert.ok(
      target.querySelector(':scope [data-crafting-workshop] [data-crafting-browse]') !== null
    );
    assert.ok(target.querySelector(':scope .crafting-view-bar') === null, 'no row of its own');
    store.setScreen('library');
    await settle();
    assert.ok(target.querySelector(':scope .crafting-view-bar [data-crafting-browse]') !== null);
    assert.ok(target.querySelector(':scope [data-crafting-workshop]') === null);
  });

  it('does not open Search results on a keystroke inside an input method composition', async () => {
    const { target, store } = await mountWorkshop([craftable('apple', { name: 'Apple tart' })]);
    const field = target.querySelector(':scope [data-crafting-workshop] input');
    const InputEventClass = globalThis.InputEvent ?? globalThis.Event;
    field.value = 'a';
    field.dispatchEvent(new InputEventClass('input', { bubbles: true, isComposing: true }));
    await settle();
    assert.equal(store.screen, 'workshop', 'still on the workshop while composing');
    field.value = 'app';
    field.dispatchEvent(new globalThis.Event('compositionend', { bubbles: true }));
    await settle();
    assert.equal(store.screen, 'search');
    assert.equal(store.scope.view.search, 'app', 'the committed text is the query');
  });

  it('puts focus in the Search results field', async () => {
    const { target } = await mountWorkshop([craftable('apple', { name: 'Apple tart' })]);
    const field = target.querySelector(':scope [data-crafting-workshop] input');
    field.value = 'app';
    field.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    await settle();
    const focused = target.ownerDocument.activeElement;
    const inSearch =
      focused?.tagName === 'INPUT' && focused.closest('[data-crafting-scope]') !== null;
    assert.equal(inSearch, true);
    assert.equal(focused.value, 'app');
  });

  it('answers the search key, and hands focus to the page that View all or a system card opens', async () => {
    const { target, store } = await mountWorkshop([craftable('apple'), craftable('bread')]);
    const active = () => target.ownerDocument.activeElement;
    const card = target.querySelector(':scope [data-crafting-workshop] [data-recipe-id] button');
    card.focus();
    card.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })
    );
    assert.equal(active().closest('.workshop-search') !== null, true, 'the key finds the field');

    const open = async (selector) => {
      store.setScreen('workshop');
      await settle();
      const control = target.querySelector(`:scope ${selector}`);
      control.focus();
      control.click();
      await settle();
      return active().tagName === 'INPUT' && active().closest('[data-crafting-page]') !== null;
    };
    assert.equal(await open('[data-workshop-shelf="craftable"] .fab-shelf-actions button'), true);
    assert.equal(store.screen, 'library');
    assert.equal(await open('[data-system-id] button'), true);
  });

  it('returns focus to the shelf a recipe was opened from', async () => {
    const { target } = await mountWorkshop([craftable('apple')], {
      favourites: ['apple'],
      hydrate: () => recipe({ id: 'apple' }),
    });
    const cards = [...target.querySelectorAll(':scope [data-recipe-id="apple"] button')];
    assert.ok(cards.length > 1, 'the recipe is on two shelves');
    const last = cards.at(-1);
    last.focus();
    last.click();
    await settle();
    target.querySelector(':scope [data-crafting-detail-close]').click();
    await settle();
    assert.equal(target.ownerDocument.activeElement === last, true);
  });

  it('restores each scope page as it was left, whichever page was open between', async () => {
    const { target, store } = await mountWorkshop(
      [craftable('apple', { name: 'Apple tart', learnedAtWorld: NOW - DAY }), craftable('bread')],
      { favourites: ['bread'] }
    );
    const field = () => target.querySelector(':scope [data-crafting-scope] input');
    store.openScreen('search', { search: 'app' });
    await settle();
    store.openScreen('favourites');
    await settle();
    store.setScreen('search');
    await settle();
    assert.equal(field().value, 'app', 'search, then favourites, then back');

    store.openScreen('newly');
    await settle();
    store.scope.setReady('craftable');
    store.openScreen('favourites');
    await settle();
    store.setScreen('newly');
    await settle();
    assert.equal(store.scope.view.ready, 'craftable', 'newly learned, then favourites, then back');
    assert.equal(store.scope.view.search, '');
  });

  it('counts the recipe library in the column, and opens it filtered from a system row', async () => {
    const teaser = make('secret', {
      systemId: 'cooking',
      systemName: 'Cooking',
      browseStatus: 'discovery',
      description: '',
      requirementGap: null,
      redaction: { redacted: true, hiddenFields: ['description'] },
    });
    const { target, store } = await mountWorkshop([
      craftable('a'),
      craftable('b'),
      make('far'),
      craftable('c', { systemId: 'cooking', systemName: 'Cooking' }),
      teaser,
    ]);
    const count = (node) => node.querySelector('.manager-nav-count').textContent.trim();
    const all = target.querySelector(':scope [data-crafting-page-link="library"]');
    assert.ok(count(all).startsWith('3 / 5'), 'three craftable of the five the library lists');
    const cooking = target.querySelector(':scope [data-crafting-system-link="cooking"]');
    assert.ok(count(cooking).startsWith('1 / 2'), 'the teaser is listed but never craftable');
    assert.ok(
      count(target.querySelector(':scope [data-crafting-system-link="alchemy"]')).startsWith(
        '2 / 3'
      )
    );
    assert.ok(
      target.querySelector(':scope [data-crafting-system-link="alchemy"] .manager-nav-img') !==
        null,
      'a system with a picture draws it'
    );
    store.openLibrary({ systemId: 'cooking' });
    await settle();
    assert.deepEqual([store.screen, store.systemFilter], ['library', 'cooking']);
    const column = target.querySelector(':scope [data-crafting-column]');
    assert.ok(
      !column.querySelector('[data-crafting-system-link]'),
      'the library has no system rows'
    );
    assert.ok(!column.querySelector('[data-crafting-page-link="library"]'));
    assert.equal(column.querySelectorAll('[aria-current]').length, 0, 'and marks no row');
    assert.ok(
      column.querySelector('[data-crafting-system-filter]'),
      'the system is a filter there'
    );
  });

  it('draws no system rows when the library holds one system', async () => {
    const { target } = await mountWorkshop([craftable('a')]);
    assert.ok(target.querySelector(':scope [data-crafting-page-link="library"]') !== null);
    assert.ok(target.querySelector(':scope [data-crafting-system-link]') === null);
  });
});
