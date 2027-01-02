/**
 * The crafting view's three regions on the mounted view: switching pages, the shopping count, one
 * pane at a time at a narrow width, and the left column as a drawer (focus, inert, Escape order).
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { SvelteMap } from '../../node_modules/svelte/src/reactivity/index-client.js';
import { CRAFTING_NARROW_MAX, isNarrow } from '../../src/ui/svelte/apps/crafting/craftingLayout.js';
import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';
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

/** A store whose open page and selection are reactive, as the real store's are, recording what the view asks of it. */
function makeStore(overrides = {}) {
  const state = new SvelteMap([['screen', overrides.screen ?? 'library']]);
  const recipes = overrides.recipes ?? [recipe()];
  const picked = new SvelteMap([
    [
      'id',
      overrides.selectedIndex === undefined ? null : (recipes[overrides.selectedIndex]?.id ?? null),
    ],
  ]);
  const calls = { select: [], setScreen: [], add: [], load: 0, openSlot: [] };
  const store = fakeCraftingStore({
    recipes,
    shoppingEntries: [{ recipeId: 'recipe-1', quantity: 2 }],
    select: (id) => {
      calls.select.push(id);
      picked.set('id', id);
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
  const chosen = () => recipes.find((item) => item.id === picked.get('id')) ?? null;
  Object.defineProperties(store, {
    screen: { get: () => state.get('screen') },
    selectedRecipeId: { get: () => chosen()?.id ?? null },
    selectedRecipe: { get: chosen },
    selectedSummary: { get: chosen },
  });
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
  Object.defineProperty(container, 'clientWidth', {
    configurable: true,
    get: () => Math.round(width),
  });
  // The observer reports the content box's fractional width, as the query reads it.
  const entries = [{ contentBoxSize: [{ inlineSize: width }] }];
  for (const callback of observers) callback(entries);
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

describe('the narrow width rule', () => {
  it('leaves an unmeasured box wide, and takes the limit and below as narrow', () => {
    assert.equal(isNarrow(0), false);
    assert.equal(isNarrow(CRAFTING_NARROW_MAX), true);
    assert.equal(isNarrow(CRAFTING_NARROW_MAX + 0.3), false);
    assert.equal(isNarrow(1), true);
  });
});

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
    it('draws only Workshop and the filters on the library, marking no row', async () => {
      const { store } = makeStore();
      const target = await start(store);
      assert.ok(target.querySelector('[data-crafting-browser]'), 'the library is the first page');
      const region = target.querySelector(':scope [data-crafting-column] [role="region"]');
      assert.ok(region?.getAttribute('aria-label'), 'a region named for the recipe filters');
      assert.ok(region.querySelector('[data-crafting-filters]'));
      assert.deepEqual(
        [...region.querySelectorAll('[data-crafting-page-link]')].map(
          (row) => row.dataset.craftingPageLink
        ),
        ['workshop']
      );
      assert.equal(region.querySelectorAll('[aria-current]').length, 0, 'no row is current');
      assert.ok(!target.querySelector('[data-crafting-library-heading]'));
    });

    it('switches between the library and the shopping list from the column', async () => {
      const { store, calls } = makeStore({ screen: 'shopping' });
      const target = await start(store);
      assert.ok(!target.querySelector('[data-crafting-browser]'));
      assert.ok(target.querySelector('[data-crafting-shopping]'));
      assert.equal(link(target, 'shopping').getAttribute('aria-current'), 'page');
      await click(link(target, 'library'));
      assert.ok(target.querySelector('[data-crafting-browser]'), 'the library opens');
      assert.ok(!link(target, 'shopping'), 'the library column has no shopping row');
      await click(link(target, 'workshop'));
      assert.equal(calls.setScreen.at(-1), 'workshop', 'the library leaves through Workshop');
    });

    it('draws the craftable and total counts on the library row', async () => {
      const { store } = makeStore({ screen: 'shopping' });
      const target = await start(store);
      assert.ok(link(target, 'library').querySelector('.manager-nav-count') !== null);
    });

    it('drives the store from Clear all while a filter narrows the list', async () => {
      let cleared = 0;
      const { store } = makeStore({
        filtersActive: true,
        clearFilters: () => {
          cleared += 1;
        },
      });
      const target = await start(store);
      await click(
        target.querySelector(':scope [data-crafting-column] [data-crafting-filters-clear]')
      );
      assert.equal(cleared, 1);
    });

    it('counts the queued recipes on the shopping row', async () => {
      const { store } = makeStore({
        screen: 'shopping',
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
      const { store, calls } = makeStore({ shoppingEntries: [] });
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

  describe('a starting selection', () => {
    it('turns the shopping page back to the library before opening the recipe', async () => {
      const { store, calls } = makeStore({ screen: 'shopping' });
      const target = await start(store);
      await harness.setProps({
        services: { crafting: store, craftingSources: null, actorBar: null },
        startingSelection: { recipeId: 'recipe-1', requestId: 1 },
      });
      await settle();
      assert.deepEqual(calls.setScreen, ['library']);
      assert.ok(target.querySelector('[data-crafting-browser]'), 'the library is the page');
      assert.equal(store.selectedRecipeId, 'recipe-1');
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

    it('judges the narrow width on the fractional content box, as the query does', async () => {
      const { store } = makeStore({ selectedIndex: 0 });
      const target = await start(store, { width: CRAFTING_NARROW_MAX + 0.3 });
      assert.ok(!inert(target, '[data-crafting-page]'), 'a box just wider than the limit is wide');
      assert.ok(!inert(target, '[data-crafting-column]'));
      await resize(target, CRAFTING_NARROW_MAX);
      assert.ok(inert(target, '[data-crafting-page]'), 'at the limit it is narrow');
    });

    it('exposes exactly one close control, and the labelled one at the narrow width', async () => {
      const restore = installKeyedI18n();
      const { store } = makeStore({ selectedIndex: 0 });
      const wide = await start(store, { width: WIDE });
      try {
        await closeControls(wide);
      } finally {
        restore();
      }
    });

    const closeControls = async (wide) => {
      const wideClose = [...wide.querySelectorAll('[data-crafting-detail-close]')];
      assert.equal(wideClose.length, 1);
      assert.equal(wideClose[0].classList.contains('crafting-detail-pane-back'), false);
      assert.equal(Boolean(wide.querySelector('.crafting-detail-pane-back')), false);
      await resize(wide, CRAFTING_NARROW_MAX);
      assert.equal(wide.querySelectorAll('[data-crafting-detail-close]').length, 1);
      const back = wide.querySelector(
        ':scope .crafting-detail-pane-back [data-crafting-detail-close]'
      );
      assert.ok(back, 'the labelled control leads the pane');
      assert.ok(mentions(back.textContent, 'FABRICATE.App.Crafting.Detail.CloseRecipe'));
    };

    it('returns focus to the recipe row when the details close at the narrow width', async () => {
      const { store } = makeStore({ selectedIndex: 0 });
      const target = await start(store, { width: CRAFTING_NARROW_MAX });
      await click(target.querySelector('[data-crafting-detail-close]'));
      assert.equal(store.selectedRecipeId, null, 'the selection cleared');
      assert.ok(!inert(target, '[data-crafting-page]'));
      const row = document.activeElement?.closest?.('[data-recipe-id]');
      assert.equal(row?.dataset.recipeId, 'recipe-1');
    });

    it('returns focus to the open button of a recipe opened from the shopping page', async () => {
      const { store } = makeStore({ screen: 'shopping' });
      const target = await start(store, { width: WIDE });
      const opener = target.querySelector('.crafting-shopping-open');
      opener.focus();
      await click(opener);
      assert.equal(store.selectedRecipeId, 'recipe-1');
      await click(target.querySelector('[data-crafting-detail-close]'));
      assert.equal(store.selectedRecipeId, null);
      assert.equal(document.activeElement?.classList.contains('crafting-shopping-open'), true);
    });

    it('returns focus to that open button when Escape closes the pane', async () => {
      const { store } = makeStore({ screen: 'shopping' });
      const target = await start(store, { width: WIDE });
      await click(target.querySelector('.crafting-shopping-open'));
      await escape(target.querySelector('[data-crafting-detail-close]'));
      assert.equal(store.selectedRecipeId, null);
      assert.equal(document.activeElement?.classList.contains('crafting-shopping-open'), true);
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
      const { store, calls } = makeStore({ filtersActive: true });
      const { target } = await open(store);
      await click(target.querySelector('[data-crafting-filters-clear]'));
      assert.ok(target.querySelector('[data-crafting-scrim]'), 'filters keep it open');
      await click(link(target, 'workshop'));
      assert.deepEqual(calls.setScreen, ['workshop']);
      assert.ok(!target.querySelector('[data-crafting-scrim]'), 'a page closes it');
    });

    it('stays closed when the window grows and then shrinks again', async () => {
      const { store } = makeStore();
      const { target } = await open(store);
      await resize(target, WIDE);
      await resize(target, CRAFTING_NARROW_MAX);
      assert.ok(!target.querySelector('[data-crafting-scrim]'), 'no scrim');
      assert.ok(inert(target, '[data-crafting-column]'), 'the column waits again');
    });

    it('hands focus back to Browse when Escape closes it, with no details open', async () => {
      const { store } = makeStore();
      const { target, browse } = await open(store);
      await escape(target.querySelector(':scope [data-crafting-column] button'));
      assert.equal(document.activeElement === browse, true);
    });

    it('keeps the details pane out of reach while the drawer is open over it', async () => {
      const { store } = makeStore();
      const { target } = await open(store);
      const inside = await selectUnderDrawer(target, {});
      assert.ok(inert(target, '[data-crafting-detail]'), 'the pane is inert under the drawer');
      await escape(inside);
      assert.ok(!inert(target, '[data-crafting-detail]'), 'and reachable once it closes');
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
          crafting: overrides.store ?? makeStore({ selectedIndex: 0, ...overrides }).store,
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

    it('moves focus to the pane close control when closed while details replace the page', async () => {
      const { store } = makeStore({ selectedIndex: 0 });
      const { target } = await open(makeStore().store);
      const event = await escape(await selectUnderDrawer(target, { store }));
      assert.equal(event.defaultPrevented, true);
      assert.ok(!target.querySelector('[data-crafting-scrim]'));
      assert.equal(document.activeElement?.hasAttribute('data-crafting-detail-close'), true);
      assert.equal(heard, 0);
      const next = await escape(document.activeElement);
      assert.equal(next.defaultPrevented, true, 'the next Escape closes the pane, not Foundry');
      assert.equal(store.selectedRecipeId, null);
    });

    it('keeps focus on the close control when the window crosses the narrow width', async () => {
      const { store } = makeStore({ selectedIndex: 0 });
      const target = await start(store, { width: CRAFTING_NARROW_MAX });
      for (const width of [WIDE, CRAFTING_NARROW_MAX]) {
        target.querySelector('[data-crafting-detail-close]').focus();
        await resize(target, width);
        const focused = document.activeElement?.hasAttribute('data-crafting-detail-close');
        assert.equal(focused, true, `at ${width}px`);
      }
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
