/**
 * The Journal's live preview of a Routed gathering run: a tier the engine refuses reads that it
 * needs setup, an ordinary empty tier that it yields nothing, and a tier with no band draws none.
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
  tmpPrefix: 'fabricate-journal-yield-preview-routed-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/GatheringYieldPreview.svelte',
});

const TIERS = [
  { id: 'meagre', name: 'Meagre', band: '<10', fail: true, yields: [] },
  { id: 'rich', name: 'Rich', band: '≥10', fail: false, refused: true, yields: [] },
  { id: 'only', name: 'Only', band: '', fail: false, yields: [] },
];

describe("the Journal's live preview of a Routed run", () => {
  before(async () => {
    await harness.setup();
    installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('says a refused outcome needs setup, an empty one that it yields nothing', async () => {
    const root = await harness.mount({
      run: { id: 'run-1', activityKind: 'gathering' },
      gatheringYield: { mode: 'routed', entries: [], roll: null, tiers: TIERS },
    });
    const empty = (id) =>
      root.querySelector(`[data-outcome-tier="${id}"] [data-outcome-empty]`).textContent.trim();
    assert.equal(empty('meagre'), localized('FABRICATE.App.Journal.Yields.None'));
    assert.equal(empty('rich'), localized('FABRICATE.App.Gathering.Detail.OutcomeNeedsSetup'));
    const band = (id) => root.querySelector(`[data-outcome-tier="${id}"] [data-outcome-band]`);
    assert.ok(band('meagre'), 'a bounded tier draws its band');
    assert.equal(band('only'), null, 'a tier with no band draws none');
  });
});
