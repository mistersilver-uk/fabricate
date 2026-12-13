/** The failure-result policy card, mounted standalone. */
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
const KEYS = 'FABRICATE.Admin.Manager.Checks';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-failure-policy-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/checks/CheckFailurePolicy.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/CheckFailurePolicy.svelte',
});

describe('the failure policy names its records by the localized crafting nouns by default', () => {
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

  it('fills the per-record and always sentences when no noun is passed', async () => {
    const target = await harness.mount({ value: 'perRecord', onChange: () => {} });
    const record = rendered(`${KEYS}.RecordNoun.Crafting`);
    const records = rendered(`${KEYS}.RecordNoun.CraftingPlural`);
    const shown = target.textContent;
    assert.ok(shown.includes(rendered(`${KEYS}.FailureResults.PerRecord`, { record })));
    assert.ok(shown.includes(rendered(`${KEYS}.FailureResults.PerRecordDesc`, { record })));
    assert.ok(shown.includes(rendered(`${KEYS}.FailureResults.AlwaysDesc`, { records })));
  });
});
