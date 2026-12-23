/**
 * The Crafting Action editor mounted over the real route model and library section, as the
 * editor's suites drive it: one harness per suite, `open(id, options)` per test.
 * `library`, `routed` and `recipes` default per harness; `system` merges extra fields into the
 * projected system and `worldCurrency` stands for the shell's view state's.
 */
import assert from 'node:assert/strict';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import { resolveCharacterPrerequisiteLibrary } from '../../src/systems/characterLibraries.js';
import { iterativeLibraryEntry } from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import {
  managerComponent,
  managerLocalizer,
  managerModule,
} from '../components/manager-mounted-shared.js';

import { shippedString } from './manager/managerLocalization.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/ActionEditorView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/iterative/iterativeRouteModel.svelte.js';
// The shipped string where `lang/en.json` has one: a rule's words are keys with no inline fallback.
const shippedText = (key, fallback) => {
  const shipped = shippedString(key);
  return shipped === key ? fallback : shipped;
};

export const settle = async () => {
  await tick();
  flushSync();
  await tick();
};

/** `runs` are the active runs the services report, watched as the mounted header watches them. */
function makeRoute(createRoute, defaults, options, text) {
  const { library, routed, recipes, answer = true, runs = null } = { ...defaults, ...options };
  const { system = {}, worldCurrency = null, prerequisiteLibrary = null } = options;
  const calls = { updates: [], views: [], dialogs: [] };
  const projected = { id: 'ironworks', name: 'Ironworks', resolutionMode: 'iterative' };
  const live = new SvelteMap([
    [
      'system',
      { ...projected, craftingCheck: { routed }, iterative: structuredClone(library), ...system },
    ],
  ]);
  const services = {
    notify: { error: () => {} },
    confirmDialog: async (config) => {
      calls.dialogs.push(config);
      return answer;
    },
    getRecipeManager: () => ({ getRecipes: () => recipes }),
    // As the shell's: the union the start refusal reads over the held system.
    // `prerequisiteLibrary` stands for a raw system's union the projection cannot show.
    getCharacterPrerequisiteLibrary: (id) =>
      id === live.get('system').id
        ? (prerequisiteLibrary ?? resolveCharacterPrerequisiteLibrary(live.get('system')))
        : [],
    ...(runs && { getActiveIterativeRuns: () => runs }),
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (id, patch) => {
        calls.updates.push([id, structuredClone(patch)]);
        live.set('system', { ...live.get('system'), ...iterativeLibraryEntry(patch.iterative) });
      },
    }),
  };
  const section = createIterativeLibrarySection({
    services,
    selectedSystemId: writable('ironworks'),
    refresh: async () => {},
    confirmDiscardDirty: async () => 'discard',
  });
  if (runs) section.watchActiveRuns(true);
  const route = createRoute({
    store: () => ({ iterative: section }),
    selectedSystem: () => live.get('system'),
    currentView: () => 'iterative-action-edit',
    viewState: () => ({ selectedSystem: live.get('system'), worldCurrency }),
    setView: (view, onEnter) => {
      calls.views.push(view);
      onEnter?.();
    },
    services: () => services,
    text,
  });
  return { route, calls, live };
}

/** `text(key, fallback)` is the lookup the route and the view read their words through. */
export function createActionEditorHarness(defaults, { text = shippedText } = {}) {
  let View;
  let createRoute;
  let mounted = null;
  let target = null;
  let ctx = null;

  const $ = (selector) => target.querySelector(selector);
  const $$ = (selector) => [...target.querySelectorAll(selector)];

  return {
    get ctx() {
      return ctx;
    },
    get target() {
      return target;
    },
    $,
    $$,
    async load() {
      View = await managerComponent(VIEW);
      ({ createIterativeRouteModel: createRoute } = await managerModule(MODEL));
    },
    route: (options = {}) => makeRoute(createRoute, defaults, options, text),
    async open(id, options = {}) {
      ctx = makeRoute(createRoute, defaults, options, text);
      if (id) ctx.route.openAction(id);
      else ctx.route.startNewAction();
      target = document.createElement('div');
      target.className = 'fabricate-manager';
      document.body.appendChild(target);
      mounted = mount(View, {
        target,
        props: { route: ctx.route, text },
        context: managerLocalizer(),
      });
      await settle();
      return ctx;
    },
    async close() {
      if (mounted) unmount(mounted);
      mounted = null;
      target?.remove();
      target = null;
      await new Promise((resolve) => setImmediate(resolve));
    },
    async type(selector, value) {
      const input = $(selector);
      assert.ok(Boolean(input), `${selector} is not on the page`);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    },
    async press(selector) {
      const control = $(selector);
      assert.ok(Boolean(control), `${selector} is not on the page`);
      control.click();
      await settle();
    },
  };
}
