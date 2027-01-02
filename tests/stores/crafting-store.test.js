// ratchet-exempt(file-size): the pinned public surface and each member's behaviour stay in one suite, the library filters among them
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

import {
  evaluatePreparedJournalCheck,
  withSpentAdditionalDice,
} from '../../src/systems/journalPreparedCheck.js';
import { executePublicCraft } from '../../src/systems/journalRunCommands.js';
import { openStartingRecipe } from '../../src/ui/svelte/apps/crafting/startingRecipe.js';
import { resolveProgressiveAward } from '../../src/utils/progressiveAward.js';
import { progressiveStageThresholds } from '../../src/utils/progressiveStageThresholds.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { CLAIM, press, wireRetainedClaim } from '../helpers/retainedClaimDialogWorld.js';
import { expectedMemberKinds, storeMemberKinds } from '../helpers/storeMemberKinds.js';

const keyed = createKeyedI18n({ fillSlots: true });
const DICE_REFUSAL = 'FABRICATE.Check.AdditionalDiceRefusal';
const DICE_SPENT = 'FABRICATE.App.RollPrompt.AdditionalDice.Spent';
const RECOVERY = 'FABRICATE.App.Journal.Recovery';
const REVERT = 'The order could not be saved.';

function makeServices(overrides = {}) {
  const calls = {
    listCraftingForActor: [],
    hydrateCraftingRecipe: [],
    craftRecipe: [],
    notify: [],
    toggleFavourite: [],
    toggleFavouriteOptions: [],
    favouriteWrites: { active: 0, most: 0 },
    evaluateSelectedSet: [],
  };
  // Stateful favourites fake so toggleFavourite round-trips like the real setting.
  let favourites = Array.isArray(overrides.favourites) ? [...overrides.favourites] : [];
  const services = {
    listCraftingForActor: async (opts) => {
      calls.listCraftingForActor.push(opts);
      return overrides.listing ?? { summaries: [] };
    },
    // The DETAIL phase seam. COUNTED, because the memo and its per-load wipe are
    // behaviour no returned value can show: a store that re-hydrated on every derive, or one that
    // never invalidated after a craft, answers the same object either way.
    hydrateCraftingRecipe: (opts = {}) => {
      calls.hydrateCraftingRecipe.push(opts);
      if (typeof overrides.hydrateCraftingRecipe === 'function') {
        return overrides.hydrateCraftingRecipe(opts);
      }
      return HYDRATED.get(opts.recipeId) ?? null;
    },
    craftRecipe:
      overrides.craftRecipe ??
      (async (opts) => {
        calls.craftRecipe.push(opts);
        return { success: true, results: [] };
      }),
    notify: (message) => calls.notify.push(message),
    craftErrorMessage: () => 'Crafting failed.',
    // Keyed copy: a key missing from `lang/en.json` stays raw, so it cannot pass as a localized sentence.
    localize: (key, data) => keyed.format(key, data),
    evaluateSelectedSet:
      overrides.evaluateSelectedSet ??
      ((opts) => {
        calls.evaluateSelectedSet.push(opts);
        return overrides.recomputedCraftability ?? null;
      }),
    getRecipeManager: () => overrides.recipeManager ?? null,
    getCraftingSourceActors: () => overrides.sourceActors ?? [],
    getSelectedCraftingActorId: () => overrides.actorId ?? 'actor-1',
    getCraftingComponentSourceIds: () => overrides.sourceIds ?? [],
    getFavouriteRecipeIds: (actorId) => [...(overrides.favouritesByActor?.[actorId] ?? favourites)],
    canEditFavouriteRecipes: () => overrides.canEditFavourites ?? true,
    toggleFavouriteRecipe: async (id, options) => {
      calls.toggleFavourite.push(id);
      calls.toggleFavouriteOptions.push(options);
      const writes = calls.favouriteWrites;
      writes.most = Math.max(writes.most, (writes.active += 1));
      await Promise.resolve();
      writes.active -= 1;
      if (overrides.refuseFavourite) return null;
      favourites = options?.favourite
        ? [...favourites, id]
        : favourites.filter((entry) => entry !== id);
      return [...favourites];
    },
  };
  return { services, calls };
}

/** The rich models the hydration seam answers with, keyed by recipe id. */
const HYDRATED = new Map();

/** A fixture model that is BOTH the browse summary and the hydrated detail for one recipe. */
function recipe(id, name, extra = {}) {
  const model = {
    id,
    name,
    ingredientSets: [{ id: `${id}-set`, craftability: {} }],
    defaultSetId: `${id}-set`,
    ...extra,
  };
  HYDRATED.set(id, model);
  return model;
}

/**
 * Loads `createCraftingStore` with its real import graph walked rather than restated, and returns it
 * alongside the compiler (the caller owns `compiler.cleanup()`).
 *
 * `loadWithClosure`, not `load` plus a hand list: an omission in such a list is reported as
 * `cancelled` with `fail 0` rather than as a failure.
 */
async function setupCraftingStoreCompiler(prefix) {
  const compiler = createSvelteModuleCompiler(prefix);
  const { createCraftingStore } = await compiler.loadWithClosure(
    'src/ui/svelte/stores/craftingStore.svelte.js'
  );
  return { compiler, createCraftingStore };
}

const CRAFTING_STORE_SHAPE = {
  getters: [
    'availableCategories',
    'availableSystems',
    'canEditFavourites',
    'categoryCounts',
    'categoryFolds',
    'categoryShape',
    'components',
    'componentPool',
    'categoryTicks',
    'craftInFlight',
    'error',
    'essenceScopeKey',
    'favouriteIds',
    'filterCount',
    'filterCounts',
    'filterSuggestions',
    'filtersActive',
    'lastRollResult',
    'libraryFilters',
    'listing',
    'loadedOnce',
    'loading',
    'openSlotId',
    'orderAnnouncement',
    'orderedProgressiveStages',
    'listEpoch',
    'progressiveOrders',
    'railSlots',
    'renderedRows',
    'search',
    'selectedCraftability',
    'selectedEssenceAllocation',
    'selectedIngredientOptions',
    'selectedIngredientSetId',
    'selectedRecipe',
    'selectedRecipeId',
    'selectedSet',
    'screen',
    'scope',
    'selectedSummary',
    'shoppingAggregate',
    'shoppingEntries',
    'slotAnnouncement',
    'stageOrderCustom',
    'systemFilter',
    'show',
    'timeBands',
    'visibleRecipes',
    'worldTimeTick',
  ],
  methods: [
    'addToShoppingList',
    'chooseIngredientOption',
    'chooseIngredientSet',
    'clearFilters',
    'clearShoppingList',
    'componentSuggestions',
    'craft',
    'filterByComponent',
    'findRecipesWith',
    'flushProgressiveOrder',
    'load',
    'namesComponent',
    'openLibrary',
    'openScreen',
    'openSlot',
    'pickForMe',
    'removeFromShoppingList',
    'reorderProgressiveStage',
    'resetStageOrder',
    'select',
    'setCategories',
    'setCategoryFolded',
    'setShoppingQuantity',
    'setEssenceAllocation',
    'setFilters',
    'setRenderedRows',
    'setScreen',
    'setSearch',
    'setShow',
    'setSystemFilter',
    'setTimeBands',
    'tickWorldTime',
    'toggleFavourite',
  ],
  // The favourites and collections controllers, the library's arrangement and By component's
  // ticks, which their pages drive directly.
  stores: ['arrangement', 'collections', 'componentPicks', 'favourites', 'libraryComponents'],
};

