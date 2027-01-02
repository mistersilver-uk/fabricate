/**
 * The undo notice over the real crafting store: the list comes back exactly, the gaps it names are
 * those of the list after the change, and only a real change of the list takes the notice away.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const STORES = 'src/ui/svelte/stores';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-undo-store-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: [
    `${STORES}/browseListing.svelte.js`,
    `${STORES}/favouriteRecipes.svelte.js`,
    `${STORES}/recipeScope.svelte.js`,
    `${STORES}/componentPicks.svelte.js`,
    `${STORES}/playerResultOrder.svelte.js`,
    `${STORES}/actorBarStore.svelte.js`,
    `${STORES}/craftingSourcesStore.svelte.js`,
    `${STORES}/craftingStore.svelte.js`,
  ],
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const UNDO = 'FABRICATE.App.Crafting.Undo';
const MAX = 99;
const RECIPES = ['a', 'b', 'c'].map((id) => recipe({ id, name: `Recipe ${id}` }));
const INGOTS = { a: 2, b: 1, c: 0 };
const ACTORS = ['x', 'y'].map((key) => ({
  id: `actor-${key}`,
  uuid: `Actor.actor-${key}`,
  name: key,
  img: null,
}));
const ingots = (count) => rendered(`${UNDO}.Gap`, { count, name: 'Ingot' });

const makers = {};
const manager = {
  getRecipe: (id) => ({ id, name: id }),
  evaluateCraftability: (_actors, { id }) => ({
    ingredientStates: INGOTS[id]
      ? [{ componentId: 'ingot', name: 'Ingot', need: INGOTS[id], have: 0, satisfied: false }]
      : [],
    essenceStates: [],
    toolStates: [],
  }),
};

function wire() {
  const chosen = { gathering: '', crafting: '', sources: [], favourites: [] };
  const calls = { list: 0 };
  const services = {
    listSelectableActors: () => ACTORS,
    getSelectedActorId: () => chosen.gathering,
    setSelectedActorId: (id) => {
      chosen.gathering = id ?? '';
    },
    getGatheringConditions: () => null,
    listCraftingSourceActors: () => ACTORS,
    getSelectedCraftingActorId: () => chosen.crafting,
    setSelectedCraftingActorId: (id) => {
      chosen.crafting = id ?? '';
    },
    getCraftingComponentSourceIds: () => chosen.sources,
    setCraftingComponentSourceIds: (ids) => {
      chosen.sources = ids ?? [];
    },
    getRecipeManager: () => manager,
    getFavouriteRecipeIds: () => chosen.favourites,
    toggleFavouriteRecipe: (id, { favourite }) => {
      chosen.favourites = favourite ? [...chosen.favourites, id] : [];
      return chosen.favourites;
    },
    getCraftingSourceActors: () => [{ id: 'actor-x', items: [] }],
    notify: () => {},
    craftErrorMessage: () => '',
    listCraftingForActor: async ({ rememberedActorId }) => {
      calls.list += 1;
      const id = rememberedActorId || 'actor-x';
      return {
        selectedActorId: `Actor.${id}`,
        actor: { id, name: id },
        componentSourceIds: [id],
        worldTime: 0,
        summaries: RECIPES,
        total: RECIPES.length,
        counts: { available: RECIPES.length, total: RECIPES.length },
      };
    },
    hydrateCraftingRecipe: ({ recipeId } = {}) =>
      RECIPES.find((candidate) => candidate.id === recipeId) ?? null,
  };
  services.actorBar = makers.createActorBarStore({ services });
  services.craftingSources = makers.createCraftingSourcesStore({ services });
  services.crafting = makers.createCraftingStore({ services });
  return { services, calls };
}

async function settle() {
  flushSync();
  await tick();
  await tick();
  flushSync();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

async function start({ entries = [], screen = 'library' } = {}) {
  const wired = wire();
  wired.services.actorBar.selectActor('actor-x');
  const target = await harness.mount({ services: wired.services });
  await settle();
  const store = wired.services.crafting;
  for (const [id, quantity] of entries) store.addToShoppingList(id, quantity);
  store.setScreen(screen);
  await settle();
  return { ...wired, store, target };
}

const noticeOf = (target) => target.querySelector('[data-crafting-undo]');
const detailOf = (target) => noticeOf(target).querySelector('.fab-notice-detail').textContent;
const listOf = (store) => store.shoppingEntries.map((entry) => [entry.recipeId, entry.quantity]);
const click = async (element) => {
  element.click();
  await settle();
};
const undo = (target) => click(noticeOf(target).querySelector('[data-notice-action]'));
const add = (target, id) =>
  click(target.querySelector(`[data-recipe-id="${id}"] .crafting-recipe-row-add`));
const remove = (target, id) => click(target.querySelector(`[data-shopping-remove="${id}"]`));

describe('Crafting undo notice over the real store (mounted)', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    for (const name of ['actorBarStore', 'craftingSourcesStore', 'craftingStore']) {
      Object.assign(makers, await harness.loadRuneModule(`${STORES}/${name}.svelte.js`));
    }
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  // Leaving the view stops the notice's wait, so no test leaves a nine-second timer behind.
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names the gaps of the list after the add, and Undo takes only that add back', async () => {
    const { target, store } = await start();
    await add(target, 'a');
    assert.equal(detailOf(target).includes(ingots(2)), true);
    await add(target, 'b');
    assert.equal(detailOf(target).includes(ingots(3)), true);
    await undo(target);
    assert.deepEqual(listOf(store), [['a', 1]]);
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('brings back a removed middle row and a cleared list exactly', async () => {
    const entries = [
      ['a', 2],
      ['b', 1],
      ['c', 3],
    ];
    const { target, store } = await start({ entries, screen: 'shopping' });
    await remove(target, 'b');
    assert.deepEqual(listOf(store), [entries[0], entries[2]]);
    await undo(target);
    assert.deepEqual(listOf(store), entries);
    await click(target.querySelector('.crafting-shopping-clear'));
    assert.deepEqual(listOf(store), []);
    await undo(target);
    assert.deepEqual(listOf(store), entries);
  });

  it('goes when a quantity changes', async () => {
    const entries = [
      ['a', 2],
      ['b', 1],
    ];
    const { target, store } = await start({ entries, screen: 'shopping' });
    await remove(target, 'b');
    assert.equal(Boolean(noticeOf(target)), true);
    store.setShoppingQuantity('a', 5);
    await settle();
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('takes a recipe off from the library, and Undo brings back its whole quantity', async () => {
    const entries = [
      ['a', MAX],
      ['b', 1],
    ];
    const { target, store } = await start({ entries });
    await add(target, 'a');
    assert.deepEqual(listOf(store), [['b', 1]]);
    await undo(target);
    assert.deepEqual(listOf(store), entries);
  });

  it('stays through a reload of the listing', async () => {
    const { target, store, calls } = await start();
    await add(target, 'a');
    const loads = calls.list;
    await store.load(true);
    await settle();
    assert.equal(calls.list > loads, true);
    await undo(target);
    assert.deepEqual(listOf(store), []);
  });

  it('adds from the details pane through the same notice, and favourites from there', async () => {
    const { target, store } = await start();
    store.select('b');
    await settle();
    const pane = target.querySelector(':scope [data-recipe-detail-mode]');
    const add = pane.querySelector(':scope [data-recipe-add-to-list]');
    await click(add);
    assert.equal(detailOf(target).includes(ingots(1)), true);
    assert.equal(add.dataset.recipeOnList, 'true', 'the same button reads On your list');
    await undo(target);
    assert.deepEqual(listOf(store), []);
    await click(pane.querySelector(':scope [data-recipe-favourite]'));
    assert.deepEqual(store.favouriteIds, ['b']);
    assert.equal(
      pane.querySelector(':scope [data-recipe-favourite]').getAttribute('aria-pressed'),
      'true'
    );
  });

  it('opens the list from On your list in the details, as a screen change', async () => {
    const { target, store } = await start();
    store.select('b');
    await settle();
    const add = () =>
      target.querySelector(':scope [data-recipe-detail-mode] [data-recipe-add-to-list]');
    await click(add());
    await click(add());
    assert.deepEqual([store.screen, listOf(store).length], ['shopping', 1]);
  });

  it('goes with the character', async () => {
    const { target, services } = await start();
    await add(target, 'a');
    services.actorBar.selectActor('actor-y');
    await settle();
    assert.equal(Boolean(noticeOf(target)), false);
  });
});
