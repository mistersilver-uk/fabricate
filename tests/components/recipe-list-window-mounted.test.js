/**
 * The library list draws in batches but works on the whole list: counts, the first batch, growth
 * near the end, key moves past what is drawn, and a reset only when the filter or search changes.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import {
  BATCH_STEP,
  FIRST_BATCH,
  nearEnd,
  renderedThrough,
} from '../../src/ui/svelte/apps/crafting/recipeListWindow.js';
import { recipe } from '../helpers/crafting-fixtures.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-list-window-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeBrowser.svelte',
  rootClass: 'fabricate-app',
});

const recipesOf = (count) =>
  Array.from({ length: count }, (_, index) =>
    recipe({ id: `r${index}`, name: `Recipe ${String(index).padStart(4, '0')}` })
  );
const rowsIn = (target) =>
  target.querySelectorAll(':scope [data-crafting-browser-list] [data-recipe-id]');
const countText = (target) =>
  target.querySelector(':scope [data-crafting-browser-count]').textContent;
const pressKey = (element, key, init = {}) => {
  const event = new globalThis.KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  element.dispatchEvent(event);
  return event;
};
/** The key handler awaits a tick before it moves focus. */
const settle = async () => {
  await tick();
  await tick();
};
const focusedId = () =>
  document.activeElement?.closest?.('[data-recipe-id]')?.getAttribute('data-recipe-id');

/** Give the list the height a browser would, so a scroll near its end asks for more. */
function sizeList(list, { scrollTop, clientHeight = 800 }) {
  Object.defineProperties(list, {
    scrollHeight: { get: () => list.children.length * 50, configurable: true },
    clientHeight: { value: clientHeight, configurable: true },
    scrollTop: { value: scrollTop, writable: true, configurable: true },
  });
}