describe('craftingStore', () => {
  let compiler;
  let createCraftingStore;

  before(async () => {
    ({ compiler, createCraftingStore } = await setupCraftingStoreCompiler(
      'fabricate-crafting-store-'
    ));
  });

  after(() => {
    compiler.cleanup();
  });

  it('returns exactly the 88 public members the crafting view reads, each still a getter', () => {
    const store = createCraftingStore({ services: makeServices().services });
    const shape = expectedMemberKinds(CRAFTING_STORE_SHAPE);

    assert.deepEqual(Object.keys(store).sort(), Object.keys(shape));
    assert.deepEqual(storeMemberKinds(store), shape);
  });

  it('opens on the workshop, switches pages, and keeps the page per store', () => {
    const store = createCraftingStore({ services: makeServices().services });
    const other = createCraftingStore({ services: makeServices().services });
    assert.equal(store.screen, 'workshop');
    store.setScreen('shopping');
    flushSync();
    assert.equal(store.screen, 'shopping');
    assert.equal(other.screen, 'workshop', 'another window keeps its own page');
    store.setScreen('nowhere');
    assert.equal(store.screen, 'library', 'an unknown page is the library');
    for (const page of ['workshop', 'favourites', 'newly', 'search']) {
      store.setScreen(page);
      assert.equal(store.screen, page);
    }
  });

  it('starts a scope page over when a link opens it, with the typed search in its field', () => {
    const store = createCraftingStore({ services: makeServices().services });
    store.scope.setReady('craftable');
    store.openScreen('newly');
    assert.deepEqual(
      [store.screen, store.scope.view.ready, store.scope.view.sort],
      ['newly', 'all', 'recent']
    );

    store.openScreen('search', { search: 'pot' });
    assert.deepEqual(
      [store.screen, store.scope.view.search, store.scope.view.sort],
      ['search', 'pot', 'name']
    );

    store.openScreen('favourites');
    assert.deepEqual(
      [store.screen, store.scope.view.search, store.scope.view.sort],
      ['favourites', '', 'manual']
    );
  });

  it('keeps a scope page as it is when it is opened again or restored by setScreen', () => {
    const store = createCraftingStore({ services: makeServices().services });
    store.openScreen('newly');
    store.scope.setReady('almost');
    store.openScreen('newly');
    assert.equal(store.scope.view.ready, 'almost', 'the page it is on is not reset');
    store.setScreen('workshop');
    store.setScreen('newly');
    assert.equal(store.scope.view.ready, 'almost', 'Back restores the page as it was');
  });

  it('keeps one view per scope page, so Back finds each as it was left', () => {
    const store = createCraftingStore({ services: makeServices().services });
    store.openScreen('search', { search: 'pot' });
    store.openScreen('favourites');
    store.scope.setReady('craftable');
    store.openScreen('newly');
    store.scope.setSort('shortest');

    store.setScreen('favourites');
    assert.deepEqual([store.scope.view.ready, store.scope.view.search], ['craftable', '']);
    store.setScreen('search');
    assert.deepEqual([store.scope.view.search, store.scope.view.ready], ['pot', 'all']);
    store.setScreen('newly');
    assert.deepEqual([store.scope.view.sort, store.scope.view.search], ['shortest', '']);
  });

  it('starts every scope view over when the character changes, and not on a reload', async () => {
    const { services } = makeServices();
    let actorId = 'actor-1';
    services.getSelectedCraftingActorId = () => actorId;
    const store = createCraftingStore({ services });
    await store.load();
    store.openScreen('search', { search: 'pot' });
    store.openScreen('newly');
    store.scope.setReady('almost');
    await store.load(true);
    assert.equal(store.scope.view.ready, 'almost', 'the same character keeps their view');
    actorId = 'actor-2';
    await store.load(true);
    store.setScreen('search');
    assert.equal(store.scope.view.search, '');
    store.setScreen('newly');
    assert.deepEqual([store.scope.view.ready, store.scope.view.sort], ['all', 'recent']);
  });

  it('opens the library with only the system and Show ticks a link names', () => {
    const store = createCraftingStore({ services: makeServices().services });
    store.setSearch('old');
    store.setTimeBands(['30']);
    store.openLibrary({ systemId: 'sys-a', show: ['almost'] });
    assert.equal(store.screen, 'library');
    assert.deepEqual([store.search, store.show, store.timeBands], ['', ['almost'], []]);
    store.openLibrary();
    assert.deepEqual(store.show, []);
  });

  it('load fetches the listing with the current actor + source ids and sets loadedOnce', async () => {
    const listing = { summaries: [recipe('r1', 'Anvil')] };
    const { services, calls } = makeServices({ listing, actorId: 'hero', sourceIds: ['a1', 'a2'] });
    const store = createCraftingStore({ services });

    await store.load();
    flushSync();

    assert.equal(store.loadedOnce, true);
    assert.equal(store.loading, false);
    assert.equal(store.listing.summaries.length, 1);
    assert.deepEqual(calls.listCraftingForActor[0], {
      rememberedActorId: 'hero',
      componentSourceActorIds: ['a1', 'a2'],
    });
  });

  it('seeds the favourites and stage orders BEFORE loadedOnce flips', async () => {
    const listing = { summaries: [recipe('r1', 'Anvil')] };
    const { services } = makeServices({ listing, favourites: ['r1'] });
    const store = createCraftingStore({ services });
    // Reading `loadedOnce` inside the seams is the only way to see the order: seeding after the
    // flag pairs the new listing with the old seeds, and every assertion below still passes.
    const seenAtSeed = [];
    const favouriteIds = services.getFavouriteRecipeIds;
    services.getFavouriteRecipeIds = () => {
      seenAtSeed.push(store.loadedOnce);
      return favouriteIds();
    };
    services.getProgressiveResultOrder = () => {
      seenAtSeed.push(store.loadedOnce);
      return { 'recipe:r1': ['a', 'b'] };
    };

    await store.load();
    flushSync();

    assert.deepEqual(seenAtSeed, [false, false]);
    assert.deepEqual(store.favouriteIds, ['r1']);
    assert.deepEqual(store.progressiveOrders, { 'recipe:r1': ['a', 'b'] });
    assert.equal(store.loadedOnce, true);
  });

  it('records the error message and clears loading when the fetch throws', async () => {
    const { services } = makeServices();
    services.listCraftingForActor = async () => {
      throw new Error('boom');
    };
    const store = createCraftingStore({ services });

    await store.load();
    flushSync();

    assert.equal(store.error, 'boom');
    assert.equal(store.loading, false);
  });

  it('filters the visible list by search (case-insensitive) and starts the list over', async () => {
    const listing = {
      summaries: [
        recipe('r1', 'Iron Sword'),
        recipe('r2', 'Bronze Shield'),
        recipe('r3', 'Iron Dagger'),
      ],
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();
    store.setRenderedRows(120);
    const epoch = store.listEpoch;
    flushSync();

    store.setSearch('iron');
    flushSync();

    assert.ok(store.listEpoch > epoch, 'search starts the list over');
    assert.equal(store.renderedRows, 0, 'at its first batch');
    assert.deepEqual(
      store.visibleRecipes.map((entry) => entry.id),
      ['r3', 'r1'],
      'sorted A→Z by name, filtered to matches'
    );
  });

  it('holds every visible recipe for a long list, and keeps its window across a reload', async () => {
    const listing = {
      summaries: Array.from({ length: 2000 }, (_, index) =>
        recipe(`r${index}`, `Recipe ${String(index).padStart(4, '0')}`)
      ),
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();
    flushSync();
    assert.equal(store.visibleRecipes.length, 2000, 'the whole list, not a page of it');

    store.setRenderedRows(180);
    const epoch = store.listEpoch;
    await store.load(true);
    flushSync();
    assert.equal(store.listEpoch, epoch, 'a reload of the same listing does not start over');
    assert.equal(store.renderedRows, 180, 'and keeps the rows drawn');

    store.setRenderedRows(-4);
    assert.equal(store.renderedRows, 0, 'a count that is not positive reads as none');
    store.setSystemFilter('sys-1');
    assert.ok(store.listEpoch > epoch, 'a filter starts it over');
    const afterSystem = store.listEpoch;
    store.setShow(['almost']);
    store.setTimeBands(['0']);
    assert.equal(store.listEpoch, afterSystem + 2, 'and so does each several-ticks filter');
  });

  it('shows craftable or almost craftable recipes, narrowed to favourites, and starts the list over', async () => {
    const almost = { kind: 'component', almost: true };
    const listing = {
      summaries: [
        recipe('r1', 'Iron Sword', { browseStatus: 'available' }),
        recipe('r2', 'Bronze Shield', { browseStatus: 'missingMaterials', requirementGap: almost }),
        recipe('r3', 'Oak Bow', { browseStatus: 'missingMaterials' }),
        recipe('r4', 'Ash Staff', { browseStatus: 'available' }),
      ],
    };
    const { services } = makeServices({ listing, favourites: ['r2', 'r3'] });
    const store = createCraftingStore({ services });
    await store.load();
    const ids = () => store.visibleRecipes.map((entry) => entry.id);

    let epoch = store.listEpoch;
    store.setShow(['craftable']);
    flushSync();
    assert.ok(store.listEpoch > epoch, 'a Show tick starts the list over');
    assert.deepEqual(ids(), ['r4', 'r1']);
    assert.deepEqual(store.filterCounts.show, { craftable: 2, almost: 1, favourites: 0 });

    store.setShow(['almost', 'craftable', 'unknown']);
    flushSync();
    assert.deepEqual(store.show, ['craftable', 'almost'], 'ticks in order, unknown ones dropped');
    assert.deepEqual(ids(), ['r4', 'r2', 'r1'], 'the two readiness ticks show either');

    epoch = store.listEpoch;
    store.setShow(['craftable', 'almost', 'favourites']);
    flushSync();
    assert.ok(store.listEpoch > epoch);
    assert.deepEqual(ids(), ['r2'], 'Favourites narrows what the other ticks show');
    assert.equal(store.filtersActive, true);
  });

  it('bands recipes by their time to make, and Clear all restores everything', async () => {
    const listing = {
      summaries: [
        recipe('r1', 'Quick Tea', { durationMinutes: 0 }),
        recipe('r2', 'Slow Stew', { durationMinutes: 90 }),
        recipe('r3', 'Mystery', { durationMinutes: null }),
      ],
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();
    store.setSearch('s');
    const epoch = store.listEpoch;
    store.setTimeBands(['120', '0', 'bogus']);
    flushSync();
    assert.ok(store.listEpoch > epoch, 'a band starts the list over');
    assert.deepEqual(store.timeBands, ['0', '120']);
    assert.deepEqual(
      store.visibleRecipes.map((entry) => entry.id),
      ['r2'],
      'the search and the bands combine, and an unknown time falls in no band'
    );

    store.setRenderedRows(120);
    store.clearFilters();
    flushSync();
    assert.equal(store.renderedRows, 0, 'Clear all starts the list over');
    assert.equal(store.search, '');
    assert.deepEqual([store.show, store.timeBands, store.filtersActive], [[], [], false]);
    assert.equal(store.visibleRecipes.length, 3);
  });

  it('keeps the filters when the character changes, reading the new character’s favourites', async () => {
    let actorId = 'actor-1';
    const listing = { summaries: [recipe('r1', 'Iron Sword'), recipe('r2', 'Oak Bow')] };
    const { services } = makeServices({
      listing,
      favouritesByActor: { 'actor-1': ['r1'], 'actor-2': ['r2'] },
    });
    services.getSelectedCraftingActorId = () => actorId;
    const store = createCraftingStore({ services });
    await store.load();
    store.setShow(['favourites']);
    flushSync();
    assert.deepEqual(
      store.visibleRecipes.map((entry) => entry.id),
      ['r1']
    );

    actorId = 'actor-2';
    await store.load();
    flushSync();
    assert.deepEqual(
      store.show,
      ['favourites'],
      'the filters are the window’s, not the character’s'
    );
    assert.deepEqual(
      store.visibleRecipes.map((entry) => entry.id),
      ['r2']
    );
  });

  it('clears every filter for a starting recipe they hide', async () => {
    const listing = {
      summaries: [
        recipe('r1', 'Iron Sword', { browseStatus: 'available', durationMinutes: 0 }),
        recipe('r2', 'Oak Bow', { browseStatus: 'missingMaterials', durationMinutes: 600 }),
      ],
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();
    store.setShow(['craftable']);
    store.setTimeBands(['0']);
    flushSync();
    const start = openStartingRecipe(store, { recipeId: 'r2', summaries: listing.summaries });
    flushSync();
    assert.deepEqual(start, { recipeId: 'r2', index: 1 });
    assert.equal(store.filtersActive, false);
    assert.equal(store.selectedRecipeId, 'r2');
  });

  it('counts 2,000 recipes for every option in one quick pass', async () => {
    const listing = {
      summaries: Array.from({ length: 2000 }, (_, index) =>
        recipe(`r${index}`, `Recipe ${index}`, {
          systemId: `sys-${index % 4}`,
          systemName: `System ${index % 4}`,
          browseStatus: index % 3 === 0 ? 'available' : 'missingMaterials',
          durationMinutes: index % 600,
        })
      ),
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();
    const started = performance.now();
    store.setShow(['craftable']);
    store.setTimeBands(['30', '60']);
    flushSync();
    void store.visibleRecipes.length;
    const counts = store.filterCounts;
    const elapsed = performance.now() - started;
    assert.equal(counts.systems.all, store.visibleRecipes.length);
    assert.ok(elapsed < 250, `filtering and counting took ${Math.round(elapsed)}ms`);
  });

  it('filters the visible list by crafting system and exposes the system options', async () => {
    const listing = {
      summaries: [
        recipe('r1', 'Iron Sword', { systemId: 'sys-a', systemName: 'Smithing' }),
        recipe('r2', 'Bronze Shield', { systemId: 'sys-b', systemName: 'Armoury' }),
        recipe('r3', 'Oak Bow', { systemId: 'sys-a', systemName: 'Smithing' }),
      ],
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();
    flushSync();

    assert.deepEqual(
      store.availableSystems,
      [
        { id: 'sys-b', name: 'Armoury' },
        { id: 'sys-a', name: 'Smithing' },
      ],
      'de-duped system options sorted A→Z by name'
    );

    store.setSystemFilter('sys-a');
    flushSync();
    assert.deepEqual(
      store.visibleRecipes.map((entry) => entry.id),
      ['r1', 'r3'],
      'only the selected system remains'
    );

    store.setSystemFilter(null);
    flushSync();
    assert.equal(store.visibleRecipes.length, 3, 'clearing the system filter restores all');
  });

  it('composes the category filter (AND) with active search and system filters', async () => {
    const listing = {
      summaries: [
        recipe('r1', 'Iron Sword', {
          category: 'weapons',
          categoryLabel: 'Weapons',
          systemId: 'sys-a',
          systemName: 'Smithing',
        }),
        recipe('r2', 'Iron Dagger', {
          category: 'weapons',
          categoryLabel: 'Weapons',
          systemId: 'sys-b',
          systemName: 'Armoury',
        }),
        recipe('r3', 'Iron Shield', {
          category: 'armor',
          categoryLabel: 'Armor',
          systemId: 'sys-a',
          systemName: 'Smithing',
        }),
      ],
    };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();

    store.setSearch('iron');
    store.setSystemFilter('sys-a');
    store.setCategories(['sys-a/weapons']);
    flushSync();

    assert.deepEqual(
      store.visibleRecipes.map((entry) => entry.id),
      ['r1'],
      'category composes AND with the search AND system filter'
    );
  });

  it('toggles a recipe favourite through the services seam and updates the id list', async () => {
    const listing = { summaries: [recipe('r1', 'Iron Sword')] };
    const { services, calls } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();

    const pending = store.toggleFavourite('r1');
    flushSync();
    assert.deepEqual(store.favouriteIds, ['r1'], 'the list changes before the write lands');
    await pending;
    assert.deepEqual(store.favouriteIds, ['r1'], 'favourite persisted and reflected');
    assert.deepEqual(calls.toggleFavourite, ['r1']);
    assert.deepEqual(calls.toggleFavouriteOptions[0], { actorId: 'actor-1', favourite: true });

    await store.toggleFavourite('r1');
    flushSync();
    assert.deepEqual(store.favouriteIds, [], 'toggling again removes it');
    assert.equal(calls.toggleFavouriteOptions[1].favourite, false);
  });

  it('queues quick toggles in order, each naming the state it wants', async () => {
    const { services, calls } = makeServices({ listing: { summaries: [recipe('r1', 'Sword')] } });
    const store = createCraftingStore({ services });
    await store.load();
    const first = store.toggleFavourite('r1');
    const second = store.toggleFavourite('r1');
    await Promise.all([first, second]);
    assert.deepEqual(
      calls.toggleFavouriteOptions.map((options) => options.favourite),
      [true, false]
    );
    assert.deepEqual(store.favouriteIds, []);
    assert.equal(calls.favouriteWrites.most, 1, 'never two writes in flight');
  });

  it('restores the stored list and tells the player when the write is refused', async () => {
    const { services, calls } = makeServices({
      listing: { summaries: [recipe('r1', 'Sword')] },
      refuseFavourite: true,
    });
    const store = createCraftingStore({ services });
    await store.load();
    await store.toggleFavourite('r1');
    flushSync();
    assert.deepEqual(store.favouriteIds, []);
    assert.deepEqual(calls.notify, [
      keyed.format('FABRICATE.App.Crafting.Browser.FavouriteNotSaved'),
    ]);
  });

  it('does not toggle when the user may not change this character', async () => {
    const { services, calls } = makeServices({
      listing: { summaries: [recipe('r1', 'Sword')] },
      canEditFavourites: false,
    });
    const store = createCraftingStore({ services });
    await store.load();
    await store.toggleFavourite('r1');
    assert.equal(store.canEditFavourites, false);
    assert.deepEqual(calls.toggleFavourite, []);
    assert.deepEqual(store.favouriteIds, []);
  });

  it('reads the favourites of the character in the top bar, so they change with it', async () => {
    let actorId = 'actor-1';
    const { services } = makeServices({
      listing: { summaries: [recipe('r1', 'Sword')] },
      favouritesByActor: { 'actor-1': ['r1'], 'actor-2': [] },
    });
    services.getSelectedCraftingActorId = () => actorId;
    const store = createCraftingStore({ services });
    await store.load();
    assert.deepEqual(store.favouriteIds, ['r1']);
    actorId = 'actor-2';
    await store.load();
    assert.deepEqual(store.favouriteIds, []);
  });

  it('selects a recipe and resets the chosen ingredient set', async () => {
    const listing = { summaries: [recipe('r1', 'Sword'), recipe('r2', 'Shield')] };
    const { services } = makeServices({ listing });
    const store = createCraftingStore({ services });
    await store.load();

    store.select('r2');
    store.chooseIngredientSet('r2-set');
    flushSync();
    assert.equal(store.selectedRecipe.id, 'r2');
    assert.equal(store.selectedIngredientSetId, 'r2-set');

    store.select('r1');
    flushSync();
    assert.equal(store.selectedRecipe.id, 'r1', 'find-or-first resolves the new selection');
    assert.equal(store.selectedIngredientSetId, null, 'selecting resets the ingredient set');
    assert.equal(store.selectedSet.id, 'r1-set', 'selectedSet falls back to the default set');
  });

  it('aggregates the shopping list with Have / Need / Missing', async () => {
    const recipeManager = {
      getRecipe: (id) => ({ id, name: `Recipe ${id}` }),
      evaluateCraftability: () => ({
        ingredientStates: [
          { componentId: 'wood', description: 'Wood', need: 2, have: 1, satisfied: false },
        ],
        essenceStates: [],
        toolStates: [],
      }),
    };
    const { services } = makeServices({ recipeManager, sourceActors: [{ id: 'a1', items: [] }] });
    const store = createCraftingStore({ services });

    store.addToShoppingList('r1', 3);
    flushSync();

    const aggregate = store.shoppingAggregate;
    assert.equal(aggregate.totalRecipes, 1);
    assert.equal(aggregate.ingredients.length, 1);
    const wood = aggregate.ingredients[0];
    assert.equal(wood.totalNeed, 6, 'need x quantity');
    assert.equal(wood.have, 1);
    assert.equal(wood.missing, 5);
    assert.equal(wood.satisfied, false);
  });

  // Currency affordability is bound to the crafting ACTOR, so an aggregation that
  // supplies none reports every currency requirement as missing however rich the player is.
  function makeActorEchoingManager() {
    return {
      getRecipe: (id) => ({ id, name: `Recipe ${id}` }),
      evaluateShoppingRequirement: (_sources, _recipe, { craftingActor = null } = {}) => ({
        ingredientStates: [
          {
            componentId: 'toll',
            description: craftingActor ? `paid by ${craftingActor.id}` : 'no crafting actor',
            need: 1,
            have: 0,
            satisfied: false,
          },
        ],
        essenceStates: [],
        toolStates: [],
      }),
    };
  }

  it('aggregates the shopping list against the selected crafting actor, matched by id', async () => {
    // `getCraftingSourceActors` only unshifts the crafting actor when it is NOT already a
    // component source, so index 0 is the lender here — the commonest real arrangement,
    // and the one a positional read gets wrong.
    const { services } = makeServices({
      recipeManager: makeActorEchoingManager(),
      sourceActors: [
        { id: 'lender', items: [] },
        { id: 'hero', items: [] },
      ],
      actorId: 'hero',
    });
    const store = createCraftingStore({ services });

    store.addToShoppingList('r1', 1);
    flushSync();

    assert.equal(store.shoppingAggregate.ingredients[0].description, 'paid by hero');
  });

  it('supplies no crafting actor when the remembered selection is not among the sources', async () => {
    const { services } = makeServices({
      recipeManager: makeActorEchoingManager(),
      sourceActors: [{ id: 'lender', items: [] }],
      actorId: 'hero',
    });
    const store = createCraftingStore({ services });

    store.addToShoppingList('r1', 1);
    flushSync();

    assert.equal(
      store.shoppingAggregate.ingredients[0].description,
      'no crafting actor',
      'a stale remembered id resolves to null rather than to whichever actor is first'
    );
  });

  it('removes and clears shopping list entries', async () => {
    const { services } = makeServices();
    const store = createCraftingStore({ services });

    store.addToShoppingList('r1', 1);
    store.addToShoppingList('r1', 2);
    flushSync();
    assert.deepEqual(
      store.shoppingEntries,
      [{ recipeId: 'r1', quantity: 3 }],
      'bumps existing entry'
    );

    store.addToShoppingList('r2', 1);
    store.removeFromShoppingList('r1');
    flushSync();
    assert.deepEqual(store.shoppingEntries, [{ recipeId: 'r2', quantity: 1 }]);

    store.clearShoppingList();
    flushSync();
    assert.deepEqual(store.shoppingEntries, []);
  });

  it('sets a queued quantity, and drops the recipe at zero or less', async () => {
    const { services } = makeServices();
    const store = createCraftingStore({ services });

    store.addToShoppingList('r1', 1);
    store.addToShoppingList('r2', 1);
    store.setShoppingQuantity('r1', 5);
    store.setShoppingQuantity('missing', 4);
    flushSync();
    assert.deepEqual(store.shoppingEntries, [
      { recipeId: 'r1', quantity: 5 },
      { recipeId: 'r2', quantity: 1 },
    ]);

    store.setShoppingQuantity('r1', 0);
    for (const junk of [NaN, null, '', undefined]) store.setShoppingQuantity('r2', junk);
    flushSync();
    assert.deepEqual(store.shoppingEntries, [{ recipeId: 'r2', quantity: 1 }]);

    store.setShoppingQuantity('r2', 500);
    assert.equal(store.shoppingEntries[0].quantity, 99);
    store.addToShoppingList('r2', 1);
    assert.equal(store.shoppingEntries[0].quantity, 99, 'adding stops at the same most');
  });

  // The app re-loads when the active canvas station changes, and the Tool consult behind the
  // list answers differently; an unchanged queue must not keep a stale answer.
  it('re-evaluates the shopping list on every load pass', async () => {
    let stationActive = false;
    const recipeManager = {
      getRecipe: (id) => ({ id, name: `Recipe ${id}` }),
      evaluateShoppingRequirement: () => ({
        ingredientStates: [],
        essenceStates: [],
        toolStates: [{ componentId: 'anvil', name: 'Anvil', available: stationActive }],
      }),
    };
    const { services } = makeServices({ recipeManager, sourceActors: [{ id: 'a1', items: [] }] });
    const store = createCraftingStore({ services });
    store.addToShoppingList('r1', 1);
    flushSync();
    assert.equal(store.shoppingAggregate.tools[0].available, false);

    stationActive = true;
    await store.load(true);
    flushSync();
    assert.equal(store.shoppingAggregate.tools[0].available, true);
  });

  it('craft guards against re-entrancy while a craft is in flight', async () => {
    let resolveCraft;
    const craftRecipe = () => new Promise((res) => (resolveCraft = res));
    const { services } = makeServices({ craftRecipe });
    const store = createCraftingStore({ services });

    const first = store.craft({ id: 'r1' });
    flushSync();
    assert.equal(store.craftInFlight, true);

    const blocked = await store.craft({ id: 'r1' });
    assert.equal(blocked, null, 'a second craft is blocked while one is in flight');

    resolveCraft({ success: true, results: [] });
    await first;
    flushSync();
    assert.equal(store.craftInFlight, false);
  });

  it('notifies and does not refresh the listing on a failed craft', async () => {
    const craftRecipe = async () => ({ success: false, message: 'Missing materials' });
    const { services, calls } = makeServices({ craftRecipe });
    const store = createCraftingStore({ services });

    const result = await store.craft({ id: 'r1' });
    flushSync();

    assert.equal(result.success, false);
    assert.deepEqual(calls.notify, ['Missing materials']);
    assert.equal(calls.listCraftingForActor.length, 0, 'failed craft does not refetch');
  });

  // ── The versioned-run authority refuses with `{success:false, reason}` and NO `message`,
  // so `notify(result.message)` would display the literal "undefined".
  it('words a reason-only authority refusal instead of notifying undefined', async () => {
    const craftRecipe = async () => ({ success: false, reason: 'ledger-missing' });
    const { services, calls } = makeServices({ craftRecipe });
    const store = createCraftingStore({ services });

    const result = await store.craft({ id: 'r1' });
    flushSync();

    assert.equal(result.success, false);
    assert.equal(calls.notify.length, 1, 'a refused craft raises exactly one notification');
    assert.equal(calls.notify[0], rendered('FABRICATE.App.Journal.Actions.LedgerMissing'));
    assert.equal(calls.listCraftingForActor.length, 0, 'a refused craft does not refetch');
  });

  it('falls back to the generic craft error when a failure carries neither message nor reason', async () => {
    const craftRecipe = async () => ({ success: false });
    const { services, calls } = makeServices({ craftRecipe });
    const store = createCraftingStore({ services });

    await store.craft({ id: 'r1' });
    flushSync();

    assert.deepEqual(calls.notify, ['Crafting failed.']);
  });

  it('never passes a non-string to notify, whatever shape the failure has', async () => {
    const shapes = [
      { success: false },
      { success: false, message: undefined },
      { success: false, message: null },
      { success: false, message: 42 },
      { success: false, message: '   ' },
      { success: false, reason: 'command-timeout' },
      { success: false, reason: 'a-reason-nobody-mapped' },
      { success: false, reason: 7, message: {} },
    ];
    for (const shape of shapes) {
      const { services, calls } = makeServices({ craftRecipe: async () => shape });
      const store = createCraftingStore({ services });
      await store.craft({ id: 'r1' });
      flushSync();
      const label = JSON.stringify(shape);
      assert.equal(calls.notify.length, 1, `one notification for ${label}`);
      assert.equal(typeof calls.notify[0], 'string', `a string for ${label}`);
      assert.notEqual(calls.notify[0], 'undefined', `never the text "undefined" for ${label}`);
      assert.notEqual(calls.notify[0].trim(), '', `never blank for ${label}`);
    }
  });

  it('surfaces a thrown craftRecipe as a notification and clears craftInFlight', async () => {
    const craftRecipe = async () => {
      throw new Error('macro exploded');
    };
    const { services, calls } = makeServices({ craftRecipe });
    const store = createCraftingStore({ services });
    await store.load();
    const loadsAfterInitial = calls.listCraftingForActor.length;

    const result = await store.craft({ id: 'r1' });
    flushSync();

    assert.equal(result.success, false, 'a thrown craft resolves to a failure result');
    assert.deepEqual(
      calls.notify,
      ['Crafting failed.'],
      'the generic craft-error message is notified'
    );
    assert.equal(store.craftInFlight, false, 'a thrown craft never leaves craftInFlight stuck');
    assert.equal(
      calls.listCraftingForActor.length,
      loadsAfterInitial,
      'a thrown craft does not refresh the listing'
    );
  });

  // A failed CHECK is an OUTCOME, not a refusal. The chat card reports "Crafting Failed · ROLL 4 ·
  // CONSUMED ON FAILURE: Sand, Mason's Tools", so the toast must not say "Something went wrong
  // while crafting."
  describe('a resolved failed check', () => {
    // The shape `executePublicCraft` -> `executeCommand` -> `serializedOperationResult`
    // returns for a versioned stage whose check failed. Verbatim: no `message`, no `reason`.
    const VERSIONED_FAILED = Object.freeze({
      success: false,
      runId: 'run-1',
      status: 'failed',
      runRevision: 3,
      reason: null,
      message: null,
      disposition: 'failed',
      waiting: false,
      terminal: true,
      createdResultUuids: [],
    });

    it('tells the truth about the versioned shape instead of the generic error', async () => {
      const { services, calls } = makeServices({ craftRecipe: async () => VERSIONED_FAILED });
      const store = createCraftingStore({ services });

      await store.craft({ id: 'r1' });
      flushSync();

      assert.deepEqual(calls.notify, [rendered('FABRICATE.App.Crafting.Notify.CheckFailed')]);
      assert.notEqual(
        calls.notify[0],
        rendered('FABRICATE.App.Crafting.Notify.CraftFailed'),
        'never the generic craft error'
      );
    });

    it('refreshes the listing, because a failed check may have spent materials', async () => {
      const { services, calls } = makeServices({ craftRecipe: async () => VERSIONED_FAILED });
      const store = createCraftingStore({ services });
      await store.load();
      const loadsAfterInitial = calls.listCraftingForActor.length;

      await store.craft({ id: 'r1' });
      flushSync();

      assert.equal(
        calls.listCraftingForActor.length,
        loadsAfterInitial + 1,
        'the inventory and craftability on screen are stale until this reload'
      );
    });

    it('records the outcome so the run summary can show it', async () => {
      const { services } = makeServices({ craftRecipe: async () => VERSIONED_FAILED });
      const store = createCraftingStore({ services });

      await store.craft({ id: 'r1' });
      flushSync();

      const recorded = store.lastRollResult.r1;
      assert.ok(Boolean(recorded), 'a failed check has an outcome the UI can render');
      assert.equal(recorded.success, false, 'RollResultBox paints it as the failure tone');
      assert.equal(
        recorded.message,
        rendered('FABRICATE.App.Crafting.Notify.CheckFailed'),
        'and the box states the same sentence the toast did'
      );
    });

    it('carries the legacy shape, whose own message is already truthful', async () => {
      // `CraftingEngine.craft`'s legacy failure return, with an awarded failure result:
      // `{ success:false, results, message, disposition:'produced-on-failure' }`.
      const legacy = {
        success: false,
        results: [{ name: 'Slag' }],
        message: 'Check failed: roll too low',
        disposition: 'produced-on-failure',
      };
      const { services, calls } = makeServices({ craftRecipe: async () => legacy });
      const store = createCraftingStore({ services });
      await store.load();
      const loadsAfterInitial = calls.listCraftingForActor.length;

      await store.craft({ id: 'r1' });
      flushSync();

      assert.deepEqual(calls.notify, [rendered('FABRICATE.App.Crafting.Notify.CheckFailed')]);
      assert.equal(
        calls.listCraftingForActor.length,
        loadsAfterInitial + 1,
        'a legacy failure that AWARDED items must refresh the listing too'
      );
      assert.equal(store.lastRollResult.r1.success, false);
    });

    it('leaves a genuine authority refusal wording and blocking exactly as it was', async () => {
      const { services, calls } = makeServices({
        craftRecipe: async () => ({ success: false, reason: 'claim-held', status: 'failed' }),
      });
      const store = createCraftingStore({ services });

      await store.craft({ id: 'r1' });
      flushSync();

      assert.deepEqual(calls.notify, [rendered('FABRICATE.App.Journal.Actions.ClaimHeld')]);
      assert.equal(calls.listCraftingForActor.length, 0, 'a refusal still does not refetch');
      assert.equal(store.lastRollResult.r1, undefined, 'and records no outcome');
    });

    it('never passes a non-string to notify on either failed-check shape', async () => {
      for (const shape of [
        VERSIONED_FAILED,
        { success: false, disposition: 'failed' },
        { success: false, disposition: 'produced-on-failure', message: 42 },
        { success: false, disposition: 'produced-on-failure', message: null },
      ]) {
        const { services, calls } = makeServices({ craftRecipe: async () => shape });
        const store = createCraftingStore({ services });
        await store.craft({ id: 'r1' });
        flushSync();
        const label = JSON.stringify(shape);
        assert.equal(calls.notify.length, 1, `one notification for ${label}`);
        assert.equal(typeof calls.notify[0], 'string', `a string for ${label}`);
        assert.notEqual(calls.notify[0], 'undefined', `never the text "undefined" for ${label}`);
        assert.equal(
          typeof store.lastRollResult.r1.message,
          'string',
          `a string message for ${label}`
        );
      }
    });
  });

  it('on success records the roll result and refreshes', async () => {
    const { services, calls } = makeServices();
    const store = createCraftingStore({ services });
    await store.load();
    const loadsAfterInitial = calls.listCraftingForActor.length;

    const result = await store.craft({ id: 'r1' });
    flushSync();

    assert.equal(result.success, true);
    assert.ok(store.lastRollResult.r1, 'roll result stored per recipe');
    assert.equal(
      calls.listCraftingForActor.length,
      loadsAfterInitial + 1,
      'a successful craft quietly refreshes the listing'
    );
  });

  it('tickWorldTime bumps the world-time tick', () => {
    const { services } = makeServices();
    const store = createCraftingStore({ services });

    assert.equal(store.worldTimeTick, 0);
    store.tickWorldTime();
    flushSync();
    assert.equal(store.worldTimeTick, 1);
  });

  // ── Per-group ingredient option overrides ──────────────────────
  function optionListing() {
    return {
      summaries: [
        recipe('r1', 'Potion', {
          ingredientSets: [{ id: 'r1-set', craftability: { canCraft: true, marker: 'baked' } }],
        }),
      ],
    };
  }

  it('chooseIngredientOption recomputes selectedCraftability through evaluateSelectedSet', async () => {
    const { services, calls } = makeServices({
      listing: optionListing(),
      actorId: 'hero',
      sourceIds: ['a1'],
      recomputedCraftability: { canCraft: false, marker: 'recomputed' },
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    assert.equal(store.selectedCraftability.marker, 'baked', 'no override → baked craftability');
    assert.equal(calls.evaluateSelectedSet.length, 0, 'no recompute without an override');

    store.chooseIngredientOption('g1', { optionIndex: 1 });
    flushSync();

    assert.equal(
      store.selectedCraftability.marker,
      'recomputed',
      'override → recomputed craftability'
    );
    assert.deepEqual(calls.evaluateSelectedSet.at(-1), {
      recipeId: 'r1',
      setId: 'r1-set',
      optionOverrides: { g1: { optionIndex: 1, heldItemId: null } },
      // The re-evaluate is scoped and carries the essence funding. A NULL allocation and a null
      // step id mean no funding and no step (the facade treats both as absent).
      essenceAllocation: null,
      stepId: null,
      actorId: 'hero',
      componentSourceActorIds: ['a1'],
    });
  });

  it('selecting a recipe resets the option overrides back to the default', async () => {
    const { services } = makeServices({
      listing: optionListing(),
      recomputedCraftability: { marker: 'recomputed' },
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    store.chooseIngredientOption('g1', { optionIndex: 1 });
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, { g1: { optionIndex: 1, heldItemId: null } });

    store.select('r1');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, {}, 'select() clears overrides');
    assert.equal(store.selectedCraftability.marker, 'baked', 'back to the baked craftability');
  });

  it('chooseIngredientSet keeps the overrides when the set in force is chosen again', async () => {
    const { services } = makeServices({ listing: optionListing() });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    store.chooseIngredientOption('g1', { optionIndex: 1 });
    flushSync();

    store.chooseIngredientSet('r1-set');
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, { g1: { optionIndex: 1, heldItemId: null } });
  });

  it('threads the option overrides into the craft call', async () => {
    const { services, calls } = makeServices({ listing: optionListing() });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    store.chooseIngredientOption('g1', { optionIndex: 2, heldItemId: 'held-x' });
    flushSync();

    await store.craft(store.selectedRecipe);
    assert.deepEqual(calls.craftRecipe.at(-1).ingredientOptionOverrides, {
      g1: { optionIndex: 2, heldItemId: 'held-x' },
    });
  });

  it('chooseIngredientOption with a null optionIndex clears that group override', async () => {
    const { services } = makeServices({
      listing: optionListing(),
      recomputedCraftability: { marker: 'recomputed' },
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    store.chooseIngredientOption('g1', { optionIndex: 1 });
    flushSync();
    assert.equal(store.selectedCraftability.marker, 'recomputed');

    store.chooseIngredientOption('g1', { optionIndex: null });
    flushSync();
    assert.deepEqual(store.selectedIngredientOptions, {});
    assert.equal(
      store.selectedCraftability.marker,
      'baked',
      'clearing the last override restores baked'
    );
  });

  // Progressive stage order. The ordering COMPOSITION lives here, not in the mounted
  // component: craftingStore is in neither harness list, so a mounted ProgressiveBody test can only
  // prove presentation-given-props and cannot reach this at all.

  const STAGES = [
    { id: 's1', name: 'Rough', difficulty: 2, threshold: 2 },
    { id: 's2', name: 'Fine', difficulty: 3, threshold: 5 },
    { id: 's3', name: 'Master', difficulty: 4, threshold: 9 },
  ];

  function orderListing(extra = {}) {
    return {
      summaries: [
        recipe('r1', 'Blade', {
          progressiveStages: STAGES,
          allowPlayerResultReorder: true,
          ...extra,
        }),
      ],
    };
  }

  function makeOrderServices({ stored = {}, setImpl, ...rest } = {}) {
    const writes = [];
    const { services, calls } = makeServices({ listing: orderListing(), ...rest });
    services.getProgressiveResultOrder = () => ({ ...stored });
    services.setProgressiveResultOrder = async (key, order) => {
      writes.push({ key, order });
      if (setImpl) return setImpl(key, order);
      return {};
    };
    services.progressiveOrderRevertMessage = () => REVERT;
    return { services, calls, writes };
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pinnedRecipe = () => ({
    summaries: [
      recipe('r1', 'Blade', { progressiveStages: STAGES, allowPlayerResultReorder: false }),
    ],
  });

  it('seeds the stored orders on load and applies them to the selected recipe', async () => {
    const { services } = makeOrderServices({ stored: { 'recipe:r1': ['s3', 's1'] } });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s3', 's1', 's2'],
      'ranked first, the rest tail-appended in authored order'
    );
  });

  it('an unordered recipe keeps the authored order', async () => {
    const { services } = makeOrderServices();
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s1', 's2', 's3']
    );
  });

  it('allowPlayerResultReorder false IGNORES a stored order', async () => {
    const { services } = makeOrderServices({ stored: { 'recipe:r1': ['s3', 's2', 's1'] } });
    services.listCraftingForActor = async () => pinnedRecipe();
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s1', 's2', 's3']
    );
  });

  it('reorderProgressiveStage moves a stage optimistically and leaves the sentence to the list', async () => {
    const { services } = makeOrderServices();
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    flushSync();

    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s3', 's1', 's2'],
      'the row moves immediately, before the write resolves'
    );
    assert.equal(store.orderAnnouncement, '', 'the list speaks its own move');
    assert.deepEqual(store.progressiveOrders['recipe:r1'], ['s3', 's1', 's2'], 'stored as IDS');
    await store.flushProgressiveOrder();
  });

  it('reorderProgressiveStage is a no-op when the GM has pinned the order', async () => {
    const { services, writes } = makeOrderServices();
    services.listCraftingForActor = async () => pinnedRecipe();
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    flushSync();
    await store.flushProgressiveOrder();

    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s1', 's2', 's3']
    );
    assert.equal(writes.length, 0, 'and nothing is written');
  });

  it('DEBOUNCE — N intermediate moves commit ONCE on settle', async () => {
    // Every commit is a replicated document write under `scope: user`; a drag emits a
    // move per hovered row. Mutation: await the write per move instead of debouncing.
    const { services, writes } = makeOrderServices();
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 1);
    store.reorderProgressiveStage(1, 0);
    store.reorderProgressiveStage(0, 1);
    flushSync();
    assert.equal(writes.length, 0, 'nothing is written mid-drag');

    await sleep(600);
    assert.equal(writes.length, 1, 'exactly one write on settle');
    assert.equal(writes[0].key, 'recipe:r1');
  });

  it('flushProgressiveOrder commits immediately (drop/settle) without waiting', async () => {
    const { services, writes } = makeOrderServices();
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    await store.flushProgressiveOrder();

    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].order, ['s3', 's1', 's2']);
  });

  it('commits the moved order under the recipe selected when the debounce was ARMED', async () => {
    // The key is fixed when the debounce is armed, not re-derived at flush: a recipe selection
    // inside the 400 ms window must not write the moved order under the NEWLY selected recipe's
    // key, which on reload would show as recipe B rendering recipe A's order.
    const { services, writes } = makeOrderServices();
    services.listCraftingForActor = async () => ({
      summaries: [
        recipe('ordered-a', 'Blade', { progressiveStages: STAGES, allowPlayerResultReorder: true }),
        recipe('ordered-b', 'Shield', {
          progressiveStages: STAGES,
          allowPlayerResultReorder: true,
        }),
      ],
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('ordered-a');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    flushSync();
    store.select('ordered-b');
    flushSync();

    // Asserted BEFORE the flush: a run whose real 400 ms debounce had already fired would pass
    // vacuously through the flush's nothing-pending early return.
    assert.equal(writes.length, 0, 'the debounce had not fired');
    assert.deepEqual(await store.flushProgressiveOrder(), { ok: true }, 'and it reports the write');

    assert.deepEqual(writes, [{ key: 'recipe:ordered-a', order: ['s3', 's1', 's2'] }]);
  });

  it('a REJECTED write reverts the rows AND announces the revert', async () => {
    // The failure this pins: with an optimistic write the row has already moved and the live region
    // has already announced the new position.
    const { services } = makeOrderServices({
      stored: { 'recipe:r1': ['s2', 's1', 's3'] },
      setImpl: () => {
        throw new Error('setting rejected');
      },
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s2', 's1', 's3']
    );

    store.reorderProgressiveStage(2, 0);
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s3', 's2', 's1'],
      'optimistic: the row moved'
    );

    await store.flushProgressiveOrder();
    flushSync();

    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s2', 's1', 's3'],
      'reverted to the last PERSISTED order'
    );
    assert.equal(
      store.orderAnnouncement,
      REVERT,
      'and the revert is announced through the SAME live region the move used'
    );
  });

  it('a move between two rejected writes clears the revert, so the second is spoken', async () => {
    const { services } = makeOrderServices({
      setImpl: () => Promise.reject(new Error('setting rejected')),
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    await store.flushProgressiveOrder();
    assert.equal(store.orderAnnouncement, REVERT, 'the first rejection announces the revert');

    store.reorderProgressiveStage(2, 0);
    assert.equal(store.orderAnnouncement, '', 'the next move clears it');

    await store.flushProgressiveOrder();
    assert.equal(store.orderAnnouncement, REVERT, 'so the second rejection is a new sentence');
  });

  it('a rejected FIRST-EVER write drops the key rather than stranding it', async () => {
    const { services } = makeOrderServices({
      setImpl: () => {
        throw new Error('setting rejected');
      },
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    await store.flushProgressiveOrder();
    flushSync();

    assert.equal(store.progressiveOrders['recipe:r1'], undefined, 'no phantom stored order');
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s1', 's2', 's3']
    );
  });

  it('a SUCCESSFUL write becomes the new revert target', async () => {
    let fail = false;
    const { services } = makeOrderServices({
      setImpl: () => {
        if (fail) throw new Error('rejected');
        return {};
      },
    });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    store.reorderProgressiveStage(2, 0);
    await store.flushProgressiveOrder();
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s3', 's1', 's2']
    );

    fail = true;
    store.reorderProgressiveStage(2, 0);
    await store.flushProgressiveOrder();
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s3', 's1', 's2'],
      'reverts to the first (successfully persisted) order, not the authored one'
    );
  });

  // Thresholds are POSITIONAL, so a reorder must recompute them. The threshold is a CUMULATIVE
  // property of a stage's POSITION in the list the roll is spent down — not an intrinsic property
  // of the stage.

  const COST_OF = (stage) => stage.difficulty ?? NaN;

  /** Authored stages with builder-equivalent thresholds baked in authored order. */
  function bakedStages(difficulties, awardMode) {
    const authored = difficulties.map((difficulty, i) => ({
      id: `s${i + 1}`,
      name: `Stage ${i + 1}`,
      difficulty,
    }));
    const thresholds = progressiveStageThresholds({
      results: authored,
      costFor: COST_OF,
      awardMode,
    });
    return authored.map((stage, i) => ({ ...stage, threshold: thresholds[i] }));
  }

  function thresholdStore(difficulties, awardMode, stored) {
    const stages = bakedStages(difficulties, awardMode);
    const { services } = makeServices({});
    services.listCraftingForActor = async () => ({
      summaries: [
        recipe('r1', 'Blade', {
          progressiveStages: stages,
          allowPlayerResultReorder: true,
          progressiveAwardMode: awardMode,
        }),
      ],
    });
    services.getProgressiveResultOrder = () => ({ 'recipe:r1': [...stored] });
    services.setProgressiveResultOrder = async () => ({});
    return createCraftingStore({ services });
  }

  for (const awardMode of ['equal', 'exceed', 'partial']) {
    it(`COMPOSED (${awardMode}): thresholds are recomputed for the PLAYER'S order, not the authored one`, async () => {
      // The store's stages are rendered verbatim (ProgressiveStageRow emits
      // `data-progressive-stage-threshold={stage.threshold}` with no arithmetic of its
      // own), so a correct store here is a correct badge there.
      const store = thresholdStore([5, 3, 4], awardMode, ['s2', 's3', 's1']);
      await store.load();
      store.select('r1');
      flushSync();

      const ordered = store.orderedProgressiveStages;
      assert.deepEqual(
        ordered.map((stage) => stage.id),
        ['s2', 's3', 's1'],
        'precondition: the player order applied'
      );

      const expected = progressiveStageThresholds({
        results: ordered,
        costFor: COST_OF,
        awardMode,
      });
      assert.deepEqual(
        ordered.map((stage) => stage.threshold),
        expected,
        `${awardMode}: each threshold reflects the stage's NEW position`
      );
    });
  }

  it('COMPOSED: the reordered thresholds are non-decreasing down the list', async () => {
    // The invariant the defect broke most visibly: budget is spent top-down, so a lower
    // row can never be reached at a LOWER threshold than the row above it.
    const store = thresholdStore([5, 3, 4], 'equal', ['s2', 's3', 's1']);
    await store.load();
    store.select('r1');
    flushSync();

    const thresholds = store.orderedProgressiveStages.map((stage) => stage.threshold);
    for (let i = 1; i < thresholds.length; i++) {
      assert.ok(
        thresholds[i] >= thresholds[i - 1],
        `row ${i + 1} (>=${thresholds[i]}) must not be reached before row ${i} (>=${thresholds[i - 1]})`
      );
    }
  });

  it('COMPOSED: the displayed threshold agrees with the award loop at every budget', async () => {
    // The spec requirement in ui-crafting-app §Progressive Stage List, asserted through the
    // real composition rather than against the helper in isolation.
    const store = thresholdStore([5, 3, 4], 'equal', ['s2', 's3', 's1']);
    await store.load();
    store.select('r1');
    flushSync();

    const ordered = store.orderedProgressiveStages;
    for (let budget = 0; budget <= 20; budget++) {
      const { awarded } = resolveProgressiveAward({
        results: ordered,
        initialRemaining: budget,
        costFor: COST_OF,
        awardMode: 'equal',
        invalidCost: 'skip',
      });
      const claimed = ordered.filter(
        (stage) => stage.threshold !== null && budget >= stage.threshold
      );
      assert.deepEqual(
        claimed.map((stage) => stage.id),
        awarded.map((stage) => stage.id),
        `budget ${budget}: the badge must claim exactly what the loop awards`
      );
    }
  });

  it('COMPOSED: an unreachable stage keeps a null threshold after a reorder', async () => {
    // difficulty null -> costFor NaN -> the award loop skips it -> reached at NO budget,
    // so the badge must stay omitted rather than acquire a number from its new position.
    const stages = [
      { id: 's1', name: 'One', difficulty: 2, threshold: 2 },
      { id: 's2', name: 'Broken', difficulty: null, threshold: null },
      { id: 's3', name: 'Three', difficulty: 3, threshold: 5 },
    ];
    const { services } = makeServices({});
    services.listCraftingForActor = async () => ({
      summaries: [
        recipe('r1', 'Blade', {
          progressiveStages: stages,
          allowPlayerResultReorder: true,
          progressiveAwardMode: 'equal',
        }),
      ],
    });
    services.getProgressiveResultOrder = () => ({ 'recipe:r1': ['s2', 's3', 's1'] });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    const ordered = store.orderedProgressiveStages;
    assert.deepEqual(
      ordered.map((s) => s.id),
      ['s2', 's3', 's1']
    );
    assert.equal(ordered[0].threshold, null, 'the skipped stage still has no threshold');
    assert.deepEqual(
      ordered.map((stage) => stage.threshold),
      [null, 3, 5],
      'and it consumes no budget, so the stages after it are unaffected by its position'
    );
  });

  it('COMPOSED: a GM-pinned order leaves the authored thresholds untouched', async () => {
    const stages = bakedStages([5, 3, 4], 'equal');
    const { services } = makeServices({});
    services.listCraftingForActor = async () => ({
      summaries: [
        recipe('r1', 'Blade', {
          progressiveStages: stages,
          allowPlayerResultReorder: false,
          progressiveAwardMode: 'equal',
        }),
      ],
    });
    services.getProgressiveResultOrder = () => ({ 'recipe:r1': ['s2', 's3', 's1'] });
    const store = createCraftingStore({ services });
    await store.load();
    store.select('r1');
    flushSync();

    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.threshold),
      [5, 8, 12],
      'no reorder, so the builder-baked authored thresholds stand'
    );
  });

  it('COMPOSED: a live reorder recomputes the thresholds immediately', async () => {
    const store = thresholdStore([5, 3, 4], 'equal', []);
    await store.load();
    store.select('r1');
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.threshold),
      [5, 8, 12],
      'authored order first'
    );

    // Move the LAST stage (difficulty 4) to the top.
    store.reorderProgressiveStage(2, 0);
    flushSync();

    const ordered = store.orderedProgressiveStages;
    assert.deepEqual(
      ordered.map((stage) => stage.id),
      ['s3', 's1', 's2']
    );
    assert.deepEqual(
      ordered.map((stage) => stage.threshold),
      [4, 9, 12],
      'the moved stage is now reached first, at its own difficulty'
    );
    await store.flushProgressiveOrder();
  });
});

