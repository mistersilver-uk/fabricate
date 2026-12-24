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

/** One immediate run of a Simple task whose own check is on, rolled to `rollTotal`. */
async function rolledEntry(rollTotal, simple = {}) {
  const fixture = gatheringFixture({ mode: 'simple', components: [SCRAP], resultGroups: RESULTS });
  fixture.task.checkEnabled = true;
  fixture.system.gatheringCraftingCheck.simple = { rollFormula: '1d20', dc: 15, ...simple };
  const result = await runRealGatheringAttempt({ ...fixture, rollTotal });
  assert.equal(result.error, null);
  return { record: result.record, entry: result.project() };
}

test('a rolled Simple run reads as a check under its own label', async () => {
  const localize = (key) => key;
  for (const rollTotal of [18, 3]) {
    const { entry } = await rolledEntry(rollTotal);
    assert.equal(entry.gatheringYield.mode, 'simple');
    assert.equal(entry.gatheringYield.rolled, true);
    assert.equal(entry.gatheringYield.labelKey, 'FABRICATE.App.Journal.Mode.Standard');
    assert.ok(entry.gatheringYield.check, 'the executed check is projected');
    // A failed check reads in its outcome band, as a failed routed run does, with no summary.
    const summary = presentHistory(entry, localize).summary;
    assert.equal(summary?.kind ?? null, rollTotal === 18 ? 'check' : null);
  }
  const under = await rolledEntry(3, { evaluation: { product: 'sum', direction: 'under' } });
  assert.notEqual(
    under.entry.gatheringYield.labelKey,
    'FABRICATE.App.Journal.Mode.Standard',
    'a roll-under check is not labelled as a DC check'
  );
});

test('an unrolled Simple run carries no rolled flag', async () => {
  const { entry } = await journalEntry('simple', { checkEnabled: false });
  assert.equal(entry.gatheringYield.rolled, undefined);
  assert.equal(entry.gatheringYield.labelKey, undefined);
});

test('a blind rolled Simple run shows its player no mode, check or DC', async () => {
  const fixture = gatheringFixture({
    mode: 'simple',
    components: [SCRAP],
    resultGroups: RESULTS,
    selectionMode: 'blind',
  });
  fixture.task.checkEnabled = true;
  fixture.system.gatheringCraftingCheck.simple = { rollFormula: '1d20', dc: 17 };
  const result = await runRealGatheringAttempt({ ...fixture, rollTotal: 18 });
  assert.equal(result.error, null);
  const shown = JSON.stringify(result.project());
  assert.equal(shown.includes('simple'), false, 'the mode is not exposed');
  assert.equal(shown.includes('17'), false, 'the DC is not exposed');
  assert.equal(shown.includes('"check"'), false, 'no check block');
});

test("a versioned rolled Simple run's authority grade reads the same to its player and a GM", async () => {
  const player = { id: 'user-gathering', isGM: false };
  const gm = { id: 'user-gm', isGM: true };
  const fixture = gatheringFixture({ mode: 'simple', components: [SCRAP], resultGroups: RESULTS });
  fixture.task.checkEnabled = true;
  fixture.system.gatheringCraftingCheck.simple = { rollFormula: '1d20', dc: 15 };
  const resolvedCheckResult = { success: true, value: 18, data: { dc: 15, total: 18 } };
  const result = await runRealGatheringAttempt({
    ...fixture,
    viewer: player,
    versioned: true,
    resolvedCheckResult,
  });
  assert.equal(result.error, null);
  assert.equal(result.record.status, 'succeeded');
  const seen = [player, gm].map((projectionViewer) => result.project({ projectionViewer }));
  for (const entry of seen) {
    assert.equal(entry.gatheringYield.rolled, true);
    assert.equal(entry.gatheringYield.labelKey, 'FABRICATE.App.Journal.Mode.Standard');
  }
  assert.deepEqual(seen[0].gatheringYield.check, seen[1].gatheringYield.check);
});

test('a waiting Simple run never previews its Failure set as a possible yield', async () => {
  const failure = {
    id: 'f',
    name: 'Failure',
    role: 'failure',
    results: [{ id: 'rf', componentId: 'scrap', quantity: 9 }],
  };
  const listing = async (resultGroups) => {
    const fixture = gatheringFixture({
      mode: 'simple',
      components: [SCRAP],
      resultGroups,
      timeRequirement: { minutes: 1 },
    });
    fixture.task.checkEnabled = true;
    fixture.system.gatheringCraftingCheck.simple = { rollFormula: '1d20', dc: 15 };
    const result = await runRealGatheringAttempt(fixture);
    assert.equal(result.error, null);
    const builder = new RunJournalBuilder({
      gatheringRunSource: new GatheringRunManager(),
      getSystem: () => fixture.system,
      getGatheringTask: () => fixture.task,
      getResultItem: () => null,
      getComponent: () => null,
      localize: (key) => key,
      nowWorldTime: () => 100,
    });
    return builder.buildListing({ actor: result.actor, viewer: { id: 'user-gathering' } })
      .activeRuns[0].gatheringYield;
  };
  const withFailure = await listing([...RESULTS, failure]);
  assert.equal(withFailure.rolled, true, 'the waiting run will roll');
  assert.deepEqual(withFailure.entries, (await listing(RESULTS)).entries);
});
