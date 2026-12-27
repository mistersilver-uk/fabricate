/**
 * `PickerRow`'s `openOnEmpty`: an empty focused or clicked name field lists every offered entry in
 * catalogue order, typing filters it, Escape closes it until the next click, key or edit, Enter
 * with nothing highlighted commits nothing, and a row without it opens nothing on an empty query.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n } from '../helpers/localizedCopy.js';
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
  tmpPrefix: 'fabricate-picker-row-open-on-empty-',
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
  { id: 'c-hidden', label: 'Hidden Moss', icon: 'fas fa-cube', offered: false },
  { id: 'c-ore', label: 'Iron Ore', icon: 'fas fa-cube' },
]);

async function open({ entries = ENTRIES, openOnEmpty = true } = {}) {
  const mounted = await mountRow(SURFACES['gathering task result'], unnamed('component'), {
    catalogue: { component: entries },
    openOnEmpty,
  });
  const input = mounted.target.querySelector('input[data-recipe-option-search]');
  const doc = mounted.target.ownerDocument;
  const listed = () =>
    [...doc.querySelectorAll('[data-recipe-option-suggestion]')].map((node) =>
      node.getAttribute('data-recipe-option-suggestion')
    );
  const key = async (name) => {
    const event = new globalThis.window.KeyboardEvent('keydown', {
      key: name,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    await settle();
    return event;
  };
  return { ...mounted, input, doc, listed, key };
}

async function focusIn(input) {
  input.focus();
  await settle();
}

describe('a name field that lists its catalogue while empty', () => {
  it('lists every offered entry in catalogue order on focus, as an expanded listbox', async () => {
    const { input, doc, listed } = await open();
    await focusIn(input);
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore']);
    const list = doc.querySelector('[role="listbox"]');
    assert.ok(list !== null);
    assert.equal(input.getAttribute('role'), 'combobox');
    assert.equal(input.getAttribute('aria-expanded'), 'true');
    assert.equal(input.getAttribute('aria-controls'), list.id);
    assert.ok(input.getAttribute('aria-activedescendant') === null);
  });

  it('filters as typed, and lists the whole catalogue again once the query is emptied', async () => {
    const { input, listed } = await open();
    await type(input, 'ore');
    assert.deepEqual(listed(), ['c-ore']);
    await type(input, '');
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore']);
  });

  it('commits nothing on Enter with nothing highlighted, and the highlighted entry after ArrowDown', async () => {
    const { input, changes, key } = await open();
    await focusIn(input);
    await key('Enter');
    assert.deepEqual(changes, []);
    await key('ArrowDown');
    await key('Enter');
    assert.equal(changes.at(-1)?.[0]?.id, 'c-oak');
  });

  it('closes on Escape until a click, a down arrow or an edit opens it again', async () => {
    const { input, listed, key } = await open();
    await focusIn(input);
    const escape = await key('Escape');
    assert.equal(escape.defaultPrevented, true);
    assert.deepEqual(listed(), []);
    assert.equal(input.getAttribute('aria-expanded'), 'false');
    await key('Enter');
    assert.deepEqual(listed(), [], 'Enter does not reopen it');
    input.click();
    await settle();
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore'], 'a click reopens it');
    await key('Escape');
    await key('ArrowDown');
    assert.deepEqual(listed(), ['c-oak', 'c-ash', 'c-ore'], 'ArrowDown reopens it');
    await key('Escape');
    await type(input, 'a');
    assert.deepEqual(listed(), ['c-oak', 'c-ash'], 'an edit reopens it, filtered');
  });

  it('shows no no-matches note over an empty catalogue', async () => {
    const { input, doc } = await open({ entries: [] });
    await focusIn(input);
    assert.ok(doc.querySelector('[data-recipe-option-no-matches]') === null);
    assert.ok(doc.querySelector('[role="listbox"]') === null);
  });

  it('lists a thousand entries whole, with no silent cut-off', async () => {
    const many = Array.from({ length: 1000 }, (_, index) => ({
      id: `c-${index}`,
      label: `Part ${String(index).padStart(4, '0')}`,
      icon: 'fas fa-cube',
    }));
    const { input, listed } = await open({ entries: many });
    await focusIn(input);
    const shown = listed();
    assert.equal(shown.length, 1000);
    assert.equal(shown.at(-1), 'c-999');
  });
});

describe('a name field without the opt-in', () => {
  it('opens nothing on an empty query, and a click opens nothing either', async () => {
    const { input, doc, listed } = await open({ openOnEmpty: false });
    await focusIn(input);
    input.click();
    await settle();
    assert.deepEqual(listed(), []);
    assert.ok(doc.querySelector('[role="listbox"]') === null);
    assert.equal(input.getAttribute('aria-expanded'), 'false');
  });

  it('empties a typed query on Escape, and a click then lists nothing', async () => {
    const { input, listed, key } = await open({ openOnEmpty: false });
    await focusIn(input);
    await type(input, 'ash');
    assert.deepEqual(listed(), ['c-ash']);
    await key('Escape');
    assert.deepEqual(listed(), []);
    assert.equal(input.value, '');
    input.click();
    await settle();
    assert.deepEqual(listed(), []);
  });
});