// The detail-hydration mechanism

describe('craftingStore detail hydration', () => {
  let compiler;
  let createCraftingStore;

  before(async () => {
    ({ compiler, createCraftingStore } = await setupCraftingStoreCompiler(
      'fabricate-crafting-store-hydration-'
    ));
  });

  after(() => {
    compiler.cleanup();
  });

  /** Two rows, so a filter can move which one the no-selection fallback lands on. */
  function twoRowListing() {
    return {
      summaries: [recipe('r1', 'Anvil'), recipe('r2', 'Bellows')],
    };
  }

  it('hydrates a selection ONCE however many times the model is re-derived', async () => {
    const { services, calls } = makeServices({ listing: twoRowListing() });
    const store = createCraftingStore({ services });
    await store.load();

    store.select('r1');
    flushSync();
    assert.equal(store.selectedRecipe?.id, 'r1');

    // Re-derive the same selection repeatedly.
    store.setSearch('');
    flushSync();
    void store.selectedRecipe;
    void store.selectedRecipe;
    flushSync();

    assert.deepEqual(
      calls.hydrateCraftingRecipe.map((call) => call.recipeId),
      ['r1'],
      'one hydration for one selection, across every re-derive'
    );
  });

  it('re-hydrates after a load, because the previous pass describes a stale world', async () => {
    // The memo's invalidation. A hydrated model carries exact craftability derived from live
    // `actor.items`, and `load()` is what runs after a craft — so serving the pre-craft model
    // would tell the player they can craft something they have just spent the materials for.
    const { services, calls } = makeServices({ listing: twoRowListing() });
    const store = createCraftingStore({ services });
    await store.load();

    store.select('r1');
    flushSync();
    assert.equal(calls.hydrateCraftingRecipe.length, 1);

    await store.load();
    flushSync();
    void store.selectedRecipe;
    flushSync();

    assert.equal(
      calls.hydrateCraftingRecipe.length,
      2,
      'a fresh listing must drop the hydrated models of the previous pass'
    );
    assert.equal(calls.hydrateCraftingRecipe[1].recipeId, 'r1');
  });

  it('surfaces a null hydration as null, and still names the row it came from', async () => {
    // The two shapes are not substitutable: a summary has no `ingredientSets`, no `check` and no
    // `defaultSetId`, so falling back to it would render a detail panel silently missing everything
    // instead of an empty one that is visibly wrong.
    const { services } = makeServices({
      listing: twoRowListing(),
      hydrateCraftingRecipe: () => null,
    });
    const store = createCraftingStore({ services });
    await store.load();

    store.select('r1');
    flushSync();

    assert.equal(store.selectedRecipe, null, 'no summary-shaped fallback');
    assert.equal(store.selectedSummary?.id, 'r1', 'the browser list still highlights the row');
    assert.equal(store.selectedSummary?.name, 'Anvil');
  });

  it('exposes the summary ROW, which is not the hydrated model', async () => {
    // Non-vacuity for the assertion above, and the reason `selectedSummary` exists as its own read:
    // it is the row out of `listing.summaries`, not a passthrough of `selectedRecipe`.
    const { services } = makeServices({
      listing: twoRowListing(),
      hydrateCraftingRecipe: ({ recipeId }) => ({ id: recipeId, name: 'HYDRATED', check: {} }),
    });
    const store = createCraftingStore({ services });
    await store.load();

    store.select('r2');
    flushSync();

    assert.equal(store.selectedRecipe?.name, 'HYDRATED', 'the detail is the hydrated shape');
    assert.equal(store.selectedSummary?.name, 'Bellows', 'the summary is the browse row');
    // Compared against the store's OWN listing rather than the fixture literal: `listing` is
    // `$state`, so Svelte 5 hands back a deep proxy of the object the fake returned, and the
    // raw literal is never ===-identical to what any reader sees.
    assert.equal(
      store.selectedSummary,
      store.listing.summaries[1],
      'and it is the very row object the listing carried'
    );
  });

  it('hydrates nothing further when a filter moves under an EXPLICIT selection', async () => {
    // The spec's browse-phase rule: search, filters and paging are pure reads over summaries.
    const { services, calls } = makeServices({ listing: twoRowListing() });
    const store = createCraftingStore({ services });
    await store.load();

    store.select('r1');
    flushSync();
    const afterSelect = calls.hydrateCraftingRecipe.length;
    assert.equal(afterSelect, 1);

    store.setSearch('bell');
    flushSync();
    void store.selectedRecipe;
    store.setSearch('');
    flushSync();
    void store.selectedRecipe;
    flushSync();

    assert.equal(
      calls.hydrateCraftingRecipe.length,
      afterSelect,
      'an explicit selection survives a filter, so nothing is re-hydrated'
    );
  });

  it('selects nothing by default, and keeps a selection a filter hides', async () => {
    const { services, calls } = makeServices({ listing: twoRowListing() });
    const store = createCraftingStore({ services });
    await store.load();
    flushSync();
    void store.selectedRecipe;
    flushSync();

    assert.equal(store.selectedSummary, null, 'no row is selected until one is chosen');
    assert.equal(store.selectedRecipe, null);
    assert.deepEqual(calls.hydrateCraftingRecipe, [], 'nothing is hydrated for no selection');

    store.select('r1');
    flushSync();
    void store.selectedRecipe;
    flushSync();
    store.setSearch('bell');
    flushSync();
    void store.selectedRecipe;
    flushSync();

    assert.equal(store.selectedSummary?.id, 'r1', 'the hidden recipe stays selected');
    assert.deepEqual(
      calls.hydrateCraftingRecipe.map((call) => call.recipeId),
      ['r1'],
      'a filter hydrates nothing more'
    );

    store.select(null);
    flushSync();
    assert.equal(store.selectedSummary, null, 'select(null) clears the selection');
  });
});

