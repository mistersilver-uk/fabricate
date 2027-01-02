/**
 * The Favourites page on the mounted Crafting view with the real crafting store: the player's own
 * order with up and down buttons saved one write at a time, the ready tabs, the Filters panel, a
 * row the player unstars staying put, the undo notice after starring, and the empty state.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-scope-page-',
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

const SUMMARIES = [
  recipe({ id: 'antitoxin', name: 'Antitoxin', browseStatus: 'available', durationMinutes: 20 }),
  recipe({
    id: 'barkskin',
    name: 'Barkskin',
    browseStatus: 'missingMaterials',
    requirementGap: { kind: 'component', almost: true },
    durationMinutes: 45,
  }),
  recipe({ id: 'cordial', name: 'Cordial', browseStatus: 'available', durationMinutes: 0 }),
  recipe({ id: 'dagger', name: 'Dagger', browseStatus: 'missingMaterials', durationMinutes: 600 }),
];

let createCraftingStore;

/** Favourites are kept in a stateful fake, and each write waits for `release`, one at a time. */
function mountWithFavourites(initial, { canEdit = true, learned = null } = {}) {
  const summaries = SUMMARIES.map((item) =>
    item.id === learned?.id ? { ...item, learnedAtWorld: learned.at } : item
  );
  const world = { favourites: [...initial], writes: [], open: 0, most: 0, actorId: 'actor-1' };
  const write = async (ids) => {
    world.open += 1;
    world.most = Math.max(world.most, world.open);
    await new Promise((done) => setTimeout(done, 0));
    world.favourites = ids;
    world.writes.push([...ids]);
    world.open -= 1;
    return [...ids];
  };
  const services = {
    getSelectedCraftingActorId: () => world.actorId,
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [...world.favourites],
    canEditFavouriteRecipes: () => canEdit,
    writeFavouriteRecipes: (ids) => write(ids),
    toggleFavouriteRecipe: (id, { favourite }) =>
      write(
        favourite ? [...world.favourites, id] : world.favourites.filter((entry) => entry !== id)
      ),
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-1',
      summaries,
      total: SUMMARIES.length,
      counts: { available: 2, total: SUMMARIES.length },
    }),
    hydrateCraftingRecipe: () => null,
    getWorldTime: () => 100,
    getWorldTimeComponents: () => ({ secondsPerDay: 86_400 }),
  };
  services.crafting = createCraftingStore({ services });
  services.crafting.setScreen('favourites');
  return harness
    .mount({ services })
    .then((target) => ({ target, store: services.crafting, world }));
}

const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 5));
  flushSync();
};
const rows = (target) =>
  [...target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-id]')].map(
    (row) => row.dataset.recipeId
  );
const press = async (target, selector) => {
  target.querySelector(`:scope ${selector}`).click();
  await settle();
};
const rowOf = (target, id) => target.querySelector(`:scope [data-recipe-id="${id}"]`);
const move = (target, id, direction) =>
  press(target, `[data-recipe-id="${id}"] .crafting-recipe-row-${direction}`);

