// Mounted coverage for the iterative Journal header (#3212): one "{system} · {mode}" fact, then the
// step and the session, drawn by the real RunDetail over the lab's real workpiece runs.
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
  tmpPrefix: 'fabricate-iterative-header-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

const facts = async (run) => {
  const root = await harness.mount({
    run,
    journal: { busyRunId: '', commandError: null },
    services: { getWorldTimeComponents: () => null },
  });
  return [...root.querySelectorAll(':scope .player-detail-header-meta > span')]
    .filter((el) => !el.className)
    .map((el) => el.textContent.trim());
};

describe('The iterative header meta', () => {
  before(async () => {
    await harness.setup();
    installWorkpieceEnv();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('names the system and mode as one fact before the step and session', async () => {
    const run = workpieceModel('iterative-resume');
    const drawn = await facts(run);
    assert.equal(
      drawn[0],
      `FABRICATE.App.Journal.Iterative.Meta.SystemMode:${JSON.stringify({
        system: run.names.subtitle,
        mode: run.resolutionModeLabel,
      })}`
    );
    assert.match(drawn[1], /Step 1 of 2/);
    assert.match(drawn[2], /Session 4 next/);
    assert.equal(drawn.length, 3);
  });

  it('draws one fact, not a dangling dot, when the run names no system', async () => {
    const run = workpieceModel('iterative-resume');
    run.names = { ...run.names, subtitle: '' };
    const drawn = await facts(run);
    assert.equal(drawn[0], run.resolutionModeLabel);
    assert.ok(
      drawn.every((fact) => !fact.includes('SystemMode')),
      'no joined fact without a system'
    );
  });

  it('keeps a long system name as one fact over the lab state', async () => {
    const run = workpieceModel('iterative-cards', { iterative: 'longSystemName' });
    const [lead] = await facts(run);
    assert.ok(lead.includes('Seven Burning Mountains'), 'the lab state names the long system');
    assert.ok(lead.includes('SystemMode'));
  });
});