describe('craftingStore check evidence', () => {
  let compiler;
  let createCraftingStore;

  before(async () => {
    ({ compiler, createCraftingStore } = await setupCraftingStoreCompiler(
      'fabricate-craft-evidence-'
    ));
  });
  after(() => compiler.cleanup());

  it('records the executed projection, and a check that cannot roll clears it', async () => {
    const check = { evidence: { total: 9, target: 14 } };
    const replies = [
      { success: true, results: [], check },
      { success: false, reason: 'roll-unavailable', message: 'The check cannot roll.' },
    ];
    const { services, calls } = makeServices({ craftRecipe: async () => replies.shift() });
    const store = createCraftingStore({ services });

    await store.craft({ id: 'r1' });
    flushSync();
    assert.deepEqual(store.lastRollResult.r1.check, check, 'the reply projection reaches the box');

    await store.craft({ id: 'r1' });
    flushSync();
    assert.ok(
      !Object.hasOwn(store.lastRollResult, 'r1'),
      'no stale roll stands beside the refusal'
    );
    assert.deepEqual(calls.notify, ['The check cannot roll.'], 'the refusal is what is shown');
  });

  it('clears the last result for a misconfigured check too', async () => {
    const replies = [
      { success: true, results: [], check: { evidence: { total: 9, target: 14 } } },
      { success: false, misconfigured: true, message: 'The check is misconfigured.' },
    ];
    const { services, calls } = makeServices({ craftRecipe: async () => replies.shift() });
    const store = createCraftingStore({ services });
    await store.craft({ id: 'r1' });
    flushSync();
    assert.ok(
      Boolean(store.lastRollResult.r1),
      'positive control: the first craft recorded a result'
    );
    await store.craft({ id: 'r1' });
    flushSync();
    assert.ok(
      !Object.hasOwn(store.lastRollResult, 'r1'),
      'no stale roll beside a misconfiguration'
    );
    assert.deepEqual(calls.notify, ['The check is misconfigured.']);
  });

  it('keeps the last result through an unrelated refusal', async () => {
    const replies = [
      { success: true, results: [] },
      { success: false, message: 'Missing materials' },
    ];
    const { services } = makeServices({ craftRecipe: async () => replies.shift() });
    const store = createCraftingStore({ services });
    await store.craft({ id: 'r1' });
    await store.craft({ id: 'r1' });
    flushSync();
    assert.ok(Boolean(store.lastRollResult.r1), 'a refusal that is not the check changes nothing');
  });
});

