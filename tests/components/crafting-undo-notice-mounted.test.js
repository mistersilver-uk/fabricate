/**
 * The Crafting tab's undo notice on the mounted view: what each shopping change says, what Undo
 * restores, what clears it, where focus goes, and how long it stays. The nine-second clock is
 * captured from `setTimeout` and fired by the test, never waited for.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { SvelteMap } from '../../node_modules/svelte/src/reactivity/index-client.js';
import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-undo-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const UNDO = 'FABRICATE.App.Crafting.Undo';
const WAIT = 9000;
const settle = () => new Promise((done) => setTimeout(done, 0));
const RECIPES = ['a', 'b', 'c'].map((id) => recipe({ id, name: `Recipe ${id}` }));
const LIST = [
  { recipeId: 'a', quantity: 2 },
  { recipeId: 'b', quantity: 1 },
  { recipeId: 'c', quantity: 3 },
];

let restoreI18n;
let realSetTimeout;
let realClearTimeout;
let clock;

/** Captures the notice's wait (the only nine-second timer) and leaves every other timer real. */
function installClock() {
  clock = { waits: new Map(), cleared: [], next: 1 };
  realSetTimeout = globalThis.setTimeout;
  realClearTimeout = globalThis.clearTimeout;
  Reflect.set(globalThis, 'setTimeout', (run, ms, ...rest) => {
    if (ms !== WAIT) return realSetTimeout(run, ms, ...rest);
    const id = `wait-${clock.next++}`;
    clock.waits.set(id, run);
    return id;
  });
  Reflect.set(globalThis, 'clearTimeout', (id) => {
    if (typeof id === 'string' && id.startsWith('wait-')) {
      clock.cleared.push(id);
      clock.waits.delete(id);
    } else realClearTimeout(id);
  });
}
const elapse = () => {
  for (const run of clock.waits.values()) run();
  clock.waits.clear();
  flushSync();
};

/** A store whose list, page and actor are reactive, with the real list rules in miniature. */
function makeStore({ screen = 'library', entries = LIST } = {}) {
  const state = new SvelteMap([
    ['screen', screen],
    ['entries', entries],
    ['actor', 'actor-1'],
    ['selected', null],
  ]);
  const write = (next) => state.set('entries', next);
  const store = fakeCraftingStore({ recipes: RECIPES });
  const chosen = () => RECIPES.find((item) => item.id === state.get('selected')) ?? null;
  store.select = (id) => state.set('selected', id);
  Object.defineProperties(store, {
    screen: { get: () => state.get('screen') },
    shoppingEntries: { get: () => state.get('entries') },
    selectedRecipeId: { get: () => state.get('selected') },
    selectedRecipe: { get: chosen },
    selectedSummary: { get: chosen },
  });
  store.setScreen = (next) => state.set('screen', next);
  store.addToShoppingList = (id, quantity = 1) => {
    const held = state.get('entries').find((entry) => entry.recipeId === id);
    write(
      held
        ? state
            .get('entries')
            .map((e) => (e === held ? { ...e, quantity: e.quantity + quantity } : e))
        : [...state.get('entries'), { recipeId: id, quantity }]
    );
  };
  store.removeFromShoppingList = (id) =>
    write(state.get('entries').filter((entry) => entry.recipeId !== id));
  store.clearShoppingList = () => write([]);
  store.setShoppingQuantity = (id, quantity) =>
    write(state.get('entries').map((e) => (e.recipeId === id ? { ...e, quantity } : e)));
  return { store, state };
}

async function start({ screen, entries } = {}) {
  const { store, state } = makeStore({ screen, entries });
  const actorBar = {
    get selectedActorId() {
      return state.get('actor');
    },
  };
  const target = await harness.mount({
    services: { crafting: store, craftingSources: null, actorBar },
  });
  flushSync();
  await settle();
  return { target, store, state };
}