describe('The Favourites page on the mounted crafting view', () => {
  before(async () => {
    await harness.setup();
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('lists the favourites in the player order, dropping any the listing no longer holds', async () => {
    const { target } = await mountWithFavourites(['dagger', 'gone-recipe', 'antitoxin']);
    await settle();
    assert.deepEqual(rows(target), ['dagger', 'antitoxin']);
    const column = target.querySelector(':scope [data-crafting-page-link="favourites"]');
    assert.ok(Boolean(column), 'the column carries a Favourites row');
    assert.equal(column.getAttribute('aria-current'), 'page');
    assert.match(column.textContent, /2/, 'and counts what can be seen');
  });

  it('moves a favourite up or down, saving the whole order one write at a time', async () => {
    const { target, world } = await mountWithFavourites(['antitoxin', 'barkskin', 'cordial']);
    await settle();
    assert.ok(
      rowOf(target, 'antitoxin').querySelector('.crafting-recipe-row-up').disabled,
      'the first cannot go up'
    );
    assert.ok(
      rowOf(target, 'cordial').querySelector('.crafting-recipe-row-down').disabled,
      'the last cannot go down'
    );

    await move(target, 'barkskin', 'up');
    assert.deepEqual(rows(target), ['barkskin', 'antitoxin', 'cordial'], 'shown at once');
    await move(target, 'barkskin', 'down');
    await move(target, 'barkskin', 'down');
    assert.deepEqual(rows(target), ['antitoxin', 'cordial', 'barkskin']);
    await settle();
    assert.deepEqual(world.favourites, ['antitoxin', 'cordial', 'barkskin'], 'and saved');
    assert.equal(world.most, 1, 'never two writes at once');
  });

  it('keeps focus on the moved row, on its other button at the end of its travel', async () => {
    const { target } = await mountWithFavourites(['antitoxin', 'barkskin', 'cordial']);
    await settle();
    const focused = () => {
      const button = document.activeElement;
      const row = button?.closest('[data-recipe-id]')?.dataset.recipeId;
      return [row, button?.classList.contains('crafting-recipe-row-up') ? 'up' : 'down'];
    };
    await move(target, 'cordial', 'up');
    assert.deepEqual(focused(), ['cordial', 'up']);
    await move(target, 'cordial', 'up');
    assert.deepEqual(focused(), ['cordial', 'down'], 'it is first now');
  });

  it('keeps a hidden favourite in its own slot when the ones shown change places', async () => {
    const { target, world } = await mountWithFavourites(['antitoxin', 'hidden', 'cordial']);
    await settle();
    await move(target, 'cordial', 'up');
    await settle();
    assert.deepEqual(world.favourites, ['cordial', 'hidden', 'antitoxin']);
  });

  it('offers the buttons only while the player order is shown and nothing narrows it', async () => {
    const { target, store } = await mountWithFavourites(['antitoxin', 'cordial']);
    await settle();
    const buttons = () => target.querySelectorAll(':scope .crafting-recipe-row-up').length;
    assert.equal(buttons(), 2);
    store.scope.setSearch('a');
    await settle();
    assert.equal(buttons(), 0, 'a search');
    store.scope.setSearch('');
    store.scope.setSort('name');
    await settle();
    assert.equal(buttons(), 0, 'another sort');
    store.scope.setSort('manual');
    store.scope.setReady('craftable');
    await settle();
    assert.equal(buttons(), 0, 'a ready tab');
  });

  it('groups through the shared list, folds a group, and moves nothing while grouped', async () => {
    const { target, store } = await mountWithFavourites(['dagger', 'antitoxin', 'barkskin']);
    await settle();
    const groups = () =>
      [...target.querySelectorAll(':scope [data-crafting-group]')].map(
        (node) => node.dataset.craftingGroup
      );
    await press(target, '[data-crafting-scope-sort]');
    const options = [...document.querySelectorAll('[data-crafting-arrange-group] input')];
    options.find((input) => input.value === 'readiness').click();
    await settle();
    assert.equal(store.scope.view.group, 'readiness');
    assert.deepEqual(groups(), ['readiness:craftable', 'readiness:almost', 'readiness:short']);
    assert.equal(target.querySelectorAll(':scope .crafting-recipe-row-up').length, 0);
    await press(target, '[data-crafting-group="readiness:craftable"] .fabricate-disclosure-head');
    assert.deepEqual(store.scope.folds, ['readiness:craftable']);
    assert.deepEqual(rows(target), ['barkskin', 'dagger']);
    store.scope.clear();
    await settle();
    assert.deepEqual(store.scope.folds, ['readiness:craftable'], 'Clear leaves the folds');
  });

  it('narrows by the ready tabs and the time filter, and starts the list over each time', async () => {
    const { target, store } = await mountWithFavourites(['antitoxin', 'barkskin', 'dagger']);
    await settle();
    const epoch = store.scope.epoch;
    await press(target, '[data-crafting-scope-ready="craftable"]');
    assert.deepEqual(rows(target), ['antitoxin']);
    assert.ok(store.scope.epoch > epoch, 'a tab starts the list over');
    await press(target, '[data-crafting-scope-ready="almost"]');
    assert.deepEqual(rows(target), ['barkskin']);
    await press(target, '[data-crafting-scope-ready="all"]');

    await press(target, '[data-crafting-scope-filters]');
    const tree = '[data-crafting-scope-panel] [data-crafting-category-tree]';
    assert.ok(Boolean(document.querySelector(tree)), 'by category, as a tree');
    await press(document, `${tree} [data-tree-table-row] .fabricate-tree-table-label`);
    assert.deepEqual(store.scope.view.categories, ['system-1/general'], 'a row press ticks it');
    await press(document, `${tree} [data-crafting-categories-clear]`);
    assert.deepEqual(store.scope.view.categories, []);
    const band = '[data-crafting-filter-trigger="time"]';
    await press(document, band);
    await press(document, '[data-crafting-filter-option="60"]');
    assert.deepEqual(rows(target), ['barkskin'], 'over half an hour, up to an hour');
    await press(document, '[data-crafting-filter-option="30"]');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin'], 'either band');
    const before = store.scope.epoch;
    store.scope.setSystem(null);
    assert.ok(store.scope.epoch > before, 'every filter starts it over');
    await press(document, '[data-crafting-scope-done]');
    assert.ok(!document.querySelector('[data-crafting-scope-panel]'), 'Done closes the panel');
  });

  it('leaves an unstarred row in place until the view changes, and Undo puts the list back', async (t) => {
    t.after(installKeyedI18n());
    const { target, world } = await mountWithFavourites(['antitoxin', 'barkskin']);
    await settle();
    await press(target, '[data-recipe-id="antitoxin"] .crafting-recipe-row-fav');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin'], 'kept where it stood');
    assert.ok(Boolean(rowOf(target, 'antitoxin').querySelector('[data-recipe-gone]')));
    const notice = target.querySelector(':scope [data-crafting-undo]');
    assert.ok(Boolean(notice), 'the change is announced');
    assert.ok(
      notice.textContent.includes(localized('FABRICATE.App.Crafting.Undo.FavouriteRemoved'))
    );
    assert.deepEqual(world.favourites, ['barkskin']);

    await press(target, '[data-crafting-undo] button');
    await settle();
    assert.deepEqual(world.favourites, ['antitoxin', 'barkskin'], 'the order comes back too');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin']);
    assert.ok(!rowOf(target, 'antitoxin').querySelector('[data-recipe-gone]'));
    await move(target, 'antitoxin', 'down');
    assert.deepEqual(rows(target), ['barkskin', 'antitoxin'], 'and it can be moved again');
  });

  it('marks a kept row as gone, with no status or New mark of its own', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWithFavourites(['cordial', 'barkskin'], {
      learned: { id: 'cordial', at: 100 },
    });
    await settle();
    const opener = () => rowOf(target, 'cordial').querySelector('.crafting-recipe-row-main');
    const NEW = 'FABRICATE.App.Crafting.Browser.NewRecipe';
    const GONE = 'FABRICATE.App.Crafting.Scope.Gone';
    assert.ok(mentions(opener().getAttribute('aria-label'), NEW), 'new before it leaves');
    await press(target, '[data-recipe-id="cordial"] .crafting-recipe-row-fav');
    const label = opener().getAttribute('aria-label');
    assert.deepEqual([mentions(label, GONE), mentions(label, NEW)], [true, false]);
    assert.ok(!rowOf(target, 'cordial').querySelector('[data-crafting-status]'));
    assert.ok(rowOf(target, 'cordial').classList.contains('is-muted'));
  });

  it('counts the whole list plainly, and states a narrowed one against it', async (t) => {
    t.after(installKeyedI18n());
    const { target, store } = await mountWithFavourites(['antitoxin', 'barkskin', 'cordial']);
    await settle();
    const count = () => target.querySelector(':scope [data-crafting-scope-count]').textContent;
    const OF = 'FABRICATE.App.Crafting.Browser.CountOf';
    assert.ok(!mentions(count(), OF));
    store.scope.setReady('almost');
    await settle();
    assert.ok(mentions(count(), OF));
  });

  it("offers no star or move on another player's character", async () => {
    const { target } = await mountWithFavourites(['antitoxin', 'barkskin'], { canEdit: false });
    await settle();
    const star = rowOf(target, 'antitoxin').querySelector('.crafting-recipe-row-fav');
    assert.ok(star.disabled || star.getAttribute('aria-disabled') === 'true');
    assert.ok(!target.querySelector(':scope .crafting-recipe-row-up'));
  });

  it('keeps a row unstarred from elsewhere, and the other rows keep their buttons', async () => {
    const { target, store } = await mountWithFavourites(['antitoxin', 'barkskin', 'cordial']);
    await settle();
    await store.toggleFavourite('barkskin');
    await settle();
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin', 'cordial']);
    const ups = (id) => rowOf(target, id).querySelectorAll('.crafting-recipe-row-up').length;
    assert.deepEqual([ups('antitoxin'), ups('barkskin'), ups('cordial')], [1, 0, 1]);

    await move(target, 'cordial', 'up');
    assert.deepEqual(rows(target), ['cordial', 'antitoxin'], 'a move drops the kept row');
  });

  it("does not carry a kept row into another character's favourites", async () => {
    const { target, store, world } = await mountWithFavourites(['antitoxin', 'barkskin']);
    await settle();
    await press(target, '[data-recipe-id="antitoxin"] .crafting-recipe-row-fav');
    assert.deepEqual(rows(target), ['antitoxin', 'barkskin']);
    world.actorId = 'actor-2';
    world.favourites = ['cordial'];
    await store.load();
    await settle();
    assert.deepEqual(rows(target), ['cordial']);
  });

  it('states where a moved row landed, in a polite live region', async (t) => {
    t.after(installKeyedI18n());
    const { target } = await mountWithFavourites(['antitoxin', 'barkskin', 'cordial']);
    await settle();
    const region = target.querySelector(':scope [data-crafting-scope-moved]');
    assert.equal(region.getAttribute('aria-live'), 'polite');
    assert.equal(region.textContent.trim(), '', 'silent until a move');
    await move(target, 'antitoxin', 'down');
    const first = region.textContent.trim();
    assert.ok(first.length > 0);
    await move(target, 'antitoxin', 'down');
    assert.ok(region.textContent.trim() !== first, 'each move is stated');
  });

  it('starts a fresh list when the view changes, dropping a kept row', async () => {
    const { target, store } = await mountWithFavourites(['antitoxin', 'barkskin']);
    await settle();
    await press(target, '[data-recipe-id="antitoxin"] .crafting-recipe-row-fav');
    assert.equal(rows(target).length, 2);
    store.scope.setReady('all');
    await settle();
    assert.deepEqual(rows(target), ['barkskin']);
  });

  it('sorts from its panel, which stays open until its button closes it', async () => {
    const { target, store } = await mountWithFavourites(['dagger', 'cordial', 'antitoxin']);
    await settle();
    await press(target, '[data-crafting-scope-sort]');
    const choices = [...document.querySelectorAll('[data-crafting-arrange-sort] input')];
    assert.equal(choices.length, 5);
    choices[1].click();
    await settle();
    assert.equal(store.scope.view.sort, 'name');
    assert.deepEqual(rows(target), ['antitoxin', 'cordial', 'dagger']);
    const panel = () => Boolean(document.querySelector('[data-crafting-arrange-panel]'));
    assert.ok(panel(), 'the panel stays open on a choice');
    await press(target, '[data-crafting-scope-sort]');
    assert.ok(!panel(), 'the button closes the panel');
  });

  it("tags each filter the panel holds, states each row's time, and removes a tag on its own", async () => {
    const { target, store } = await mountWithFavourites(['antitoxin', 'barkskin', 'dagger']);
    await settle();
    assert.equal(target.querySelectorAll(':scope [data-crafting-filter-tag]').length, 0);
    store.scope.setTimes(['30', '60']);
    await settle();
    const tags = () => [...target.querySelectorAll(':scope [data-crafting-filter-tag]')];
    assert.deepEqual(
      tags().map((chip) => chip.dataset.craftingFilterTag),
      ['time'],
      'neighbouring bands are one tag'
    );
    assert.equal(
      target.querySelectorAll(':scope [data-crafting-scope-list] [data-recipe-time]').length,
      rows(target).length,
      "a time filter puts each row's time on it"
    );
    tags()[0].querySelector('[data-chip-remove]').click();
    await settle();
    assert.deepEqual(store.scope.view.times, []);
    assert.equal(target.querySelectorAll(':scope [data-recipe-time]').length, 0);
  });

  it('says nothing matches with the narrowings that would bring recipes back', async () => {
    const { target, store } = await mountWithFavourites(['antitoxin', 'barkskin', 'dagger']);
    await settle();
    store.scope.setReady('craftable');
    store.scope.setSearch('dagger');
    await settle();
    assert.equal(rows(target).length, 0);
    const drops = [...target.querySelectorAll(':scope [data-empty-suggestion]')].map(
      (button) => button.dataset.emptySuggestion
    );
    assert.deepEqual(drops, ['search:', 'ready:'], 'each alone would list something');
    target.querySelector(':scope [data-empty-suggestion="ready:"]').click();
    await settle();
    assert.equal(store.scope.view.ready, 'all');
    assert.deepEqual(rows(target), ['dagger']);
    assert.ok(
      document.activeElement === target.querySelector(':scope [data-crafting-scope-count]'),
      'focus stays on the count after a suggestion row is pressed'
    );
    assert.equal(
      target.querySelectorAll(':scope [data-crafting-filter-tag="show"]').length,
      0,
      'the ready tab is a control, not a tag'
    );

    store.scope.setSearch('zzzz');
    await settle();
    target.querySelector(':scope [data-crafting-clear-everything]').click();
    await settle();
    assert.equal(store.scope.view.search, '');
    assert.equal(rows(target).length, 3);
  });

  it('draws the empty state with a way to the library', async () => {
    const { target, store } = await mountWithFavourites([]);
    await settle();
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-scope-empty]')));
    assert.equal(rows(target).length, 0);
    await press(target, '[data-crafting-scope-browse]');
    assert.equal(store.screen, 'library');
  });

  it('announces starring from the library and takes it back', async () => {
    const { target, store, world } = await mountWithFavourites([]);
    store.setScreen('library');
    await settle();
    await press(target, '[data-recipe-id="cordial"] .crafting-recipe-row-fav');
    assert.deepEqual(world.favourites, ['cordial']);
    assert.ok(Boolean(target.querySelector(':scope [data-crafting-undo]')));
    await press(target, '[data-crafting-undo] button');
    assert.deepEqual(world.favourites, [], 'Undo unstars it');
  });

  it("draws no notice when the character is not the player's to change", async () => {
    const { target, store } = await mountWithFavourites([], { canEdit: false });
    store.setScreen('library');
    await settle();
    await press(target, '[data-recipe-id="cordial"] .crafting-recipe-row-fav');
    assert.ok(!target.querySelector(':scope [data-crafting-undo]'));
  });
});
