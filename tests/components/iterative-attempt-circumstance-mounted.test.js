// Mounted coverage for the Actions taken table (#3212): a foreign row names its circumstance before
// "(other window)", and a row without a circumstance keeps "{action} (other window)".
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { installWorkpieceEnv, workpieceModel } from '../helpers/iterativeJournalListing.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-attempt-circumstance-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

const KEY = 'FABRICATE.App.Journal.Iterative.Attempts';

async function actionCell(run) {
  const root = await harness.mount({
    run,
    journal: {
      busyRunId: '',
      commandError: null,
      iterative: { noticeFor: () => null, isOtherWindow: () => true, materialPicks: () => ({}) },
    },
    services: { getWorldTimeComponents: () => null },
  });
  return root.querySelector(':scope [data-iterative-sessions] tbody tr th');
}

describe('The Actions taken table, an entry another window took', () => {
  before(async () => {
    await harness.setup();
    installWorkpieceEnv();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('puts "(other window)" after the circumstance', async () => {
    const run = workpieceModel('iterative-circumstance-ledger');
    assert.ok(Boolean(run.iterative.attempts[0].circumstance), 'the entry names a circumstance');
    const cell = await actionCell(run);
    assert.ok(
      Boolean(cell.closest('tr[data-iterative-session-other-window]')),
      'the row is hooked'
    );
    const marked = cell.querySelector('[data-iterative-session-circumstance]');
    assert.ok(Boolean(marked), 'the circumstance span is drawn');
    assert.match(marked.textContent, new RegExp(String.raw`${KEY}\.CircumstanceOtherWindow`));
    assert.doesNotMatch(marked.textContent, /Attempts\.OtherWindow/, 'no nested localize');
  });

  it('keeps "{action} (other window)" for an entry with no circumstance', async () => {
    const run = workpieceModel('iterative-sessions');
    const cell = await actionCell(run);
    assert.ok(!cell.querySelector('[data-iterative-session-circumstance]'));
    assert.match(cell.textContent, new RegExp(String.raw`${KEY}\.OtherWindow`));
  });
});
