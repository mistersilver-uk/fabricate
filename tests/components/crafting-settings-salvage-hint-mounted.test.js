/** The salvage mode card's caution, drawn only while salvage is on and a mode can be chosen. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { craftingSettingsMounter } from '../helpers/craftingSettingsMount.js';
import {
  CRAFTING_SETTINGS_COMPILED_MODULES,
  CRAFTING_SETTINGS_RAW_MODULES,
  CRAFTING_SETTINGS_ROUTE_MODEL,
} from '../helpers/craftingSettingsViewModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-settings-hint-',
  rawModules: [...CRAFTING_SETTINGS_RAW_MODULES],
  runeModules: [CRAFTING_SETTINGS_ROUTE_MODEL],
  compiledModules: [...CRAFTING_SETTINGS_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/manager/CraftingSettingsView.svelte',
});

describe('the salvage mode card caution', () => {
  let restoreI18n;
  let mountSettings;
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

  const cautionOf = (root) =>
    root
      .querySelector('[data-crafting-salvage-resolution-mode]')
      .querySelector('.manager-resolution-mode-note');

  it('reads while salvage is on', async () => {
    const { root } = await mountSettings({ system: { features: { salvage: true } } });
    assert.ok(Boolean(cautionOf(root)));
  });

  it('is absent while salvage is off, when no mode can be chosen', async () => {
    const { root } = await mountSettings({ system: { features: { salvage: false } } });
    assert.ok(!cautionOf(root));
  });
});
