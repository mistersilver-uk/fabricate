import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const RUNE_MODULES = [
  'src/ui/svelte/stores/browseListing.svelte.js',
  'src/ui/svelte/stores/favouriteRecipes.svelte.js',
  'src/ui/svelte/stores/recipeScope.svelte.js',
  'src/ui/svelte/stores/componentPicks.svelte.js',
  'src/ui/svelte/stores/playerResultOrder.svelte.js',
  'src/ui/svelte/stores/actorBarStore.svelte.js',
  'src/ui/svelte/stores/craftingSourcesStore.svelte.js',
  'src/ui/svelte/stores/craftingStore.svelte.js',
];
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-new-recipe-clock-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, 'src/ui/svelte/util/shoppingListAggregator.js'],
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  runeModules: RUNE_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

let createActorBarStore, createCraftingSourcesStore, createCraftingStore;
const listeners = [];
const settle = async () => {
  flushSync();
  await tick();
  await tick();
  flushSync();
};

// The clock is a plain value, as in Foundry, so only the store's tick can make the view re-read it.
function wire({ learnedAtWorld, secondsPerDay, clock }) {
  const settings = { gathering: '', crafting: '', sources: [] };
  const actors = [{ id: 'actor-x', uuid: 'Actor.actor-x', name: 'Hero', img: null }];
  const services = {
    listSelectableActors: () => actors,
    getSelectedActorId: () => settings.gathering,
    setSelectedActorId: (id) => {
      settings.gathering = id ?? '';
    },
    getGatheringConditions: () => null,
    listCraftingSourceActors: () => actors,
    getSelectedCraftingActorId: () => settings.crafting,
    setSelectedCraftingActorId: (id) => {
      settings.crafting = id ?? '';
    },
    getCraftingComponentSourceIds: () => settings.sources,
    setCraftingComponentSourceIds: (ids) => {
      settings.sources = ids ?? [];
    },
    getRecipeManager: () => null,
    getCraftingSourceActors: () => [],
    notify: () => {},
    craftErrorMessage: () => 'x',
    getWorldTime: () => clock.now,
    getWorldTimeComponents: () => ({ secondsPerDay }),
    listCraftingForActor: async () => ({
      selectedActorId: 'Actor.actor-x',
      actor: { id: 'actor-x', name: 'Hero' },
      componentSourceIds: ['actor-x'],
      worldTime: clock.now,
      summaries: [recipe({ id: 'fresh', learnedAtWorld })],
      total: 1,
      counts: { available: 1, total: 1 },
    }),
    hydrateCraftingRecipe: () => null,
  };
  services.actorBar = createActorBarStore({ services });
  services.craftingSources = createCraftingSourcesStore({ services });
  services.crafting = createCraftingStore({ services });
  // The New chip is on the library's rows; the tab opens on the workshop, whose cards carry none.
  services.crafting.setScreen('library');
  return services;
}

describe('the New chip on the real crafting store', () => {
  before(async () => {
    await harness.setup();
    ({ createActorBarStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/actorBarStore.svelte.js'
    ));
    ({ createCraftingSourcesStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingSourcesStore.svelte.js'
    ));
    ({ createCraftingStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
    Object.assign(globalThis, {
      Hooks: {
        on: (event, fn) => {
          listeners.push([event, fn]);
          return listeners.length;
        },
        off: () => {},
      },
    });
  });
  after(async () => {
    delete globalThis.Hooks;
    await harness.teardown();
  });
  afterEach(harness.remount);

  const chip = (target) => target.querySelector('[data-recipe-new]') !== null;
  const advance = async (clock, to) => {
    clock.now = to;
    for (const [event, fn] of listeners) if (event === 'updateWorldTime') fn(to);
    await settle();
  };

  it('drops the chip when updateWorldTime moves past 14 days (plain clock, real store)', async () => {
    const day = 86_400;
    const clock = { now: 100 + 14 * day };
    const services = wire({ learnedAtWorld: 100, secondsPerDay: day, clock });
    services.actorBar.selectActor('actor-x');
    const target = await harness.mount({ services });
    await settle();
    assert.equal(chip(target), true, 'new on day 14');
    await advance(clock, 100 + 14 * day + 1);
    assert.equal(chip(target), false, 'gone once 14 days have passed');
  });

  it('uses the calendar day length, not 24 hours (10-hour day)', async () => {
    const day = 36_000;
    const clock = { now: 14 * day + 1 };
    const services = wire({ learnedAtWorld: 0, secondsPerDay: day, clock });
    services.actorBar.selectActor('actor-x');
    const target = await harness.mount({ services });
    await settle();
    assert.equal(chip(target), false, 'past 14 of its own days although under 14 Earth days');
    await advance(clock, 14 * day);
    assert.equal(chip(target), true, 'back inside the window');
  });
});