describe('craftingStore additional-dice notices', () => {
  let compiler;
  let createCraftingStore;

  before(async () => {
    ({ compiler, createCraftingStore } = await setupCraftingStoreCompiler('fabricate-craft-dice-'));
  });
  after(() => compiler.cleanup());

  const notice = { dice: 2, limit: 3, available: 1, label: 'Momentum', source: 'path' };
  const changedNotice = rendered(`${DICE_REFUSAL}.ResourceChanged`, {
    actor: 'Brenna',
    resource: notice.label,
    available: notice.available,
    n: notice.dice,
  });
  const spentNotice = (n) => rendered(DICE_SPENT, { n, resource: notice.label });
  const craftWith = async (reply) => {
    const { services, calls } = makeServices({
      craftRecipe: typeof reply === 'function' ? reply : async () => reply,
      sourceActors: [{ id: 'actor-1', name: 'Brenna' }],
    });
    const result = await createCraftingStore({ services }).craft({ id: 'r1' });
    return { result, calls };
  };

  it('raises one notice for a refused choice before the quiet cancelled return', async () => {
    const reply = {
      success: false,
      cancelled: true,
      additionalDiceRefusal: 'resourceChanged',
      additionalDiceNotice: notice,
    };
    const { result, calls } = await craftWith(reply);
    assert.equal(result, reply, 'the cancelled result returns as before');
    assert.deepEqual(calls.notify, [changedNotice]);
    assert.equal(calls.listCraftingForActor.length, 0, 'no listing churn');
  });

  it('says what a misconfigured roll spent, beside its refusal, and nothing for a dismissal', async () => {
    const spent = await craftWith({
      success: false,
      misconfigured: true,
      message: 'The check is misconfigured.',
      data: { boughtDice: { count: 1, source: 'path' } },
      additionalDiceNotice: { dice: 1, label: notice.label, source: 'path' },
    });
    assert.deepEqual(spent.calls.notify, [spentNotice(1), 'The check is misconfigured.']);
    const dismissed = await craftWith({ success: false, cancelled: true });
    assert.deepEqual(dismissed.calls.notify, [], 'a dismissal stays silent');
  });

  // The crafting app's Craft button runs the Journal command, so these are the replies it gets.
  it('raises one warning for a Journal-shaped refusal, and says what a Journal-shaped stop spent', async () => {
    const refused = await craftWith({
      success: false,
      reason: 'additional-dice-refused',
      additionalDiceRefusal: 'resourceChanged',
      additionalDiceNotice: { ...notice, actorName: 'Brenna' },
    });
    assert.deepEqual(refused.calls.notify, [changedNotice]);
    const spent = await craftWith({
      success: false,
      reason: 'roll-unavailable',
      boughtDice: 1,
      additionalDiceNotice: { dice: 1, label: notice.label, source: 'path', actorName: 'Brenna' },
    });
    assert.deepEqual(spent.calls.notify, [
      spentNotice(1),
      rendered('FABRICATE.App.Journal.Reason.RollUnavailable'),
    ]);
  });

  // Composed: the real one-call craft and the real Journal reply builders, into the real store.
  it('carries a refusal and a spend from executePublicCraft to one warning each', async () => {
    const actor = { uuid: 'Actor.brenna', name: 'Brenna' };
    const engine = {
      craft: async () => ({
        success: true,
        requiresExecution: true,
        canExecuteImmediately: true,
        runId: 'run-1',
        runRevision: 3,
      }),
    };
    const label = { decisionPolicy: { count: { additionalDice: { label: notice.label } } } };
    const executeCommand = (checkResult) => async (request) => {
      const spent = {};
      const prepared = await evaluatePreparedJournalCheck({
        request: { ...request, payload: { prepareToken: 'token' } },
        context: { actor },
        binding: {},
        evaluate: async () => checkResult,
        consumePrepareToken: () => ({ binding: { privateEvaluation: label } }),
        currentRealmIsActiveGm: () => true,
        spent,
      });
      // The command's own answer for a check that cannot roll (`executeOperation`).
      const response = prepared.response ?? {
        success: false,
        reason: 'roll-unavailable',
        message: checkResult.message,
      };
      return withSpentAdditionalDice(response, spent, request.expectedRevision);
    };
    const craftThrough = (checkResult) =>
      craftWith((options) =>
        executePublicCraft({
          engine,
          actor,
          sourceActors: [actor],
          recipe: { id: 'r1' },
          options,
          executeCommand: executeCommand(checkResult),
        })
      );
    const refused = await craftThrough({
      additionalDiceRefusal: 'resourceChanged',
      additionalDiceNotice: notice,
    });
    assert.equal(refused.result.reason, 'additional-dice-refused', 'positive control: refused');
    assert.deepEqual(refused.calls.notify, [changedNotice]);
    const spent = await craftThrough({
      misconfigured: true,
      message: 'The check is misconfigured.',
      data: { boughtDice: { count: 2, source: 'path' } },
    });
    assert.equal(spent.result.boughtDice, 2, 'positive control: the reply carries the spend');
    assert.deepEqual(spent.calls.notify, [spentNotice(2), 'The check is misconfigured.']);
  });

  // A refusal the retained claim causes: a GM is offered the release prompt before the craft returns.
  describe('a craft refused by a retained claim', () => {
    const REFUSED = { success: false, reason: 'recovery-required' };
    const refusalText = rendered('FABRICATE.App.Journal.Actions.ClaimRetained');
    const releasedText = (disposition) =>
      rendered(`${RECOVERY}.Released`, {
        disposition: rendered(`${RECOVERY}.Disposition.${disposition}`),
      });
    const dialogFailure = () => {
      throw new Error('dialog failed');
    };

    /** Craft once against a world answering `reply`; `body` reads what the GM and the store saw. */
    async function inWorld({ reply = REFUSED, seam = true, tweak = null, ...wiring } = {}, body) {
      const calls = { started: 0 };
      const harness = makeServices({
        craftRecipe: async () => {
          calls.started += 1;
          return reply;
        },
      });
      const world = seam ? wireRetainedClaim(harness.services, wiring) : null;
      tweak?.(harness.services);
      try {
        const store = createCraftingStore({ services: harness.services });
        await store.load();
        const loads = () => harness.calls.listCraftingForActor.length;
        await body({
          store,
          world,
          notify: harness.calls.notify,
          started: calls,
          loads,
          base: loads(),
        });
      } finally {
        world?.restore();
      }
    }

    for (const [label, disposition] of [
      ['checked', 'reconciled'],
      ['abandoned', 'abandoned'],
    ]) {
      it(`records ${label} as the release, notifies it and reloads the listing`, async () => {
        await inWorld(
          { answer: press(disposition) },
          async ({ store, world, notify, loads, base }) => {
            const result = await store.craft({ id: 'r1' });
            assert.equal(result.reason, 'recovery-required');
            assert.equal(world.dialogs.length, 1);
            assert.deepEqual(world.reconciles, [{ claimId: CLAIM.claimId, disposition }]);
            assert.deepEqual(
              notify,
              [refusalText, releasedText(disposition)],
              'the refusal comes first'
            );
            assert.equal(loads(), base + 1, 'the released claim makes the listing stale');
          }
        );
      });
    }

    for (const [label, answer] of [
      ['Cancel', press('cancel')],
      ['closing the window', (options) => options.close?.()],
    ]) {
      it(`records and reloads nothing on ${label}`, async () => {
        await inWorld({ answer }, async ({ store, world, notify, loads, base }) => {
          await store.craft({ id: 'r1' });
          assert.equal(world.dialogs.length, 1);
          assert.deepEqual(world.reconciles, []);
          assert.deepEqual(notify, [refusalText]);
          assert.equal(loads(), base);
        });
      });
    }

    it('keeps the listing when the authority refuses the release', async () => {
      const reconcile = async () => ({ success: false, reason: 'claim-held' });
      await inWorld(
        { answer: press('reconciled'), reconcile },
        async ({ store, notify, loads, base }) => {
          await store.craft({ id: 'r1' });
          assert.deepEqual(notify, [
            refusalText,
            rendered('FABRICATE.App.Journal.Actions.ClaimHeld'),
          ]);
          assert.equal(loads(), base, 'nothing was released, so nothing is stale');
        }
      );
    });

    for (const [label, wiring] of [
      ['a player or a GM with no claim, whose seam answers null', { claim: null }],
      ['a bag without the seam', { seam: false }],
    ]) {
      it(`shows ${label} only the refusal`, async () => {
        await inWorld(
          { ...wiring, answer: press('reconciled') },
          async ({ store, world, notify }) => {
            const result = await store.craft({ id: 'r1' });
            assert.equal(result.reason, 'recovery-required');
            assert.deepEqual(world?.dialogs ?? [], []);
            assert.deepEqual(notify, [refusalText]);
          }
        );
      });
    }

    for (const reason of ['claim-held', 'ledger-missing', 'reconstruction-failed']) {
      it(`opens no dialog for a ${reason} refusal, even with a claim cached`, async () => {
        await inWorld(
          { reply: { success: false, reason }, answer: press('reconciled') },
          async ({ store, world, notify }) => {
            await store.craft({ id: 'r1' });
            assert.deepEqual(world.dialogs, []);
            assert.equal(notify.length, 1, 'only the refusal toast');
          }
        );
      });
    }

    for (const [label, reply] of [
      ['a success', { success: true, results: [] }],
      [
        'a resolved failed check',
        {
          success: false,
          runId: 'run-1',
          status: 'failed',
          reason: null,
          disposition: 'failed',
          terminal: true,
          createdResultUuids: [],
        },
      ],
    ]) {
      it(`opens no dialog for ${label}`, async () => {
        await inWorld({ reply, answer: press('reconciled') }, async ({ store, world }) => {
          await store.craft({ id: 'r1' });
          assert.deepEqual(world.dialogs, []);
        });
      });
    }

    it('starts one craft and opens one dialog for a second press while the dialog is open', async () => {
      await inWorld({}, async ({ store, world, started }) => {
        const first = store.craft({ id: 'r1' });
        await new Promise((resolve) => setTimeout(resolve, 0));
        assert.equal(world.dialogs.length, 1, 'the prompt is open');
        assert.equal(await store.craft({ id: 'r1' }), null, 'the second press is refused');
        assert.equal(started.started, 1);
        assert.equal(world.dialogs.length, 1);
        press('cancel')(world.dialogs[0]);
        await first;
        flushSync();
        assert.equal(store.craftInFlight, false);
      });
    });

    it('raises no second toast when the dialog fails, and frees the craft', async () => {
      const consoleError = console.error;
      const logged = [];
      console.error = (...args) => {
        logged.push(args);
      };
      try {
        await inWorld({ answer: dialogFailure }, async ({ store, world, notify }) => {
          const result = await store.craft({ id: 'r1' });
          flushSync();
          assert.equal(result.reason, 'recovery-required', 'the refusal is still what comes back');
          assert.deepEqual(
            notify,
            [refusalText],
            'a plain refusal is never re-reported as unknown'
          );
          assert.equal(world.dialogs.length, 1, 'the dialog was attempted once');
          assert.equal(logged.length, 1, 'the failure is logged once');
          assert.equal(store.craftInFlight, false);
        });
      } finally {
        console.error = consoleError;
      }
    });

    it('still reloads when reporting a successful release throws', async () => {
      const consoleError = console.error;
      const logged = [];
      console.error = (...args) => {
        logged.push(args);
      };
      const tweak = (services) => {
        const notify = services.notify;
        services.notify = (message) => {
          notify(message);
          if (message === releasedText('reconciled')) throw new Error('toast failed');
        };
      };
      try {
        await inWorld(
          { answer: press('reconciled'), tweak },
          async ({ store, world, loads, base }) => {
            const result = await store.craft({ id: 'r1' });
            assert.equal(result.reason, 'recovery-required');
            assert.equal(world.reconciles.length, 1, 'the release was recorded');
            assert.equal(loads(), base + 1, 'the recorded release still reloads the listing');
            assert.equal(logged.length, 1, 'the failed report is logged once');
          }
        );
      } finally {
        console.error = consoleError;
      }
    });
  });
});
