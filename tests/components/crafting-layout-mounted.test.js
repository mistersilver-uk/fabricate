/**
 * The crafting view's three regions on the mounted view: switching pages, the shopping count, one
 * pane at a time at a narrow width, and the left column as a drawer (focus, inert, Escape order).
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { SvelteMap } from '../../node_modules/svelte/src/reactivity/index-client.js';
import { CRAFTING_NARROW_MAX } from '../../src/ui/svelte/apps/crafting/craftingLayout.js';
import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-layout-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const settle = () => new Promise((done) => setTimeout(done, 0));
const WIDE = CRAFTING_NARROW_MAX + 1;
const observers = [];
let realObserver;
let heard;
const onWindowKey = () => {
  heard += 1;
};

/** A store whose open page is reactive, as the real store's is, recording what the view asks of it. */
function makeStore(overrides = {}) {
  const state = new SvelteMap([['screen', overrides.screen ?? 'library']]);
  const calls = { select: [], setScreen: [], add: [], load: 0, openSlot: [] };
  const store = fakeCraftingStore({
    recipes: [recipe()],
    shoppingEntries: [{ recipeId: 'recipe-1', quantity: 2 }],
    select: (id) => {
      calls.select.push(id);
    },
    addToShoppingList: (id) => {
      calls.add.push(id);
    },
    openSlot: (id) => {
      calls.openSlot.push(id);
    },
    load: () => {
      calls.load += 1;
    },
    ...overrides,
  });
  Object.defineProperty(store, 'screen', { get: () => state.get('screen') });
  store.setScreen = (next) => {
    calls.setScreen.push(next);
    state.set('screen', next);
  };
  return { store, calls };
}

async function start(store, { width = WIDE, actor = null } = {}) {
  heard = 0;
  document.defaultView.addEventListener('keydown', onWindowKey);
  const target = await harness.mount({
    services: { crafting: store, craftingSources: null, actorBar: actor },
  });
  await resize(target, width);
  return target;
}

/** Measure the layout container at `width`, as the browser's resize observer would report it. */
async function resize(target, width) {
  const container = target.querySelector(':scope .crafting-view-container');
  Object.defineProperty(container, 'clientWidth', { configurable: true, get: () => width });
  for (const callback of observers) callback();
  flushSync();
  await settle();
}

const inert = (target, selector) => target.querySelector(selector).hasAttribute('inert');
const link = (target, id) => target.querySelector(`[data-crafting-page-link="${id}"]`);
const click = async (element) => {
  element.click();
  flushSync();
  await settle();
};
const escape = async (from) => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  from.dispatchEvent(event);
  flushSync();
  await settle();
  return event;
};

