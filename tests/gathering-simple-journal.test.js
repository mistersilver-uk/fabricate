/**
 * A Simple run with the check off reads in the Journal as a legacy straight run does: a no-roll
 * summary over its recorded results, while its own history keeps the mode it ran in.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { presentHistory } from '../src/ui/svelte/apps/journal/historyPresentation.js';

import { gatheringFixture, runRealGatheringAttempt } from './helpers/real-gathering-attempt.js';

const SCRAP = { id: 'scrap', name: 'Scrap', difficulty: 1 };
const RESULTS = [{ id: 'g', name: 'G', results: [{ id: 'r', componentId: 'scrap', quantity: 2 }] }];

/** One immediate run of a task stamped as composition stamps it, projected for the Journal. */
async function journalEntry(mode, stamp = {}) {
  const fixture = gatheringFixture({ mode, components: [SCRAP], resultGroups: RESULTS });
  Object.assign(fixture.task, stamp);
  const result = await runRealGatheringAttempt(fixture);
  assert.equal(result.error, null);
  return { record: result.record, entry: result.project() };
}

test('a Simple run records simple and reads as a straight run does', async () => {
  const straight = await journalEntry('straight');
  const simple = await journalEntry('simple', { checkEnabled: false });

  assert.deepEqual(simple.record.resolutionSnapshot, { kind: 'none', mode: 'simple' });
  assert.equal(simple.entry.gatheringYield.mode, 'simple');
  assert.equal(
    straight.entry.gatheringYield.mode,
    'straight',
    'an old straight run keeps straight'
  );
  assert.deepEqual(
    simple.entry.gatheringYield.entries ?? null,
    straight.entry.gatheringYield.entries ?? null
  );
  const localize = (key) => key;
  assert.deepEqual(
    presentHistory(simple.entry, localize).summary,
    presentHistory(straight.entry, localize).summary
  );
  assert.equal(presentHistory(simple.entry, localize).summary.kind, 'none');
});

/** The Journal listing of one run of `mode`, `selectionMode` and `timeRequirement`, unmatured. */
async function journalListing(mode, { selectionMode = 'targeted', timeRequirement = null } = {}) {
  const fixture = gatheringFixture({
    mode,
    components: [SCRAP],
    resultGroups: RESULTS,
    selectionMode,
    timeRequirement,
  });
  if (mode === 'simple') fixture.task.checkEnabled = false;
  const result = await runRealGatheringAttempt(fixture);
  assert.equal(result.error, null);
  const builder = new RunJournalBuilder({
    gatheringRunSource: new GatheringRunManager(),
    getSystem: () => fixture.system,
    getGatheringTask: () => fixture.task,
    isGatheringIdentityHidden: (args) => result.engine.isHistoricalBlindIdentityHidden(args),
    getResultItem: () => null,
    getComponent: () => null,
    localize: (key) => key,
    nowWorldTime: () => 100,
  });
  return builder.buildListing({ actor: result.actor, viewer: { id: 'user-gathering' } });
}

test('a waiting timed Simple run previews its results as a waiting straight run does', async () => {
  const timeRequirement = { minutes: 1 };
  const [simple] = (await journalListing('simple', { timeRequirement })).activeRuns;
  const [straight] = (await journalListing('straight', { timeRequirement })).activeRuns;
  assert.equal(simple.gatheringYield.mode, 'simple');
  assert.ok(simple.gatheringYield.entries.length > 0, 'the result set is previewed');
  assert.deepEqual(
    { ...simple.gatheringYield, mode: 'straight' },
    straight.gatheringYield,
    'and in the same shape'
  );
});

test('a blind Simple run reveals nothing a blind straight run does not', async () => {
  const simple = await journalListing('simple', { selectionMode: 'blind' });
  const straight = await journalListing('straight', { selectionMode: 'blind' });
  assert.equal(simple.history.length, 1);
  assert.equal(JSON.stringify(simple).includes('simple'), false, 'the mode is not exposed');
  assert.deepEqual(simple.history, straight.history);
});
