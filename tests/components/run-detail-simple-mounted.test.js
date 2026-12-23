/** A Simple gathering run's detail reads as a straight run's does: no check, nothing to roll. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { makeGatheringRun } from '../helpers/journal-fixtures.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-run-detail-simple-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});
const journal = { busyRunId: '', execute() {} };
let restoreI18n;

/** The check card's text for a waiting gathering run whose yield records `mode`. */
async function checkCard(mode) {
  const run = makeGatheringRun({ gatheringYield: { mode, entries: [], roll: null, tiers: [] } });
  const root = await harness.mount({
    run,
    services: { journal, getWorldTimeComponents: () => null },
    journal,
  });
  const text = root.querySelector('[data-journal-summary-card="check"]')?.textContent ?? '';
  harness.remount();
  return text.replaceAll(/\s+/g, ' ').trim();
}

describe('RunDetail for a Simple gathering run', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('confirms no check for simple exactly as for straight, and not for d100', async () => {
    const noCheck = localized('FABRICATE.App.Journal.Summary.NoCheck');
    const simple = await checkCard('simple');
    assert.ok(simple.includes(noCheck), 'simple confirms no check');
    assert.equal(simple, await checkCard('straight'));
    assert.equal((await checkCard('d100')).includes(noCheck), false, 'negative control');
  });
});