describe('Crafting layout (mounted)', () => {
  before(() => {
    harness.setup();
    realObserver = globalThis.ResizeObserver;
    Reflect.set(
      globalThis,
      'ResizeObserver',
      class {
        constructor(callback) {
          observers.push(callback);
        }
        observe() {}
        disconnect() {}
      }
    );
  });
  after(() => {
    Reflect.set(globalThis, 'ResizeObserver', realObserver);
    harness.teardown();
  });
  afterEach(() => {
    observers.length = 0;
    document.defaultView.removeEventListener('keydown', onWindowKey);
    harness.remount();
  });

  describe('pages', () => {
    it('switches between the library and the shopping list from the column', async () => {
      const { store, calls } = makeStore();
      const target = await start(store);
      assert.equal(link(target, 'library').getAttribute('aria-current'), 'page');
      assert.ok(target.querySelector('[data-crafting-browser]'), 'the library is the first page');
      assert.ok(!target.querySelector('[data-crafting-shopping]'));

      await click(link(target, 'shopping'));
      assert.deepEqual(calls.setScreen, ['shopping']);
      assert.ok(target.querySelector('[data-crafting-shopping]'), 'the shopping list is the page');
      assert.ok(!target.querySelector('[data-crafting-browser]'));
      assert.equal(link(target, 'shopping').getAttribute('aria-current'), 'page');
      assert.ok(!link(target, 'library').hasAttribute('aria-current'));

      await click(link(target, 'library'));
      assert.ok(target.querySelector('[data-crafting-browser]'), 'and back');
    });

    it('counts the queued recipes on the shopping row', async () => {
      const { store } = makeStore({
        shoppingEntries: [
          { recipeId: 'recipe-1', quantity: 2 },
          { recipeId: 'recipe-2', quantity: 1 },
        ],
      });
      const target = await start(store);
      const count = link(target, 'shopping').querySelector('.manager-nav-count');
      assert.equal(count.textContent.trim(), '2');
    });

    it('draws the filters under the pages on the library only, and keeps them off the shopping page', async () => {
      const { store } = makeStore({ screen: 'shopping' });
      const target = await start(store);
      assert.ok(!target.querySelector('[data-crafting-filters]'));
      await click(link(target, 'library'));
      assert.ok(target.querySelector(':scope [data-crafting-column] [data-crafting-filters]'));
    });

    it('adds to the list without leaving the page', async () => {
      const { store, calls } = makeStore();
      const target = await start(store);
      await click(
        target.querySelector(':scope [data-recipe-id="recipe-1"] .crafting-recipe-row-add')
      );
      assert.deepEqual(calls.add, ['recipe-1']);
      assert.deepEqual(calls.setScreen, []);
      assert.ok(target.querySelector('[data-crafting-browser]'));
    });

    it('opens a queued recipe in the details pane beside the shopping list', async () => {
      const { store, calls } = makeStore({ screen: 'shopping' });
      const target = await start(store);
      await click(target.querySelector('.crafting-shopping-open'));
      assert.deepEqual(calls.select, ['recipe-1']);
      assert.deepEqual(calls.setScreen, [], 'the page does not change');
    });

    it('keeps the open page when the selected character changes', async () => {
      const { store, calls } = makeStore({ screen: 'shopping' });
      const target = await start(store, { actor: { selectedActorId: 'actor-1' } });
      const before = calls.load;
      await harness.setProps({
        services: {
          crafting: store,
          craftingSources: null,
          actorBar: { selectedActorId: 'actor-2' },
        },
      });
      await settle();
      assert.ok(calls.load > before, 'the listing reloads for the new character');
      assert.ok(target.querySelector('[data-crafting-shopping]'), 'on the same page');
    });
  });

  describe('one pane at a time', () => {
    it('shows the page and the details together above the narrow width', async () => {
      const { store } = makeStore({ selectedIndex: 0 });
      const target = await start(store, { width: WIDE });
      assert.ok(!inert(target, '[data-crafting-page]'));
      assert.ok(!inert(target, '[data-crafting-column]'));
      assert.ok(!inert(target, '[data-crafting-detail]'));
    });

    it('lets an open recipe replace the page at the narrow width, and the page return on close', async () => {
      const { store, calls } = makeStore({ selectedIndex: 0 });
      const target = await start(store, { width: CRAFTING_NARROW_MAX });
      assert.ok(inert(target, '[data-crafting-page]'), 'the page steps aside');
      assert.ok(!inert(target, '[data-crafting-detail]'), 'the details show');
      assert.ok(inert(target, '[data-crafting-column]'), 'the column waits as a drawer');
      target.querySelector('[data-crafting-detail-close]').click();
      await settle();
      assert.deepEqual(calls.select, [null]);
      await harness.setProps({
        services: { crafting: makeStore().store, craftingSources: null, actorBar: null },
      });
      assert.ok(!inert(target, '[data-crafting-page]'), 'the page is back');
    });

    it('keeps the list mounted under the details so its scroll survives', async () => {
      const { store } = makeStore({ selectedIndex: 0 });
      const target = await start(store, { width: CRAFTING_NARROW_MAX });
      assert.ok(target.querySelector(':scope [data-crafting-page] [data-crafting-browser]'));
    });
  });

  describe('the drawer', () => {
    const open = async (store, options = {}) => {
      const target = await start(store, { width: CRAFTING_NARROW_MAX, ...options });
      const browse = target.querySelector('[data-crafting-browse]');
      browse.focus();
      await click(browse);
      return { target, browse };
    };

    it('opens from Browse with the rest of the crafting area inert and focus inside', async () => {
      const { store } = makeStore();
      const target = await start(store, { width: CRAFTING_NARROW_MAX });
      assert.ok(inert(target, '[data-crafting-column]'), 'closed, it is out of reach');
      assert.ok(!target.querySelector('[data-crafting-scrim]'));
      const browse = target.querySelector('[data-crafting-browse]');
      await click(browse);
      assert.ok(!inert(target, '[data-crafting-column]'));
      assert.ok(inert(target, '[data-crafting-page]'));
      assert.ok(target.querySelector('[data-crafting-column]').contains(document.activeElement));
      assert.equal(browse.getAttribute('aria-expanded'), 'true');
    });

    it('closes from the scrim and hands focus back to Browse', async () => {
      const { store } = makeStore();
      const { target, browse } = await open(store);
      const scrim = target.querySelector('[data-crafting-scrim]');
      assert.equal(scrim.tagName, 'BUTTON');
      assert.ok(scrim.getAttribute('aria-label'));
      await click(scrim);
      assert.ok(!target.querySelector('[data-crafting-scrim]'));
      assert.ok(inert(target, '[data-crafting-column]'));
      assert.ok(browse.contains(document.activeElement) || document.activeElement === browse);
    });

    it('closes when a page is chosen, and stays open while a filter changes', async () => {
      const { store, calls } = makeStore();
      const { target } = await open(store);
      await click(target.querySelector('[data-filter="favourites"]'));
      assert.ok(target.querySelector('[data-crafting-scrim]'), 'filters keep it open');
      await click(link(target, 'shopping'));
      assert.deepEqual(calls.setScreen, ['shopping']);
      assert.ok(!target.querySelector('[data-crafting-scrim]'), 'a page closes it');
    });

    it('closes itself when the window grows past the narrow width', async () => {
      const { store } = makeStore();
      const { target } = await open(store);
      await resize(target, WIDE);
      assert.ok(!target.querySelector('[data-crafting-scrim]'));
      assert.ok(!inert(target, '[data-crafting-page]'));
    });

    // A recipe opens under an open drawer only from outside it (a starting selection), so the
    // selection arrives after the drawer has opened.
    const selectUnderDrawer = async (target, overrides) => {
      await harness.setProps({
        services: {
          crafting: makeStore({ selectedIndex: 0, ...overrides }).store,
          craftingSources: null,
          actorBar: null,
        },
      });
      await settle();
      return target.querySelector(':scope [data-crafting-column] button');
    };

    it('takes Escape before the details pane, and keeps it from Foundry', async () => {
      const { store } = makeStore();
      const { target } = await open(store);
      const { store: selected, calls } = makeStore({ selectedIndex: 0 });
      await harness.setProps({
        services: { crafting: selected, craftingSources: null, actorBar: null },
      });
      await settle();
      const event = await escape(target.querySelector(':scope [data-crafting-column] button'));
      assert.equal(event.defaultPrevented, true);
      assert.equal(heard, 0, 'the window did not hear it');
      assert.ok(!target.querySelector('[data-crafting-scrim]'), 'the drawer closed');
      assert.deepEqual(calls.select, [], 'the pane stayed');
    });

    it('takes Escape before an open requirement, and leaves it to a modal', async () => {
      const { store } = makeStore();
      const { target } = await open(store);
      const inside = await selectUnderDrawer(target, { openSlotId: 'slot-a' });

      const dialog = document.createElement('div');
      dialog.dataset.managerModalOverlay = '';
      document.body.append(dialog);
      try {
        await escape(inside);
        assert.ok(target.querySelector('[data-crafting-scrim]'), 'a modal above keeps the key');
      } finally {
        dialog.remove();
      }
      await escape(inside);
      assert.ok(!target.querySelector('[data-crafting-scrim]'), 'then the drawer closes');
    });

    it('leaves the key to an open popover', async () => {
      const { store } = makeStore();
      const { target } = await open(store);
      const opener = document.createElement('button');
      opener.setAttribute('aria-haspopup', 'listbox');
      opener.setAttribute('aria-expanded', 'true');
      target.querySelector('[data-crafting-column]').append(opener);
      await escape(opener);
      assert.ok(target.querySelector('[data-crafting-scrim]'));
    });
  });
});
