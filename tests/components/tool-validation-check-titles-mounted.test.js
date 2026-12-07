/**
 * The Tool editor's Validation tab titles each of its five checks by its own key, in the order the
 * tab draws them, mounted under the app root's localizer as the manager mounts it.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { TOOL_TREE_COMPILED_MODULES, TOOL_TREE_RAW_MODULES } from '../helpers/toolMountModules.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-tool-check-titles-',
  rawModules: [
    ...TOOL_TREE_RAW_MODULES,
    'src/utils/scalars.js',
    'src/systems/characterModifierPrerequisiteCopy.js',
    'src/systems/characterPrerequisites.js',
    'src/utils/plainTextDescription.js',
    // Loaded for the root's localizer context, which nothing in this tree imports.
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    ...TOOL_TREE_COMPILED_MODULES,
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/EditorValidationSurface.svelte',
    'src/ui/svelte/apps/manager/scoped/ScopedValidationTab.svelte',
    'src/ui/svelte/apps/manager/tools/ToolValidationTab.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/tools/ToolValidationTab.svelte',
});

const EDITOR = 'FABRICATE.Admin.Manager.Tools.Editor';
const TOOL = Object.freeze({
  id: 'hammer',
  name: 'Hammer',
  registeredItemUuid: 'Item.hammer',
  originItemUuid: 'Item.hammer',
  enabled: true,
  breakage: { mode: 'limitedUses', maxUses: 5 },
  onBreak: { mode: 'destroy' },
  repairRequirements: [],
  prerequisites: { enabled: false, ids: [], gateMode: 'usability' },
  bonus: { enabled: false, expression: '' },
});

let restoreI18n;
let mountAsRoot;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
  const { mountWithLocalizer } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const { localize, foundryTooltips } = await harness.loadRawModule(
    'src/ui/svelte/util/foundryBridge.js'
  );
  // A root's own mount, handed the harness's: the tab's props stand in for the component.
  mountAsRoot = mountWithLocalizer(
    (props, options) => harness.mount(props, options),
    localize,
    foundryTooltips
  );
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('ToolValidationTab: each check is titled by its own key', () => {
  it('titles the five checks in drawn order, breakage group then requirements group', async () => {
    const root = await mountAsRoot({ tool: TOOL, validation: { valid: true, errors: [] } });
    const titles = [...root.querySelectorAll('[data-tool-validation-check]')].map((row) => [
      row.getAttribute('data-tool-validation-check'),
      row.querySelector('.manager-recipe-val-title').textContent,
    ]);
    assert.deepEqual(titles, [
      ['breakage', localized(`${EDITOR}.CheckBreakage`)],
      ['onBreak', localized(`${EDITOR}.CheckOnBreak`)],
      ['repair', localized(`${EDITOR}.CheckRepair`)],
      ['prerequisites', localized(`${EDITOR}.CheckPrerequisites`)],
      ['bonus', localized(`${EDITOR}.CheckBonus`)],
    ]);
  });
});
