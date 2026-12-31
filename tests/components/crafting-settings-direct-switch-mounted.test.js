/** Crafting Settings, mounted: a resolution mode switch with nothing to confirm needs one press. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { craftingSettingsMounter, flushRender, SUMMARY } from '../helpers/craftingSettingsMount.js';
import {
  CRAFTING_SETTINGS_COMPILED_MODULES,
  CRAFTING_SETTINGS_RAW_MODULES,
  CRAFTING_SETTINGS_ROUTE_MODEL,
} from '../helpers/craftingSettingsViewModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-crafting-settings-direct-',
  rawModules: [...CRAFTING_SETTINGS_RAW_MODULES],
  runeModules: [CRAFTING_SETTINGS_ROUTE_MODEL],
  compiledModules: [...CRAFTING_SETTINGS_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/manager/CraftingSettingsView.svelte',
});

describe('CraftingSettingsView: a switch with nothing to confirm', () => {
  let mountSettings;
  let restoreI18n;

  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    const { createCraftingSettingsRoute } = await harness.loadRuneModule(
      CRAFTING_SETTINGS_ROUTE_MODEL
    );
    mountSettings = craftingSettingsMounter(harness, createCraftingSettingsRoute);
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('is written by the press, draws no warning and leaves focus on the pressed radio', async () => {
    const { root, calls } = await mountSettings({ summary: { ...SUMMARY, migrated: 0 } });
    const card = root.querySelector('[data-crafting-resolution-mode-option="alchemy"]');
    card.click();
    flushSync();
    const warned = () => root.querySelector('[data-crafting-mode-change]') !== null;
    assert.equal(warned(), false, 'no warning while it saves');
    await flushRender();
    await flushRender();
    assert.deepEqual(
      calls.filter(([name]) => name === 'setResolutionMode'),
      [['setResolutionMode', 'alchemy']]
    );
    assert.equal(warned(), false, 'no warning once saved');
    const radio = card.querySelector('input[type="radio"]');
    assert.equal(radio.checked, true);
    assert.equal(root.ownerDocument.activeElement === radio, true, 'focus is on the radio');
  });
});
