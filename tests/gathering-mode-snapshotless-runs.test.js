/**
 * A timed gathering run the released build started before the `1.38.0` election, targeted or
 * blind, with or without its start snapshot, matures through the real engine and awards what it
 * would have awarded in the mode it started in: a switched-off task's run reads its marker's
 * authored mode from the library, which composition no longer offers, a converted task's run
 * resolves as d100, and before the upgrade a run with no snapshot reads its task's authored mode.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { setGatheringEngine } from '../src/bootstrap/gatheringRuntime.js';
import { journalFacade } from '../src/bootstrap/journalFacade.js';
import { SETTING_KEYS } from '../src/config/settings.js';
import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { GATHERING_SYSTEM_MODE_VERSION } from '../src/systems/gatheringResolutionMode.js';

import { BLIND_PLAYER, BLIND_SYSTEM_ID, makeBlindWorld } from './helpers/gathering-blind-runs.js';
import { routedRoll } from './helpers/gathering.js';
import { startCheck } from './helpers/gatheringRunSnapshotWorld.js';
import { composeAsReleasedBuild } from './helpers/releasedBuildComposition.js';

const CONFIG = SETTING_KEYS.GATHERING_CONFIG;

const ore = (quantity) => [{ id: 'r-ore', componentId: 'comp-ore', quantity }];

/** Two disabled d100 tasks, so the system elects d100 and only `target` is composed. */
const filler = (id) => ({
  id,
  name: id,
  enabled: false,
  resolutionMode: 'd100',
  dropRows: [{ id: `${id}-row`, componentId: 'comp-ore', quantity: 1, dropRate: 100 }],
});

const TARGETS = {
  // A no-roll task that awards the same items as one 100% drop row: converted.
  converted: {
    id: 'task-target',
    name: 'Pick Ore',
    enabled: true,
    resolutionMode: 'straight',
    timeRequirement: { minutes: 1 },
    resultGroups: [{ id: 'group-ore', name: 'Ore', results: ore(2) }],
  },
  // A routed task in a d100 system: switched off with `otherMode`.
  switchedOff: {
    id: 'task-target',
    name: 'Read the Seam',
    enabled: true,
    resolutionMode: 'routed',
    timeRequirement: { minutes: 1 },
    resultGroups: [
      { id: 'group-iron', name: 'Iron', checkOutcomeIds: ['tier-Iron'], results: ore(3) },
      { id: 'group-barren', name: 'Barren', checkOutcomeIds: ['tier-Barren'], results: [] },
    ],
  },
};

function world(target, selectionMode) {
  const built = makeBlindWorld({
    tasks: [filler('d100-a'), filler('d100-b'), structuredClone(target)],
    nodesEnabled: false,
    systemOverrides: { gatheringCraftingCheck: startCheck() },
    migrationVersion: '1.37.0',
  });
  built.environments[0].selectionMode = selectionMode;
  return built;
}

/** The election over the world's settings, written back as the migration pass writes them. */
function upgrade(built) {
  const { gatheringConfig, systems } = migrateGatheringSystemModes({
    systems: built.systems,
    gatheringConfig: built.settings.get(CONFIG),
    environments: built.environments,
  });
  if (systems) built.systems.splice(0, built.systems.length, ...systems);
  if (gatheringConfig) built.settings.set(CONFIG, gatheringConfig);
  built.settings.set('migrationVersion', GATHERING_SYSTEM_MODE_VERSION);
}

/** Drop the run's start snapshot, as a run started before snapshots were taken holds none. */
async function dropSnapshot(built, selectionMode) {
  if (selectionMode === 'blind') {
    const records = structuredClone(built.blindRecords());
    for (const record of Object.values(records)) delete record.snapshot;
    built.settings.set(SETTING_KEYS.GATHERING_BLIND_RUNS, records);
    return;
  }
  const container = structuredClone(built.actor.getFlag('fabricate', 'gatheringRuns'));
  for (const run of Object.values(container.active)) delete run.economyEvidence?.runtimeSnapshot;
  await built.actor.setFlag('fabricate', 'gatheringRuns', container);
  built.runManager.invalidateCache(built.actor);
}