/** Mounts at a width where the details replace the page, adds `b`, then opens its details. */
async function startCovered() {
  const observed = [];
  const realObserver = globalThis.ResizeObserver;
  Reflect.set(
    globalThis,
    'ResizeObserver',
    class {
      constructor(callback) {
        observed.push(callback);
      }
      observe() {}
      disconnect() {}
    }
  );
  try {
    const started = await start({ entries: [] });
    for (const report of observed) report([{ contentBoxSize: [{ inlineSize: 700 }] }]);
    flushSync();
    await click(addButton(started.target, 'b'));
    started.store.select('b');
    flushSync();
    await settle();
    return started;
  } finally {
    Reflect.set(globalThis, 'ResizeObserver', realObserver);
  }
}

const noticeOf = (target) => target.querySelector('[data-crafting-undo]');
const region = (target) => target.querySelector('[data-crafting-undo-region]');
const button = (target, attribute) => noticeOf(target)?.querySelector(`[${attribute}]`);
const entryIds = (store) => store.shoppingEntries.map((entry) => entry.recipeId);
const click = async (element) => {
  element.click();
  flushSync();
  await settle();
};
const keyboardClick = async (element) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await click(element);
};
const DOWN = { bubbles: true, composed: true };
/** Presses a key on `element`, and says whether the window heard it. */
const press = async (element, init) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  let reachedWindow = false;
  const hear = () => {
    reachedWindow = true;
  };
  document.defaultView.addEventListener('keydown', hear);
  element.dispatchEvent(event);
  document.defaultView.removeEventListener('keydown', hear);
  flushSync();
  await settle();
  return { defaultPrevented: event.defaultPrevented, reachedWindow };
};
const addButton = (target, id) =>
  target.querySelector(`[data-recipe-id="${id}"] .crafting-recipe-row-add`);
const titleOf = (target) => noticeOf(target).querySelector('.fab-notice-title').textContent;

