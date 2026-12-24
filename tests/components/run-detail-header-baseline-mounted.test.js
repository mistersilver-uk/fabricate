// Pins RunDetail's header meta facts for every run that is not iterative, so the
// header-meta extraction cannot move them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import {
  makeCraftingRun,
  makeGatheringRun,
  makeSucceededRun,
} from '../helpers/journal-fixtures.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const baseline = JSON.parse(
  readFileSync(resolve(repoRoot, 'tests/fixtures/runDetailNonIterativeBaseline.json'), 'utf8')
);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-run-detail-header-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

const services = () => ({
  journal: { busyRunId: '', execute() {} },
  getWorldTimeComponents: (at) => ({ day: 3, hour: 9, minute: 5, at }),
});

const CASES = {
  gathering: () =>
    makeGatheringRun({ gatheringYield: { mode: 'straight' }, resolutionModeLabel: 'Ignored' }),
  crafting: () => makeCraftingRun({ resolutionModeLabel: 'Check' }),
  finished: () => makeSucceededRun({ resolutionModeLabel: 'Check' }),
  noSubtitle: () =>
    makeCraftingRun({ names: { title: 'Brew', subtitle: '' }, resolutionModeLabel: '' }),
};

describe('RunDetail header meta, non-iterative runs (baseline)', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  for (const [name, build] of Object.entries(CASES)) {
    it(`${name} header facts match the baseline fixture`, async () => {
      const svc = services();
      const root = await harness.mount({ run: build(), services: svc, journal: svc.journal });
      const facts = [...root.querySelectorAll(':scope .player-detail-header-meta > span')]
        .filter((el) => !el.className)
        .map((el) => el.textContent.trim());
      assert.deepEqual(facts, baseline[name]);
    });
  }

  // The facts sit in one wrapping row with the chips, so each is marked for the separator the
  // header draws between two facts: without it a mode such as "No roll" reads as part of the system.
  it('marks every header fact for the separator drawn between two facts', async () => {
    const svc = services();
    const root = await harness.mount({
      run: CASES.gathering(),
      services: svc,
      journal: svc.journal,
    });
    const spans = [...root.querySelectorAll(':scope .player-detail-header-meta > span')];
    const facts = spans.filter((el) => el.hasAttribute('data-header-fact'));
    assert.deepEqual(
      facts.map((el) => el.textContent.trim()),
      baseline.gathering
    );
    assert.ok(facts.length >= 2, 'the gathering case has two facts to separate');
  });
});
