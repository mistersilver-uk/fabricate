/** The progressive editor's record noun default, mounted standalone. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-progressive-record-noun-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: CHECK_EDITOR_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/manager/checks/ProgressiveCraftingCheckEditor.svelte',
});

describe('the progressive editor names its record by the localized crafting noun by default', () => {
  let restore;
  before(async () => {
    await harness.setup();
    restore = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restore();
    harness.teardown();
  });

  it('fills the per-record rule sentence when no noun is passed', async () => {
    const target = await harness.mount({
      value: { rollFormula: '1d20', awardMode: 'equal' },
      appliedModifiers: [{ id: 'm-dex', name: 'Dexterity', icon: 'fas fa-feather' }],
      modifierPolicy: 'bySubject',
      section: '',
    });
    const rule = target.querySelector('[data-check-formula-rule="bySubject"]');
    assert.equal(
      rule.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Checks.Crafting.ResolvedBySubject', {
        record: rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.Crafting'),
      })
    );
  });
});