describe('Crafting undo notice (mounted)', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  beforeEach(installClock);
  afterEach(() => {
    Reflect.set(globalThis, 'setTimeout', realSetTimeout);
    Reflect.set(globalThis, 'clearTimeout', realClearTimeout);
    harness.remount();
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('draws nothing before the first change', async () => {
    const { target } = await start();
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('says what was added, offers View list and Undo, and Undo restores the list', async () => {
    const { target, store } = await start({ entries: LIST.slice(0, 1) });
    await click(addButton(target, 'b'));
    assert.equal(titleOf(target), rendered(`${UNDO}.Added`, { name: 'Recipe b' }));
    assert.ok(button(target, 'data-notice-second-action'), 'View list is offered');
    assert.deepEqual(entryIds(store), ['a', 'b']);
    await click(button(target, 'data-notice-action'));
    assert.deepEqual(store.shoppingEntries, LIST.slice(0, 1));
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('View list opens the page and leaves the notice away', async () => {
    const { target, store } = await start({ entries: LIST.slice(0, 1) });
    await click(addButton(target, 'b'));
    await click(button(target, 'data-notice-second-action'));
    assert.equal(store.screen, 'shopping');
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('removes and restores the exact list, order and quantities', async () => {
    const { target, store } = await start({ screen: 'shopping' });
    await click(target.querySelector('[data-shopping-remove="b"]'));
    assert.equal(titleOf(target), rendered(`${UNDO}.Removed`));
    assert.equal(button(target, 'data-notice-second-action'), null, 'no View list on the page');
    await click(button(target, 'data-notice-action'));
    assert.deepEqual(store.shoppingEntries, LIST);
  });

  it('clears and restores the exact list', async () => {
    const { target, store } = await start({ screen: 'shopping' });
    await click(target.querySelector('.crafting-shopping-clear'));
    assert.equal(titleOf(target), rendered(`${UNDO}.Cleared`));
    assert.deepEqual(store.shoppingEntries, []);
    await click(button(target, 'data-notice-action'));
    assert.deepEqual(store.shoppingEntries, LIST);
  });

  it('is replaced by the next notice', async () => {
    const { target } = await start();
    await click(addButton(target, 'b'));
    await click(addButton(target, 'c'));
    assert.equal(target.querySelectorAll('[data-crafting-undo]').length, 1);
    assert.equal(titleOf(target), rendered(`${UNDO}.Added`, { name: 'Recipe c' }));
  });

  it('is cleared by a change to the list from another route, so Undo cannot drop it', async () => {
    const { target, store } = await start({ screen: 'shopping' });
    await click(target.querySelector('[data-shopping-remove="b"]'));
    store.setShoppingQuantity('a', 7);
    flushSync();
    await settle();
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('is cleared when the character changes', async () => {
    const { target, state } = await start();
    await click(addButton(target, 'b'));
    state.set('actor', 'actor-2');
    flushSync();
    await settle();
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('stops its wait when the tab is left', async () => {
    const { target } = await start();
    await click(addButton(target, 'b'));
    const [wait] = clock.waits.keys();
    harness.remount();
    assert.ok(clock.cleared.includes(wait));
  });

  it('goes when its wait is over, but not while the pointer is over it', async () => {
    const { target } = await start();
    await click(addButton(target, 'b'));
    const body = noticeOf(target).parentElement;
    body.dispatchEvent(new Event('pointerenter'));
    elapse();
    assert.ok(noticeOf(target), 'held by the pointer');
    body.dispatchEvent(new Event('pointerleave'));
    flushSync();
    assert.equal(Boolean(noticeOf(target)), false, 'goes once the pointer leaves');
  });

  it('stays while it holds focus, and goes when focus leaves', async () => {
    const { target } = await start();
    await click(addButton(target, 'b'));
    const undo = button(target, 'data-notice-action');
    undo.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    elapse();
    assert.ok(noticeOf(target), 'held by focus');
    undo.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    flushSync();
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('stays while focus moves between its own buttons', async () => {
    const { target } = await start();
    await click(addButton(target, 'b'));
    const undo = button(target, 'data-notice-action');
    undo.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const relatedTarget = button(target, 'data-notice-dismiss');
    undo.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
    elapse();
    assert.equal(Boolean(noticeOf(target)), true);
  });

  it('can be dismissed, which undoes nothing', async () => {
    const { target, store } = await start({ entries: [] });
    await click(addButton(target, 'b'));
    await click(button(target, 'data-notice-dismiss'));
    assert.equal(Boolean(noticeOf(target)), false);
    assert.deepEqual(entryIds(store), ['b']);
  });

  it('stops offering View list once the list is the open page', async () => {
    const { target, store } = await start({ entries: [] });
    await click(addButton(target, 'b'));
    store.setScreen('shopping');
    flushSync();
    assert.equal(Boolean(noticeOf(target)), true);
    assert.equal(Boolean(button(target, 'data-notice-second-action')), false);
  });

  it('puts focus on Browse when the list it leaves is empty', async () => {
    const { target } = await start({ screen: 'shopping', entries: LIST.slice(0, 1) });
    await click(target.querySelector('.crafting-shopping-clear'));
    await keyboardClick(button(target, 'data-notice-dismiss'));
    await settle();
    assert.equal(document.activeElement?.hasAttribute('data-shopping-browse'), true);
  });

  it('puts focus in the search field when the recipe is not in the library', async () => {
    const gone = [{ recipeId: 'gone', quantity: 1 }];
    const { target, store } = await start({ screen: 'shopping', entries: gone });
    await click(target.querySelector('[data-shopping-remove="gone"]'));
    assert.equal(
      noticeOf(target).querySelector('.fab-notice-detail').textContent,
      rendered('FABRICATE.App.Crafting.Shopping.RecipeMissing')
    );
    store.setScreen('library');
    flushSync();
    await keyboardClick(button(target, 'data-notice-dismiss'));
    await settle();
    assert.equal(Boolean(document.activeElement?.closest('.crafting-browser-search')), true);
  });

  it('puts focus on the restored row after a keyboard Undo, not on the page', async () => {
    const { target } = await start({ screen: 'shopping' });
    await click(target.querySelector('[data-shopping-remove="b"]'));
    await keyboardClick(button(target, 'data-notice-action'));
    await settle();
    const active = document.activeElement;
    assert.equal(active?.dataset?.shoppingEntry, 'b');
  });

  it('puts focus on the recipe row after a keyboard Dismiss on the library', async () => {
    const { target } = await start({ entries: [] });
    await click(addButton(target, 'b'));
    await keyboardClick(button(target, 'data-notice-dismiss'));
    await settle();
    assert.equal(document.activeElement?.closest('[data-recipe-id]')?.dataset.recipeId, 'b');
  });

  it('announces once: the notice is the only live region, drawn afresh for each change', async () => {
    const { target } = await start({ entries: [] });
    await click(addButton(target, 'b'));
    const first = noticeOf(target);
    assert.equal(first.getAttribute('role'), 'status');
    assert.equal(Boolean(first.parentElement.closest('[role="status"], [aria-live]')), false);
    await click(addButton(target, 'c'));
    assert.equal(noticeOf(target) === first, false);
  });

  it('keeps focus in the details after a keyboard Undo while they cover the page', async () => {
    const { target } = await startCovered();
    await keyboardClick(button(target, 'data-notice-action'));
    await settle();
    assert.equal(Boolean(document.activeElement?.closest('[data-crafting-detail]')), true);
  });

  it('View list closes details that cover the page, and lands on the list', async () => {
    const { target, store } = await startCovered();
    await keyboardClick(button(target, 'data-notice-second-action'));
    await settle();
    assert.equal(store.screen, 'shopping');
    assert.equal(Boolean(target.querySelector('[data-crafting-detail]')), false);
    assert.equal(document.activeElement?.dataset?.shoppingEntry, 'b');
  });

  it('keeps the notice of a keyboard change until the pointer is used', async () => {
    const { target } = await start({ entries: [] });
    await keyboardClick(addButton(target, 'b'));
    elapse();
    assert.ok(noticeOf(target), 'the wait alone does not take it');
    target.querySelector('[data-recipe-id]').dispatchEvent(new Event('pointerdown', DOWN));
    flushSync();
    assert.equal(Boolean(noticeOf(target)), false);
  });

  it('undoes on Ctrl+Z or Cmd+Z from a row, and keeps the key from the window', async () => {
    for (const modifier of ['ctrlKey', 'metaKey']) {
      const { target, store } = await start({ entries: [] });
      await keyboardClick(addButton(target, 'b'));
      const event = await press(addButton(target, 'b'), { key: 'z', [modifier]: true });
      assert.deepEqual(store.shoppingEntries, []);
      assert.equal(event.defaultPrevented, true);
      assert.equal(event.reachedWindow, false);
      harness.remount();
    }
  });

  it('leaves Ctrl+Z alone in a text field, and with no notice standing', async () => {
    const { target, store } = await start({ entries: [] });
    const idle = await press(addButton(target, 'b'), { key: 'z', ctrlKey: true });
    assert.equal(idle.defaultPrevented, false);
    await keyboardClick(addButton(target, 'b'));
    const search = target.querySelector(':scope .crafting-browser-search input');
    const typed = await press(search, { key: 'z', ctrlKey: true });
    assert.equal(typed.defaultPrevented, false);
    assert.equal(store.shoppingEntries.length, 1);
  });

  it('is dismissed by Escape inside it, which goes no further', async () => {
    const { target, store } = await start({ entries: [] });
    await keyboardClick(addButton(target, 'b'));
    const event = await press(button(target, 'data-notice-action'), { key: 'Escape' });
    assert.equal(Boolean(noticeOf(target)), false);
    assert.equal(event.reachedWindow, false);
    assert.equal(store.shoppingEntries.length, 1, 'dismissing undoes nothing');
  });

  it('puts focus on the row after a pointer Undo too, without scrolling to it', async () => {
    const { target } = await start({ entries: [] });
    await click(addButton(target, 'b'));
    const undo = button(target, 'data-notice-action');
    undo.dispatchEvent(new Event('pointerdown', DOWN));
    const asked = [];
    const open = target.querySelector(':scope [data-recipe-id="b"] button');
    const focus = open.focus.bind(open);
    open.focus = (options) => {
      asked.push(options?.preventScroll);
      focus();
    };
    await click(undo);
    await settle();
    assert.equal(document.activeElement === open, true);
    assert.deepEqual(asked, [true]);
  });

  it('does not take focus when it appears', async () => {
    const { target } = await start({ entries: [] });
    addButton(target, 'b').focus();
    await click(addButton(target, 'b'));
    assert.equal(region(target).contains(document.activeElement), false);
  });
});
