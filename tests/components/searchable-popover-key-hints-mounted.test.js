/**
 * `SearchablePopover`'s `keyHints` row and `footerAction`, mounted under the app root's localizer
 * context as a Fabricate window mounts it: the row hints the key map the cursor really has, below
 * the caller's footer, and the action is handed the panel's close.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet, flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-key-hints-',
  rawModules: SEARCHABLE_POPOVER_RAW_MODULES,
  compiledModules: SEARCHABLE_POPOVER_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/components/SearchablePopover.svelte',
});

const GRID_HINTS = 'FABRICATE.Common.Picker.KeyHints.Grid';
const LIST_HINTS = 'FABRICATE.Common.Picker.KeyHints.List';
const ICONS = [
  { id: 'anvil', label: 'Anvil', icon: 'fas fa-hammer' },
  { id: 'beaker', label: 'Beaker', icon: 'fas fa-flask' },
];

let restoreI18n;
let mountAsRoot;
const chosen = [];

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
  const { mountWithLocalizer } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const { localize } = await harness.loadRawModule('src/ui/svelte/util/foundryBridge.js');
  // A root's own mount, handed the harness's: the picker's props stand in for the component.
  mountAsRoot = mountWithLocalizer((props, options) => harness.mount(props, options), localize);
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

/** Mount the picker the way a Fabricate root does, with the bridge's `localize` in context. */
const mountPicker = (props) =>
  mountAsRoot({
    options: ICONS,
    triggerLabel: 'Icon',
    panelLabel: 'Choose an icon',
    onSelect: (id) => {
      chosen.push(id);
    },
    ...props,
  });

const panel = () => harness.target.querySelector('.fabricate-picker-popover');
const hintRow = (open) => open.querySelector(':scope [data-popover-key-hints]');

/** Let Svelte's flush and the primitive's microtask-scheduled focus moves run. */
async function settle() {
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

async function openPanel() {
  harness.target.querySelector(':scope .fabricate-picker button').click();
  flushSync();
  await settle();
  return panel();
}

describe('`keyHints` and `footerAction`', () => {
  it('hints the key map the cursor really has, below the caller footer', async () => {
    const footer = createRawSnippet(() => ({ render: () => '<div data-test-footer></div>' }));
    for (const [props, key] of [
      [{ as: 'grid', columns: 4 }, GRID_HINTS],
      [{ as: 'grid', columns: 2 }, GRID_HINTS],
      [{}, LIST_HINTS],
      [{ as: 'grid', columns: 1 }, LIST_HINTS],
    ]) {
      await mountPicker({ ...props, keyHints: true, footer });
      const open = await openPanel();
      const row = hintRow(open);
      assert.equal(row.textContent.trim(), localized(key), JSON.stringify(props));
      assert.equal(row.querySelector('span').getAttribute('aria-hidden'), 'true');
      assert.ok(
        open.querySelector('[data-test-footer]').compareDocumentPosition(row) &
          globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
        'the row sits beneath the caller footer'
      );
      harness.remount();
    }
  });

  it('draws no row by default', async () => {
    await mountPicker({ as: 'grid', columns: 4 });
    assert.ok(!hintRow(await openPanel()), 'every new prop defaults off');
  });

  it('hands the footer action the panel`s close', async () => {
    const calls = [];
    chosen.length = 0;
    const footerAction = {
      label: 'Open catalogue',
      onActivate: (context) => {
        calls.push(context);
      },
    };
    await mountPicker({ keyHints: true, footerAction });
    const action = hintRow(await openPanel()).querySelector(
      'button.fabricate-picker-footer-action'
    );
    assert.equal(action.textContent.trim(), footerAction.label);
    assert.equal(action.getAttribute('data-keyboard-focus'), 'true');
    action.click();
    flushSync();
    assert.equal(calls.length, 1);
    assert.equal(typeof calls[0].close, 'function');
    assert.ok(panel(), 'the action alone does not close the panel');
    calls[0].close();
    await settle();
    assert.ok(!panel(), 'the close it was handed does');
    assert.deepEqual(chosen, [], 'and no option was chosen');
  });
});
