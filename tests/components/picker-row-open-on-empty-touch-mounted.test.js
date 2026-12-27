/**
 * `PickerRow`'s `openOnEmpty` under touch and after a choice: a tap opens the list and a tap on an
 * option picks it, a touch scroll in the panel neither picks nor closes, a choice or Escape keeps
 * the list shut until ArrowDown, and an empty query's list states its count once.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  PICKER_ROW_MODULES,
  SURFACES,
  rowMounter,
  settle,
  type,
  unnamed,
} from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-open-on-empty-touch-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
let restoreI18n;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const ENTRIES = Object.freeze([
  { id: 'c-oak', label: 'Oak Bark', icon: 'fas fa-cube' },
  { id: 'c-ash', label: 'Ash', icon: 'fas fa-cube' },
  { id: 'c-ore', label: 'Iron Ore', icon: 'fas fa-cube' },
]);

async function open({ openOnEmpty = true } = {}) {
  const mounted = await mountRow(SURFACES['gathering task result'], unnamed('component'), {
    catalogue: { component: ENTRIES },
    openOnEmpty,
  });
  const input = mounted.target.querySelector('input[data-recipe-option-search]');
  const doc = mounted.target.ownerDocument;
  const option = (id) => doc.querySelector(`[data-recipe-option-suggestion="${id}"]`);
  const listed = () =>
    [...doc.querySelectorAll('[data-recipe-option-suggestion]')].map((node) =>
      node.getAttribute('data-recipe-option-suggestion')
    );
  const key = async (name) => {
    input.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    );
    await settle();
  };
  const status = () => mounted.target.querySelector('[data-recipe-option-listed]');
  return { ...mounted, input, doc, option, listed, key, status };
}

function pointer(node, type) {
  const event = new globalThis.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'pointerType', { value: 'touch' });
  node.dispatchEvent(event);
  return event;
}

/** A finger lifted where it landed: the pointer pair, the compatibility mousedown, focus, click. */
async function tap(node) {
  pointer(node, 'pointerdown');
  pointer(node, 'pointerup');
  const press = new globalThis.window.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  node.dispatchEvent(press);
  if (!press.defaultPrevented && typeof node.focus === 'function') node.focus();
  node.click();
  await settle();
}

/** A finger dragged to scroll: the browser cancels the pointer and sends no mouse event or click. */
async function touchScroll(list, from) {
  pointer(from, 'pointerdown');
  pointer(from, 'pointermove');
  pointer(from, 'pointercancel');
  list.scrollTop = 40;
  list.dispatchEvent(new globalThis.window.Event('scroll'));
  await settle();
}

describe('an opted-in name field under touch', () => {
  it('opens on a tap, and a tap on an option picks it', async () => {
    const { input, option, listed, changes } = await open();
    await tap(input);
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore']);
    await tap(option('c-ash'));
    assert.equal(changes.at(-1)?.[0]?.id, 'c-ash');
  });

  it('neither picks nor closes on a touch scroll inside the panel', async () => {
    const { input, doc, option, listed, changes } = await open();
    await tap(input);
    await touchScroll(doc.querySelector('[role="listbox"]'), option('c-oak'));
    assert.deepEqual(changes, []);
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore']);
  });
});

describe('an opted-in name field after it closes', () => {
  it('keeps the list shut after a choice until ArrowDown', async () => {
    const { input, option, listed, changes, key } = await open();
    input.focus();
    await settle();
    option('c-ore').click();
    await settle();
    assert.equal(changes.at(-1)?.[0]?.id, 'c-ore');
    assert.deepEqual(listed(), []);
    await key('ArrowDown');
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore']);
  });

  it('keeps the list shut after a typed choice clears its query', async () => {
    const { input, option, listed, changes } = await open();
    await type(input, 'ash');
    option('c-ash').click();
    await settle();
    assert.equal(changes.at(-1)?.[0]?.id, 'c-ash');
    assert.equal(input.value, '');
    assert.deepEqual(listed(), []);
  });

  it('empties an unmatched query on Escape and keeps the list shut', async () => {
    const { input, listed, key } = await open();
    await type(input, 'zzz');
    await key('Escape');
    assert.equal(input.value, '');
    assert.deepEqual(listed(), []);
  });
});

describe('the count an opted-in field states', () => {
  it('states the count while an empty query lists, and nothing once typed or closed', async () => {
    const { input, status, key } = await open();
    assert.equal(status().getAttribute('role'), 'status');
    assert.equal(status().textContent, '');
    input.focus();
    await settle();
    assert.equal(
      status().textContent,
      rendered('FABRICATE.Common.Picker.ListedOnEmpty', { count: '3' })
    );
    await type(input, 'o');
    assert.equal(status().textContent, '');
    await type(input, '');
    await key('Escape');
    assert.equal(status().textContent, '');
  });

  it('draws no status without the opt-in', async () => {
    const { input, status } = await open({ openOnEmpty: false });
    input.focus();
    await settle();
    assert.ok(status() === null);
  });
});
