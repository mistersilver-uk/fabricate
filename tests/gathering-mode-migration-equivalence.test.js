/**
 * Replays the pinned mode-world golden after the `1.38.0` election: every task that keeps its mode
 * does exactly what it did, a converted task awards the same items as d100, a switched-off task is
 * refused and spends nothing, and a timed run started before the upgrade finishes in the mode it
 * started in.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { migrateGatheringRoutedTierIds } from '../src/migration/migrateGatheringRoutedTierIds.js';
import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { GATHERING_SYSTEM_MODE_VERSION } from '../src/systems/gatheringResolutionMode.js';

import { WORLD_CASES } from './fixtures/gatheringModeWorldCases.js';
import { runWorldAttempt } from './helpers/gatheringModeWorld.js';

const GOLDEN = JSON.parse(
  readFileSync(new URL('fixtures/gatheringModeWorldGolden.json', import.meta.url), 'utf8')
);

/** The election over the one-system world, written back in place, then the version moved. */
function upgrade(world) {
  const { config, system, environment } = world;
  const data = { systems: [system], gatheringConfig: config, environments: [environment] };
  const { _gatheringModeReport: report, ...changes } = migrateGatheringSystemModes(data);
  if (changes.gatheringConfig) config.systems = changes.gatheringConfig.systems;
  if (changes.systems) system.gatheringCraftingCheck = changes.systems[0].gatheringCraftingCheck;
  // The `1.39.0` pass the same upgrade runs next: each Routed set lists the tiers of its name.
  const ids = migrateGatheringRoutedTierIds({ systems: [system], gatheringConfig: config });
  if (ids.gatheringConfig) config.systems = ids.gatheringConfig.systems;
  if (ids.systems) system.gatheringCraftingCheck = ids.systems[0].gatheringCraftingCheck;
  world.migrationVersion = GATHERING_SYSTEM_MODE_VERSION;
  world.report = report;
}

/** `golden` with each published task's own reward selection removed: the released build projected
 * it, always the default here, and the `1.41.0` upgrade retired it for the system's rules. */
function withoutOwnRewardSelection(golden) {
  for (const entry of golden.published) {
    if (!entry.task) continue;
    assert.equal(
      entry.task.itemSelectionMode,
      'highestRankedDrop',
      'the golden awards its best row'
    );
    delete entry.task.itemSelectionMode;
  }
  return golden;
}

// Each task the election changes, by id: converted to d100, switched off, or resolved as Simple.
const CONVERTED = new Set(['mixed-straight']);
const SWITCHED_OFF = new Set(['tied-progressive']);
const SIMPLE = new Set(['straight-a', 'straight-b']);

/** A stored-mode runtime task also carries its check stamp and its sets' tier ids, which the
 * golden predates. */
function withoutCheckStamp(result) {
  for (const entry of result.published) {
    assert.equal(entry.task?.checkEnabled, true, 'a rolled mode is stamped with its check on');
    delete entry.task.checkEnabled;
  }
  return withoutTierIds(result);
}

/** `value` with every set's tier ids removed, as the golden was taken before they were stored. */
function withoutTierIds(value) {
  if (Array.isArray(value)) return value.map(withoutTierIds);
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value).filter(([key]) => key !== 'checkOutcomeIds');
  return Object.fromEntries(entries.map(([key, entry]) => [key, withoutTierIds(entry)]));
}

/** What a run keeps whatever mode it resolved in: outcome, awards, spend and depletion. */
const spend = ({ error, status, awards, stamina, nodes }) => ({
  error,
  status,
  awards,
  stamina,
  nodes,
});

for (const [index, worldCase] of WORLD_CASES.entries()) {
  test(`after the election: ${worldCase.label}`, async () => {
    for (const [position, attempt] of worldCase.attempts.entries()) {
      const label = `${worldCase.label}: ${attempt.taskId}${attempt.timed ? ', timed' : ''}`;
      const before = JSON.parse(GOLDEN[worldCase.label][position]);
      const after = await runWorldAttempt(worldCase, attempt, index, { upgrade });
      if (SWITCHED_OFF.has(attempt.taskId)) {
        const refused = [after.state, after.status, after.awards, after.stamina, after.nodes];
        assert.deepEqual(refused, ['MISSING_REFERENCE', null, [], { current: 5, max: 5 }, null]);
      } else if (CONVERTED.has(attempt.taskId) || SIMPLE.has(attempt.taskId)) {
        const mode = CONVERTED.has(attempt.taskId) ? 'd100' : 'simple';
        assert.equal(before.resolution.mode, 'straight', label);
        assert.equal(after.resolution.mode, mode, label);
        assert.deepEqual(spend(after), spend(before), label);
      } else {
        assert.deepEqual(withoutCheckStamp(after), withoutOwnRewardSelection(before), label);
      }
    }
  });
}

test('a timed run started before the upgrade finishes in its start mode', async () => {
  let timedRuns = 0;
  for (const [index, worldCase] of WORLD_CASES.entries()) {
    for (const [position, attempt] of worldCase.attempts.entries()) {
      if (!attempt.timed) continue;
      timedRuns += 1;
      const before = JSON.parse(GOLDEN[worldCase.label][position]);
      const after = await runWorldAttempt(worldCase, attempt, index, {
        upgrade,
        upgradeAt: 'mature',
        released: true,
      });
      const label = `${worldCase.label}: ${attempt.taskId}`;
      assert.deepEqual(withoutTierIds(after), withoutOwnRewardSelection(before), label);
    }
  }
  assert.ok(timedRuns >= 4, 'timed d100, routed, converted and Simple runs are covered');
});

/** `task` with its drops stored only under the legacy `itemDrops` key. */
function legacyStored(task) {
  const { dropRows, ...rest } = structuredClone(task);
  return { ...rest, itemDrops: dropRows };
}

test('drops stored under the legacy key are counted, kept and converted, never empty', async () => {
  const [d100A, d100B, straight] = WORLD_CASES.find((entry) => entry.label === 'mixed').tasks;
  const leftover = { id: 'old', componentId: 'gem', quantity: 1, dropRate: 100, enabled: true };
  const legacyCase = {
    label: 'legacy drop storage',
    tasks: [
      legacyStored(d100A),
      legacyStored(d100B),
      legacyStored({ ...straight, dropRows: [leftover] }),
    ],
  };
  const attempts = [{ taskId: d100A.id, rolls: [95, 95] }, { taskId: straight.id }];
  let report = null;
  const recordingUpgrade = (world) => {
    upgrade(world);
    report = world.report;
  };
  for (const attempt of attempts) {
    const before = await runWorldAttempt(legacyCase, attempt, 90, { released: true });
    const after = await runWorldAttempt(legacyCase, attempt, 90, { upgrade: recordingUpgrade });
    assert.ok(before.awards.length > 0, `${attempt.taskId} awards before the upgrade`);
    if (attempt.taskId === straight.id) {
      assert.equal(after.resolution.mode, 'd100');
      assert.deepEqual(spend(after), spend(before));
    } else {
      assert.deepEqual(withoutCheckStamp(after), before);
    }
  }
  const [system] = report.systems;
  assert.deepEqual([system.mode, system.counts.d100, system.counts.straight], ['d100', 2, 1]);
  assert.deepEqual(report.switchedOff, []);
  assert.deepEqual(
    report.converted.map((entry) => [entry.taskId, entry.leftoverRows]),
    [[straight.id, 1]]
  );
});
