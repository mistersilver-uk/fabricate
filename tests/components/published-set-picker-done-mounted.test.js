/**
 * The published `SetPicker`'s `doneLabel`, `chosenTemplate` and `matchMeta` on Fabricate's real
 * Svelte runtime: the footer a `choose` mount draws and the Done that closes it onto its opener,
 * the options ignored in `staged`, a mount with and without them, the search finding a member by
 * `meta`, and a picker inside a published Modal that traps focus, where Tab from Done leaves the
 * panel and Escape closes the panel before the dialog.
 * Limit: happy-dom lays out nothing, so the footer's look is the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-set-picker-done-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let handles;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
  handles = [];
});

afterEach(() => {
  for (const handle of handles) handle.destroy();
  for (const shell of targets) shell.remove();
  assert.ok(!document.querySelector('[role="listbox"]'), 'no list outlives its mount');
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const PEOPLE = Object.freeze([
  { id: 'ada', label: 'Ada', meta: 'The Lanterns' },
  { id: 'bo', label: 'Bo', meta: 'The Lanterns' },
  { id: 'cy', label: 'Cy', meta: 'Night Watch' },
]);

function mountPicker(props = {}, target = fabricateTarget(targets), overlayHost = undefined) {
  const change = recorder();
  const all = {
    options: PEOPLE,
    value: ['ada'],
    label: 'Members',
    commit: 'choose',
    onChange: change.record,
    ...props,
  };
  const handle = ui().mount('SetPicker', { target, props: all, overlayHost });
  handles.push(handle);
  flushSync();
  return { target, handle, props: all, calls: change.calls };
}

const panel = () => document.querySelector('.fabricate-set-picker-popover');
const done = () => document.querySelector('[data-set-picker-done]');
const status = () => panel()?.querySelector(':scope .fabricate-set-picker-selected');
const rows = () =>
  [...document.querySelectorAll('[role="option"]')].map((row) => row.getAttribute('title'));
const addIn = (target) => target.querySelector(':scope .fabricate-picker > button');

async function open(target) {
  addIn(target).click();
  flushSync();
  await settle();
}

function press(element, key, init = {}) {
  const { KeyboardEvent } = element.ownerDocument.defaultView;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  element.dispatchEvent(event);
  flushSync();
  return event;
}

async function type(query) {
  const field = panel().querySelector('input');
  field.value = query;
  field.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  await settle();
}

describe('the published SetPicker choose footer', () => {
  it('draws the footer, the count and Done in a choose mount, writing nothing on Done', async () => {
    const { target, calls } = mountPicker({
      doneLabel: 'All done',
      chosenTemplate: '{count} here',
    });
    await open(target);
    assert.equal(done().textContent.trim(), 'All done');
    assert.equal(status().textContent.trim(), '1 here');
    done().focus();
    done().click();
    await settle();
    assert.ok(!panel(), 'the panel closed');
    assert.deepEqual(calls, [], 'Done writes nothing');
    assert.ok(document.activeElement === addIn(target), 'focus returns to the Add');
  });

  it('draws Fabricate’s English count where no chosenTemplate is passed, and follows an update', async () => {
    const { target, handle, props } = mountPicker({ doneLabel: 'Done' });
    await open(target);
    assert.equal(status().textContent.trim(), '1 selected');
    handle.update({ ...props, value: ['ada', 'bo'] });
    await settle();
    assert.equal(status().textContent.trim(), '2 selected');
  });

  it('draws nothing new without the options, or with a blank or non-string doneLabel', async () => {
    for (const doneLabel of [undefined, '', '  ', 3, true, ['Done']]) {
      const { target, handle } = mountPicker({ doneLabel });
      await open(target);
      assert.ok(panel(), 'the panel opens');
      assert.ok(panel().querySelector('[data-set-picker-footer]') === null);
      assert.ok(done() === null);
      handle.destroy();
      await settle();
    }
  });

  it('ignores both options in the staged form, which keeps its Apply footer', async () => {
    const { target } = mountPicker({
      commit: 'staged',
      doneLabel: 'Done',
      chosenTemplate: '{count} here',
    });
    await open(target);
    assert.ok(done() === null);
    assert.ok(panel().querySelector('[data-set-picker-apply]'));
    assert.ok(!status().textContent.includes('here'));
  });
});

describe('the published SetPicker matchMeta', () => {
  it('searches labels alone without it, and a second line too with true', async () => {
    const plain = mountPicker({});
    await open(plain.target);
    await type('lantern');
    assert.deepEqual(rows(), []);
    plain.handle.destroy();
    await settle();
    const metaMatch = mountPicker({ matchMeta: true });
    await open(metaMatch.target);
    await type('lantern');
    assert.deepEqual(rows(), ['Ada', 'Bo']);
  });
});

describe('the published SetPicker footer in a trapping Modal', () => {
  async function pickerInModal() {
    const target = fabricateTarget(targets, 'fabricate fabricate-app');
    const close = recorder();
    const modalHandle = ui().mount('Modal', {
      target,
      props: {
        title: 'Assign',
        closeLabel: 'Close',
        open: true,
        trapFocus: true,
        body: true,
        onClose: close.record,
      },
    });
    handles.push(modalHandle);
    flushSync();
    await settle();
    const dialog = document.querySelector('[data-manager-modal]');
    const body = modalHandle.slot('body');
    const picker = mountPicker({ doneLabel: 'Done' }, body, dialog);
    await open(picker.target);
    return { dialog, picker, closes: close.calls };
  }

  it('leaves the panel on Tab from Done, with the dialog still trapping', async () => {
    const { dialog, picker } = await pickerInModal();
    done().focus();
    press(done(), 'Tab');
    await settle();
    assert.ok(!panel(), 'Tab from the last stop closes the panel');
    assert.ok(document.activeElement === addIn(picker.target), 'focus is on the Add');
    assert.ok(dialog.isConnected, 'the dialog stays');
  });

  it('closes the panel on Escape before the dialog', async () => {
    const { dialog, closes } = await pickerInModal();
    done().focus();
    press(done(), 'Escape');
    await settle();
    assert.ok(!panel(), 'the panel closed');
    assert.deepEqual(closes, [], 'the dialog was not asked to close');
    assert.ok(dialog.isConnected);
    press(dialog.querySelector('[data-manager-modal-close]'), 'Escape');
    await settle();
    assert.equal(closes.length, 1, 'a later Escape in the dialog closes it');
  });
});
