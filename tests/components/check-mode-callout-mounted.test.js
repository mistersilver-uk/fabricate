/** The Checks mode callout's outcome-tier fact, mounted: singular at exactly one. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { CHECK_EDITOR_RAW_MODULES } from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const CALLOUT_PATH = 'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte';
const MODE = 'FABRICATE.Admin.Manager.Checks.Mode';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-check-mode-callout-',
  rawModules: CHECK_EDITOR_RAW_MODULES,
  compiledModules: ['src/ui/svelte/components/Button.svelte', CALLOUT_PATH],
  componentPath: CALLOUT_PATH,
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('CheckModeCallout outcome-tier fact', () => {
  for (const [outcomeCount, key] of [
    [0, 'OutcomesTiers'],
    [1, 'OutcomesTier'],
    [2, 'OutcomesTiers'],
  ]) {
    it(`reads ${key} at ${outcomeCount}`, async () => {
      const root = await harness.mount({
        activity: 'crafting',
        mode: 'routedByCheck',
        outcomeCount,
      });
      const value = root.querySelector(':scope [data-checks-mode-fact="outcomes"] b');
      assert.ok(Boolean(value), 'the outcomes fact renders its value');
      assert.equal(value.textContent.trim(), rendered(`${MODE}.${key}`, { count: outcomeCount }));
    });
  }
});

describe('CheckModeCallout mode button', () => {
  it('is named for where it goes, and opens it', async () => {
    const opened = [];
    const root = await harness.mount({
      activity: 'gathering',
      mode: 'routed',
      onOpenMode: () => {
        opened.push('mode');
      },
    });
    const button = root.querySelector('[data-checks-mode-open]');
    assert.equal(button.getAttribute('aria-label'), rendered(`${MODE}.OpenResolutionModeLabel`));
    button.click();
    assert.deepEqual(opened, ['mode']);
  });
});
