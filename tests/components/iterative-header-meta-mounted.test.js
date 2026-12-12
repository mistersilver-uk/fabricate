// Mounted coverage for the iterative Journal header: one "{system} · {mode}" fact, then the
// step and the session, drawn by the real RunDetail over the lab's real workpiece runs.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { installWorkpieceEnv, workpieceModel } from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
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

const ITERATIVE = 'FABRICATE.App.Journal.Iterative';
const META = `${ITERATIVE}.Meta`;

/** The builder's localizer: the keyed stand-in, read when it is called. */
const keyed = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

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
  let restoreI18n;
  before(async () => {
    await harness.setup();
    installWorkpieceEnv();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names the system and mode as one fact before the step and session', async () => {
    const run = workpieceModel('iterative-resume', { localize: keyed });
    const drawn = await facts(run);
    assert.equal(
      drawn[0],
      localized(`${META}.SystemMode`, {
        system: run.names.subtitle,
        mode: run.resolutionModeLabel,
      })
    );
    assert.equal(drawn[1], localized(`${META}.StepOf`, { index: 1, count: 2 }));
    assert.equal(drawn[2], localized(`${META}.SessionNext`, { session: 4 }));
    assert.equal(drawn.length, 3);
  });

  it('draws one fact, not a dangling dot, when the run names no system', async () => {
    const run = workpieceModel('iterative-resume', { localize: keyed });
    run.names = { ...run.names, subtitle: '' };
    const drawn = await facts(run);
    assert.equal(drawn[0], run.resolutionModeLabel);
    assert.ok(
      drawn.every((fact) => !mentions(fact, `${META}.SystemMode`)),
      'no joined fact without a system'
    );
  });

  it('keeps a long system name as one fact over the lab state', async () => {
    const run = workpieceModel('iterative-cards', { iterative: 'longSystemName', localize: keyed });
    const [lead] = await facts(run);
    assert.ok(lead.includes('Seven Burning Mountains'), 'the lab state names the long system');
    assert.ok(mentions(lead, `${META}.SystemMode`));
  });

  it('words the started-with caption as one all-of list of the counters it began with', () => {
    const run = workpieceModel('iterative-resume', { localize: keyed });
    const named = (counter, value) =>
      localized(`${ITERATIVE}.Counter.Named`, { counter, formula: null, value });
    const list = localized(`${ITERATIVE}.List.And`, {
      first: localized(`${ITERATIVE}.List.Comma`, {
        first: named('Shape', 0),
        next: named('Integrity', 12),
      }),
      last: named('Heat', 60),
    });
    assert.equal(
      run.iterative.meta.startedWith,
      localized(`${META}.StartedWith`, { counters: list })
    );
  });
});
