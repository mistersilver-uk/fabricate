/** `/` in the Crafting view: it focuses the search where the window has focus, and nowhere else. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-view-keys-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
  rootClass: 'fabricate-app',
});

const press = (target, init = {}) => {
  const event = new globalThis.KeyboardEvent('keydown', {
    key: '/',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};

async function mountView() {
  const store = fakeCraftingStore({
    recipes: [recipe({ id: 'r1', name: 'Antitoxin' }), recipe({ id: 'r2', name: 'Barkskin' })],
  });
  const target = await harness.mount({
    services: { crafting: store, craftingSources: null, actorBar: null },
  });
  return {
    target,
    input: target.querySelector(':scope .crafting-browser-search input'),
    rowButton: target.querySelector(':scope [data-recipe-id="r1"] .crafting-recipe-row-main'),
  };
}

describe('CraftingView slash key', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('focuses the search from a row, and takes the key', async () => {
    const { input, rowButton } = await mountView();
    rowButton.focus();
    const event = press(rowButton);
    assert.ok(event.defaultPrevented, 'the key is taken');
    assert.ok(document.activeElement === input, 'the search has focus');
  });

  it('types the character while a text control has focus', async () => {
    const { input } = await mountView();
    input.focus();
    const event = press(input);
    assert.ok(!event.defaultPrevented, 'the key is left to the field');
    assert.ok(document.activeElement === input);
  });

  it('does nothing with a modifier held', async () => {
    const { input, rowButton } = await mountView();
    rowButton.focus();
    assert.ok(!press(rowButton, { ctrlKey: true }).defaultPrevented);
    assert.ok(document.activeElement !== input);
  });

  it('leaves the key to an open menu or list that holds focus', async () => {
    for (const role of ['listbox', 'menu']) {
      const { input, rowButton } = await mountView();
      rowButton.closest('[role="listitem"]').setAttribute('role', role);
      rowButton.focus();
      assert.ok(!press(rowButton).defaultPrevented, role);
      assert.ok(document.activeElement !== input, role);
      harness.remount();
    }
  });

  it('does nothing while a modal is open', async () => {
    const { target, input, rowButton } = await mountView();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    target.append(dialog);
    rowButton.focus();
    const event = press(rowButton);
    assert.ok(!event.defaultPrevented, 'the key is left alone');
    assert.ok(document.activeElement !== input);
  });

  it('is not heard when the window does not have focus', async () => {
    const { input } = await mountView();
    const event = press(document.body);
    assert.ok(!event.defaultPrevented, 'the key stays with Foundry');
    assert.ok(document.activeElement !== input);
  });
});
