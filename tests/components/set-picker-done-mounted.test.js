/**
 * `SetPicker`'s `choose` footer: `doneLabel` draws a count and one Done button that closes the
 * panel and returns focus to its opener, `chosenTemplate` words the count, and `matchMeta` lets a
 * query find an option by its second line. Asserted by hook and prop, never by the English the
 * picker supplies. Limit: happy-dom lays out nothing, so the footer's look is the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { rendered } from '../helpers/localizedCopy.js';
import { withKeyedI18n } from '../helpers/recipeEditCopy.js';
import {
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-set-picker-done-',
  rawModules: [...SEARCHABLE_POPOVER_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: [
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/Avatar.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/SetPicker.svelte',
  ],
  componentPath: 'src/ui/svelte/components/SetPicker.svelte',
});

const PEOPLE = [
  { id: 'ada', label: 'Ada', meta: 'The Lanterns' },
  { id: 'bo', label: 'Bo', meta: 'The Lanterns' },
  { id: 'cy', label: 'Cy', meta: 'Night Watch' },
];

withKeyedI18n(harness);
before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

async function settle() {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

async function mountPicker(props = {}) {
  const calls = [];
  const root = await harness.mount({
    options: PEOPLE,
    ariaLabel: 'Members',
    commit: 'choose',
    onChange: (next) => {
      calls.push(next);
    },
    ...props,
  });
  const q = (selector) => root.querySelector(selector);
  const panel = () => q('.fabricate-set-picker-popover');
  return {
    root,
    calls,
    panel,
    trigger: () => q('.fabricate-set-picker .fabricate-picker > button'),
    footer: () => panel()?.querySelector('[data-set-picker-footer]'),
    status: () => panel()?.querySelector(':scope .fabricate-set-picker-selected'),
    done: () => panel()?.querySelector('[data-set-picker-done]'),
    field: () => panel()?.querySelector('input'),
    option: (id) => panel()?.querySelector(`[role="option"][title="${id}"]`),
    rows: () =>
      [...(panel()?.querySelectorAll('[role="option"]') ?? [])].map((row) =>
        row.getAttribute('title')
      ),
    async open() {
      this.trigger().click();
      await settle();
    },
    async type(query) {
      this.field().value = query;
      this.field().dispatchEvent(new globalThis.Event('input', { bubbles: true }));
      await settle();
    },
  };
}

async function press(key, shiftKey = false) {
  const event = new globalThis.KeyboardEvent('keydown', {
    key,
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  document.activeElement.dispatchEvent(event);
  await settle();
  return event;
}

describe('SetPicker choose footer (mounted)', () => {
  it('draws no footer without doneLabel, and none for a blank or non-string one', async () => {
    for (const doneLabel of [undefined, '', ' '.repeat(3), 7, null, {}, ['Done']]) {
      const picker = await mountPicker({ doneLabel });
      await picker.open();
      assert.ok(picker.panel(), 'the panel opens');
      assert.ok(picker.footer() === null || picker.footer() === undefined, String(doneLabel));
      harness.remount();
    }
  });

  it('draws no footer in the staged form, and keeps its own Apply footer', async () => {
    const picker = await mountPicker({
      commit: 'staged',
      doneLabel: 'Done',
      chosenTemplate: '{count} in',
    });
    await picker.open();
    assert.ok(!picker.done(), 'no Done');
    assert.ok(picker.panel().querySelector('[data-set-picker-apply]'), 'Apply is drawn');
    assert.notEqual(picker.status().textContent.trim(), '0 in');
  });

  it('draws the count and Done by doneLabel, announced politely, below the list', async () => {
    const picker = await mountPicker({ doneLabel: 'Finished', value: ['ada'] });
    await picker.open();
    assert.equal(picker.done().textContent.trim(), 'Finished');
    assert.equal(picker.done().tagName, 'BUTTON');
    assert.equal(picker.status().getAttribute('role'), 'status');
    assert.equal(
      picker.status().textContent.trim(),
      rendered('FABRICATE.Common.SetPicker.Selected', { count: 1 })
    );
    const list = picker.panel().querySelector('[role="listbox"]');
    assert.ok(
      list.compareDocumentPosition(picker.footer()) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      'the footer follows the list'
    );
  });

  it('words the count by chosenTemplate and updates it as choices are written', async () => {
    let picker = await mountPicker({
      doneLabel: 'Done',
      chosenTemplate: '{count} chosen',
      value: ['ada'],
    });
    await picker.open();
    assert.equal(picker.status().textContent.trim(), '1 chosen');
    harness.remount();
    picker = await mountPicker({ doneLabel: 'Done', chosenTemplate: '{count} chosen', value: [] });
    await picker.open();
    picker.option('Bo').click();
    await settle();
    assert.deepEqual(picker.calls, [['bo']], 'the choice is written at once');
    await harness.setProps({ value: ['bo'] });
    assert.equal(picker.status().textContent.trim(), '1 chosen');
    await harness.setProps({ value: ['bo', 'cy'] });
    assert.equal(picker.status().textContent.trim(), '2 chosen');
  });

  it('closes on Done without writing, and returns focus to the dashed Add', async () => {
    const picker = await mountPicker({ doneLabel: 'Done', value: ['ada'] });
    await picker.open();
    picker.done().focus();
    picker.done().click();
    await settle();
    assert.ok(!picker.panel(), 'the panel closed');
    assert.deepEqual(picker.calls, [], 'Done writes nothing');
    assert.ok(document.activeElement === picker.trigger(), 'focus returns to the Add');
  });

  it('keeps the query field and list working with the footer there', async () => {
    const picker = await mountPicker({ doneLabel: 'Done' });
    await picker.open();
    assert.deepEqual(picker.rows(), ['Ada', 'Bo', 'Cy']);
    await picker.type('b');
    assert.deepEqual(picker.rows(), ['Bo']);
    assert.ok(picker.footer(), 'the footer stays while the list is filtered');
    await picker.type('zzz');
    assert.deepEqual(picker.rows(), []);
    assert.ok(picker.done(), 'and when nothing matches');
  });

  it('reaches Done by Tab, and Tab from Done closes onto the Add while Shift+Tab stays inside', async () => {
    const picker = await mountPicker({ doneLabel: 'Done' });
    await picker.open();
    picker.field().focus();
    const fromField = await press('Tab');
    assert.equal(fromField.defaultPrevented, false);
    assert.ok(picker.panel(), 'Tab from the field leaves the panel open for Done');
    picker.done().focus();
    const back = await press('Tab', true);
    assert.equal(back.defaultPrevented, false, 'the browser moves back to the field');
    assert.ok(picker.panel(), 'Shift+Tab from Done stays in the panel');
    picker.done().focus();
    await press('Tab');
    assert.ok(!picker.panel(), 'Tab from the last stop closes');
    assert.ok(document.activeElement === picker.trigger(), 'focus is on the Add');
  });

  it('closes on Escape from the field and from Done, refocusing the Add', async () => {
    const picker = await mountPicker({ doneLabel: 'Done' });
    await picker.open();
    picker.field().focus();
    await press('Escape');
    assert.ok(!picker.panel());
    assert.ok(document.activeElement === picker.trigger());
    await picker.open();
    picker.done().focus();
    await press('Escape');
    assert.ok(!picker.panel());
    assert.ok(document.activeElement === picker.trigger());
  });
});

describe('SetPicker matchMeta (mounted)', () => {
  it('searches the label alone by default', async () => {
    const picker = await mountPicker();
    await picker.open();
    await picker.type('lantern');
    assert.deepEqual(picker.rows(), []);
  });

  it('lets the query find an option by its meta as well as its label under matchMeta', async () => {
    const picker = await mountPicker({ matchMeta: true });
    await picker.open();
    await picker.type('LANTERN');
    assert.deepEqual(picker.rows(), ['Ada', 'Bo']);
    await picker.type('cy');
    assert.deepEqual(picker.rows(), ['Cy']);
  });

  it('takes only the boolean true, coercing nothing', async () => {
    const picker = await mountPicker({ matchMeta: 'yes' });
    await picker.open();
    await picker.type('lantern');
    assert.deepEqual(picker.rows(), []);
  });
});