describe('RecipeBrowser list window', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('words the count for one, for all, and for a narrowed list', async () => {
    const one = await harness.mount({ recipes: recipesOf(1), totalCount: 1 });
    assert.match(countText(one), /CountOne/);
    harness.remount();
    const all = await harness.mount({ recipes: recipesOf(5), totalCount: 5 });
    assert.match(countText(all), /Browser\.Count\b.*5/);
    harness.remount();
    const narrowed = await harness.mount({ recipes: recipesOf(3), totalCount: 5, search: 'x' });
    assert.match(countText(narrowed), /CountOf/);
    assert.match(countText(narrowed), /3/);
    assert.match(countText(narrowed), /5/);
  });

  it('counts the whole list while drawing only a first batch of a long one', async () => {
    const target = await harness.mount({ recipes: recipesOf(2000), totalCount: 2000 });
    assert.ok(rowsIn(target).length >= 50, 'at least 50 rows');
    assert.ok(rowsIn(target).length <= 2 * FIRST_BATCH, 'and far from 2,000');
    assert.match(countText(target), /2000/);
  });

  it('draws more rows as the list scrolls near its end, and not before', async () => {
    const target = await harness.mount({ recipes: recipesOf(2000), totalCount: 2000 });
    const list = target.querySelector('[data-crafting-browser-list]');
    const first = rowsIn(target).length;
    sizeList(list, { scrollTop: 0 });
    list.dispatchEvent(new globalThis.Event('scroll'));
    flushSync();
    assert.equal(rowsIn(target).length, first, 'the top of the list asks for nothing');
    sizeList(list, { scrollTop: first * 50 - 900 });
    list.dispatchEvent(new globalThis.Event('scroll'));
    flushSync();
    assert.ok(rowsIn(target).length > first, 'near the end asks for the next batch');
    assert.ok(rowsIn(target).length < 2000, 'a batch, not the rest');
  });

  it('draws a row on request, wherever it is in the list', async () => {
    const target = await harness.mount({ recipes: recipesOf(2000), totalCount: 2000 });
    assert.ok(!target.querySelector('[data-recipe-id="r1500"]'), 'not drawn at first');
    harness.component.ensureRendered(1500);
    await tick();
    assert.ok(Boolean(target.querySelector('[data-recipe-id="r1500"]')), 'drawn once asked for');
    assert.ok(rowsIn(target).length < 2000, 'without drawing the whole list');
  });

  it('moves one row down past the last drawn row, and focuses it', async () => {
    const target = await harness.mount({ recipes: recipesOf(400), totalCount: 400 });
    const last = rowsIn(target).length - 1;
    const button = rowsIn(target)[last].querySelector('.crafting-recipe-row-main');
    button.focus();
    const event = pressKey(button, 'ArrowDown');
    await settle();
    assert.ok(event.defaultPrevented, 'the key is taken');
    assert.equal(focusedId(), `r${last + 1}`, 'focus lands on the next row in the list');
    assert.ok(rowsIn(target).length > last + 1, 'which is now drawn');
  });

  it('enters the list from the search, steps back up, and leaves it at the top', async () => {
    const target = await harness.mount({ recipes: recipesOf(10), totalCount: 10 });
    const input = target.querySelector(':scope .crafting-browser-search input');
    input.focus();
    pressKey(input, 'ArrowDown');
    await settle();
    assert.equal(focusedId(), 'r0');
    const first = document.activeElement;
    pressKey(first, 'ArrowDown');
    await settle();
    assert.equal(focusedId(), 'r1');
    pressKey(document.activeElement, 'ArrowUp');
    await settle();
    assert.equal(focusedId(), 'r0');
    pressKey(document.activeElement, 'ArrowUp');
    await settle();
    assert.ok(document.activeElement === input, 'Up from the first row returns to the search');
  });

  it('leaves Down to an input method while it is composing', async () => {
    const target = await harness.mount({ recipes: recipesOf(3), totalCount: 3 });
    const input = target.querySelector(':scope .crafting-browser-search input');
    input.focus();
    const event = new globalThis.KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'isComposing', { value: true });
    input.dispatchEvent(event);
    await settle();
    assert.ok(!event.defaultPrevented);
    assert.ok(document.activeElement === input, 'focus stays in the search');
  });

  it('stops at the last row instead of wrapping', async () => {
    const target = await harness.mount({ recipes: recipesOf(3), totalCount: 3 });
    const button = target.querySelector(':scope [data-recipe-id="r2"] .crafting-recipe-row-main');
    button.focus();
    pressKey(button, 'ArrowDown');
    await settle();
    assert.equal(focusedId(), 'r2');
  });

  it('starts over when the filter token changes, and not when the listing reloads', async () => {
    const target = await harness.mount({
      recipes: recipesOf(400),
      totalCount: 400,
      resetToken: 0,
    });
    harness.component.ensureRendered(300);
    await settle();
    const grown = rowsIn(target).length;
    assert.ok(grown > FIRST_BATCH);
    const list = target.querySelector('[data-crafting-browser-list]');
    list.scrollTop = 500;

    await harness.setProps({ recipes: recipesOf(400) });
    assert.equal(rowsIn(target).length, grown, 'a reload of the same listing keeps the rows');
    assert.equal(list.scrollTop, 500, 'and the scroll');

    await harness.setProps({ resetToken: 1 });
    assert.ok(rowsIn(target).length <= FIRST_BATCH, 'a new filter returns to the first batch');
    assert.equal(list.scrollTop, 0, 'at the top');
  });

  it('reports the rows drawn, and starts from the count it is given', async () => {
    const seen = [];
    const target = await harness.mount({
      recipes: recipesOf(400),
      totalCount: 400,
      renderedRows: 150,
      onRenderedChange: (count) => {
        seen.push(count);
      },
    });
    assert.equal(rowsIn(target).length, 150, 'a returning page draws as many as it had');
    assert.equal(seen.at(-1), 150);
  });

  it('draws exactly one batch more for one step of growth', async () => {
    const target = await harness.mount({ recipes: recipesOf(2000), totalCount: 2000 });
    const list = target.querySelector('[data-crafting-browser-list]');
    const first = rowsIn(target).length;
    sizeList(list, { scrollTop: first * 50 - 900 });
    list.dispatchEvent(new globalThis.Event('scroll'));
    flushSync();
    assert.equal(rowsIn(target).length, first + BATCH_STEP);
  });

  it('starts over with no recipes at all, and shows the empty text', async () => {
    const target = await harness.mount({ recipes: [], totalCount: 0, resetToken: 0 });
    await harness.setProps({ resetToken: 1 });
    assert.ok(target.querySelector(':scope [data-crafting-browser-empty]') !== null);
    assert.ok(target.querySelector(':scope [data-crafting-browser-list]') === null);
  });

  it('steps up from the last row to the row before it', async () => {
    const target = await harness.mount({ recipes: recipesOf(3), totalCount: 3 });
    const button = target.querySelector(':scope [data-recipe-id="r2"] .crafting-recipe-row-main');
    button.focus();
    const event = pressKey(button, 'ArrowUp');
    await settle();
    assert.ok(event.defaultPrevented, 'the key is taken');
    assert.equal(focusedId(), 'r1');
  });

  it('leaves the arrow keys alone with Alt, Ctrl or Meta held', async () => {
    const target = await harness.mount({ recipes: recipesOf(3), totalCount: 3 });
    const input = target.querySelector(':scope .crafting-browser-search input');
    const button = target.querySelector(':scope [data-recipe-id="r1"] .crafting-recipe-row-main');
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
      input.focus();
      assert.ok(!pressKey(input, 'ArrowDown', { [modifier]: true }).defaultPrevented, modifier);
      button.focus();
      assert.ok(!pressKey(button, 'ArrowUp', { [modifier]: true }).defaultPrevented, modifier);
      await settle();
      assert.equal(focusedId(), 'r1', modifier);
    }
  });
});

describe('recipeListWindow', () => {
  it('asks for more only within reach of the end, at the boundary and not past it', () => {
    const at = (remaining) => ({ scrollTop: 0, clientHeight: 100, scrollHeight: 100 + remaining });
    assert.equal(nearEnd(at(400)), true);
    assert.equal(nearEnd(at(401)), false);
    assert.equal(nearEnd({ scrollTop: 0, clientHeight: 0, scrollHeight: 10 }), false);
  });

  it('keeps the count for an index that is not a row', () => {
    assert.equal(renderedThrough(60, NaN, 400), 60);
    assert.equal(renderedThrough(60, 400, 400), 60, 'the index equal to the total is past the end');
    assert.equal(renderedThrough(60, -1, 400), 60);
    assert.equal(renderedThrough(60, 399, 400), 400, 'the last row draws the list to its end');
    assert.equal(renderedThrough(60, 59, 400), 60, 'a drawn row changes nothing');
  });
});