/** Start the target's timed run, optionally upgrade and drop its snapshot, then mature it. */
async function runTarget(kind, selectionMode, { upgraded = false, snapshot = true } = {}) {
  const built = world(TARGETS[kind], selectionMode);
  const restore = composeAsReleasedBuild(built.richState, () => built.settings.get(CONFIG));
  const started = await built.start(selectionMode === 'blind' ? {} : { taskId: 'task-target' });
  restore();
  assert.equal(started.started, true, `${kind} ${selectionMode}: the run starts`);
  if (upgraded) upgrade(built);
  if (!snapshot) await dropSnapshot(built, selectionMode);
  routedRoll(true);
  try {
    await built.mature();
  } finally {
    delete globalThis.Roll;
  }
  const [record] = built.runManager.getRunHistory(built.actor);
  return {
    built,
    status: record?.status ?? null,
    // The task the run resolved against, which a blind run's history withholds.
    mode: built.created[0]?.task?.resolutionMode ?? null,
    awards: built.created.flatMap((payload) =>
      (payload.resultGroups ?? []).flatMap((group) =>
        (group.results ?? []).map(({ componentId, quantity }) => ({ componentId, quantity }))
      )
    ),
  };
}

const outcome = ({ status, awards }) => ({ status, awards });

for (const selectionMode of ['targeted', 'blind']) {
  for (const snapshot of [true, false]) {
    const label = `${selectionMode}, ${snapshot ? 'with' : 'without'} a snapshot`;

    test(`${label}: a switched-off task's run matures in its authored mode`, async () => {
      const before = await runTarget('switchedOff', selectionMode, { snapshot });
      assert.equal(before.status, 'succeeded', 'positive control: the legacy run awards');
      const after = await runTarget('switchedOff', selectionMode, { upgraded: true, snapshot });
      assert.deepEqual(outcome(after), outcome(before));
      assert.equal(after.mode, 'routed');
      const task = after.built.settings
        .get(CONFIG)
        .systems[BLIND_SYSTEM_ID].tasks.find((entry) => entry.id === 'task-target');
      assert.deepEqual(
        [task.enabled, task.modeSwitchOff],
        [false, { mode: 'routed', reason: 'otherMode' }]
      );
      if (selectionMode === 'targeted') {
        const again = await after.built.engine.startAttempt({
          viewer: BLIND_PLAYER,
          actor: after.built.actor,
          environmentId: after.built.environments[0].id,
          taskId: 'task-target',
        });
        assert.notEqual(again.started, true, 'the task stays switched off for new attempts');
      }
    });

    test(`${label}: a converted task's run awards the same items`, async () => {
      const before = await runTarget('converted', selectionMode, { snapshot });
      assert.equal(before.status, 'succeeded', 'positive control: the legacy run awards');
      const after = await runTarget('converted', selectionMode, { upgraded: true, snapshot });
      assert.deepEqual(outcome(after), outcome(before));
      assert.equal(after.mode, snapshot ? 'straight' : 'd100');
    });
  }
}

test("the Journal reads a switched-off task's run in its authored mode, and no other task", () => {
  const built = world(TARGETS.switchedOff, 'targeted');
  upgrade(built);
  const environmentId = built.environments[0].id;
  setGatheringEngine(built.engine);
  try {
    const task = journalFacade._resolveJournalGatheringTask(environmentId, 'task-target');
    assert.deepEqual(task, {
      name: 'Read the Seam',
      img: 'icons/svg/item-bag.svg',
      resolutionMode: 'routed',
    });
    // A task the GM switched off by hand carries no marker, so it stays unread.
    assert.equal(journalFacade._resolveJournalGatheringTask(environmentId, 'd100-a'), null);
  } finally {
    setGatheringEngine(null);
  }
});

test("the player listing names a switched-off task's run by the task, not the environment", async () => {
  const built = world(TARGETS.switchedOff, 'targeted');
  const restore = composeAsReleasedBuild(built.richState, () => built.settings.get(CONFIG));
  await built.start({ taskId: 'task-target' });
  restore();
  upgrade(built);
  const listing = await built.engine.listForActor({ viewer: BLIND_PLAYER, actor: built.actor });
  const [run] = listing.activeRuns;
  assert.equal(run.label, 'Read the Seam');
  assert.notEqual(run.label, run.environmentName);
});
