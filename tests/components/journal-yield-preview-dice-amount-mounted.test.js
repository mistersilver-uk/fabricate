/**
 * The Journal's live yield preview of a row with a dice amount: its quantity is the expression the
 * Journal maps beside the count, in d100 and in Simple, and a fixed row keeps its count.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-journal-yield-preview-dice-amount-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/GatheringYieldPreview.svelte',
});

const ENTRIES = [
  { id: 'rolled', name: 'Ore', qty: 2, chance: 40, threshold: 61, amountLabel: '1d4 + 1' },
  { id: 'fixed', name: 'Ore', qty: 2, chance: 40, threshold: 61 },
];
const quantity = (root, id) =>
  root.querySelector(`[data-yield-entry="${id}"] .fabricate-list-row-quantity`).textContent;

describe("a dice amount in the Journal's live yield preview", () => {
  before(async () => {
    await harness.setup();
    installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  for (const mode of ['d100', 'simple']) {
    it(`shows the expression as the quantity in ${mode}, and a fixed row its count`, async () => {
      const root = await harness.mount({
        run: { id: 'run-1', activityKind: 'gathering' },
        gatheringYield: { mode, entries: ENTRIES, roll: null, tiers: [] },
      });
      const key = 'FABRICATE.App.Journal.Quantity';
      assert.equal(quantity(root, 'rolled'), localized(key, { n: '1d4 + 1' }));
      assert.equal(quantity(root, 'fixed'), localized(key, { n: 2 }));
    });
  }
});
