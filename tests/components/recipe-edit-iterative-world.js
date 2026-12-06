/**
 * The iterative recipe editor suites' shared reads: the lab's Ironworks, a recipe's draft, the route
 * model's recipe reads, and the keyed-copy shortcuts for the editor's key prefixes.
 */
import assert from 'node:assert/strict';

import { flushSync, tick } from 'svelte';
import { get } from 'svelte/store';

import { Recipe } from '../../src/models/Recipe.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices } from '../helpers/adminStoreServices.js';
import { ironworksWorld } from '../helpers/ironworksWorld.js';
import { rendered } from '../helpers/localizedCopy.js';
import { setInputValue } from '../helpers/manager/managerQueries.js';
import { managerText } from '../helpers/recipeEditCopy.js';

const ITERATIVE = 'FABRICATE.Admin.Manager.Recipe.Iterative';
export const iterative = (key, data) => rendered(`${ITERATIVE}.${key}`, data);
export const counterName = (world, id) =>
  world.system.iterative.counters.find((entry) => entry.id === id).label;

/** The lab's Ironworks in `state`, its recipes as models, and its library normalized. */
export function ironworks(state = 'authoring', check = 'populated') {
  const { system, recipes } = ironworksWorld({ library: check, recipes: state });
  return { system, recipes: recipes.map((entry) => new Recipe(entry)) };
}

/** The editor's draft of `id`, cloned from the projected row the way the shell seeds it. */
export async function draftOf(world, id) {
  const store = createAdminStore(createServices(world.system, world.recipes));
  await store.selectSystem(world.system.id);
  const row = get(store.viewState).recipes.find((entry) => entry.id === id);
  return JSON.parse(JSON.stringify(row));
}

/** The route model's recipe reads over `world`, as the shell builds them from `createIterativeRecipeReads`. */
export function readsOver(createIterativeRecipeReads, world) {
  return createIterativeRecipeReads({
    section: () => null,
    selectedSystem: () => world.system,
    currentView: () => 'recipe-edit',
  });
}

/** Flushes the microtasks, the tick and the Svelte effects a click or an input started. */
export async function settle() {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** Clicks `element`, then settles. */
export async function press(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

/** Types `value` into `element`, then settles. */
export async function type(element, value, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  setInputValue(element, value);
  await settle();
}

export const headerOf = (headingVariant) => ({
  headingVariant,
  title: 'Recipe',
  subtitle: 'Forging · Iterative',
  kicker: '',
  actionsLabel: 'Recipe actions',
  actionsFamily: '',
});

export const routeOf = (status, watched = []) => ({
  recipeHeaderStatus: () => status,
  watchRuns: (view) => {
    watched.push(['watch', view]);
    return () => {
      watched.push(['stop', view]);
    };
  },
});

export const QUALITY = { id: 'quality', label: 'Quality', defaultValue: 2 };

export const withValues = (world, recipeValues) => {
  world.system.iterative = { ...world.system.iterative, recipeValues };
  return world;
};

/** The text callback the code under test gets, filling its own slots. */
export const localize = (key) => globalThis.game.i18n.localize(key);

export const READY = managerText('Iterative.StatusReady');
export const blocking = (count) => managerText('Iterative.StatusBlocking', { count });
