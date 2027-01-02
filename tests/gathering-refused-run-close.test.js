/**
 * A versioned timed run refused at its finish (#3887): it closes to history as cleared, keeping
 * the stamina its start spent, and returns nothing, whether the Journal's Finish or world time
 * reached the refusal. A run kept blind closes to the generic blind entry with no cost. A crash
 * inside the close leaves the entry flagged for the GM, and a run an older release left stuck in
 * its own clean-up still reads.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { presentHistory } from '../src/ui/svelte/apps/journal/historyPresentation.js';

import { BLIND_PLAYER, BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { authorityWorld, manualCollect, startedTimedRun } from './helpers/gatheringCommandWorld.js';
import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';
import { bootRecovery, crashAt, onlyRun, phases } from './helpers/gatheringEffectCrash.js';

const POOL_MAX = 10;
const PICK = { id: 'tool-pick', name: 'Pick', componentId: 'comp-pick', enabled: true };

/** The world's one task needs the Pick, a Tool its system holds. */
function needPick({ world }) {
  world.systems[0].tools = [PICK];
  const config = world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
  config.systems[BLIND_SYSTEM_ID].tasks[0].toolIds = [PICK.id];
}

/**
 * A timed d100 world whose task needs the Pick, under the GM's command service, with a run
 * started that finishes by `completionMode`; `economyWorld` options go in `options`.
 */
async function waitingRun({ completionMode = 'manual', ...options } = {}) {
  const economy = authorityWorld({ timed: true, ...options });
  needPick(economy);
  const run = await startedTimedRun(economy, { completionMode });
  assert.equal(economy.stamina().current, POOL_MAX - COST, 'the start spent its stamina');
  return { economy, run };
}

/** The GM deletes the Pick from the system's Tools library while the run waits. */
function deletePick({ world }) {
  world.systems[0].tools = [];
}

/** The world's one history entry and its release, after checking nothing is left active. */
function closedEntry(economy) {
  const { world } = economy;
  world.runManager.invalidateCache(world.actor);
  assert.deepEqual(world.runManager.getActiveRuns(world.actor), [], 'no run is left waiting');
  const history = world.runManager.getRunHistory(world.actor);
  assert.equal(history.length, 1, 'the run is kept in history');
  const [entry] = history;
  const release = entry.executionJournal.effects.find(
    (effect) => effect.kind === 'releaseGatheringReservation'
  );
  return { entry, release };
}

/** The player's Journal row for the world's one history entry. */
function journalRow({ world }) {
  world.actor.testUserPermission = (user, level) =>
    user?.isGM === true || (level === 'OWNER' && user?.id === BLIND_PLAYER.id);
  return new RunJournalBuilder({
    gatheringRunSource: world.runManager,
    getSystem: () => world.systems[0],
    getGatheringTask: (_environmentId, taskId) => world.composedTask(taskId),
    getResultItem: () => null,
    getComponent: () => null,
    localize: (key) => key,
    nowWorldTime: () => world.clock.worldTime,
  }).buildListing({ actor: world.actor, viewer: BLIND_PLAYER }).history[0];
}

test("a run whose Tool was deleted while it waited closes at the Journal's Finish, keeping its spent stamina", async () => {
  // Break: send a run that consumed no Items back to the old clear, and it leaves no history.
  const { economy, run } = await waitingRun();
  deletePick(economy);

  const finished = await manualCollect(economy, run);

  assert.equal(finished.success, false, JSON.stringify(finished));
  const { entry, release } = closedEntry(economy);
  assert.equal(entry.id, run.id);
  assert.equal(entry.status, 'cancelled');
  const { intent, status } = entry.executionJournal;
  assert.equal(status, 'committed');
  assert.deepEqual(
    [intent.status, intent.reason, intent.trigger],
    ['cleared', 'misconfigured', 'manual']
  );
  assert.deepEqual(
    entry.executionJournal.effects.map((effect) => effect.kind),
    ['releaseGatheringReservation'],
    'nothing is awarded, worn or refunded'
  );
  // Break: plan the release with nothing, and the entry keeps no record of the start's spend.
  assert.equal(release.planned.startStamina.spent, COST);
  assert.equal(economy.stamina().current, POOL_MAX - COST, 'nothing is returned');
});

test('world time closes a refused run the same way', async () => {
  const { economy } = await waitingRun({ completionMode: 'worldTime' });
  deletePick(economy);

  const matured = await economy.world.engine.processWorldTime(economy.world.clock.worldTime);

  assert.deepEqual(matured.errors, [], JSON.stringify(matured.errors));
  assert.equal(matured.processed[0]?.state, 'cleared');
  const { entry, release } = closedEntry(economy);
  assert.equal(entry.executionJournal.intent.trigger, 'worldTime');
  assert.equal(release.planned.startStamina.spent, COST);
  assert.equal(economy.stamina().current, POOL_MAX - COST);
  const again = await economy.world.engine.processWorldTime(economy.world.clock.worldTime + 60);
  assert.deepEqual(again.processed, [], 'a later tick finds nothing to close');
});

test('the Journal reads the closed run as closed by Fabricate, with what its start spent', async () => {
  // Break: drop `cleared` from what reads as closed by Fabricate, and it reads as a cancel.
  const { economy, run } = await waitingRun();
  deletePick(economy);
  await manualCollect(economy, run);

  const row = journalRow(economy);

  assert.equal(row.cleared, true);
  assert.equal(row.gatheringFacts.spent.stamina, COST);
  assert.equal(presentHistory(row, (key) => key.split('.').at(-1)).closed, 'ClosedCleared');
});

test("a player's blind draw closes to the generic blind entry, with no cost", async () => {
  // Break: store the real task id on a closed blind run, and the entry names the hidden task.
  const economy = economyWorld({ timed: true, selectionMode: 'blind' });
  needPick(economy);
  const started = await economy.start();
  const waiting = economy.run(started.runId);
  assert.match(waiting.taskId, /^blind:/, 'the place drew its task, and the run names none');
  assert.equal(economy.stamina().current, POOL_MAX - COST, 'the start spent its stamina');
  deletePick(economy);

  await economy.execute({ runId: waiting.id, run: waiting });

  const { entry, release } = closedEntry(economy);
  assert.equal(entry.status, 'cancelled');
  assert.equal(entry.executionJournal.intent.taskId, 'blind');
  assert.equal(entry.taskId, 'blind');
  assert.equal(release.planned, null, 'a blind start keeps no cost');
  assert.equal(economy.stamina().current, POOL_MAX - COST, 'nothing is returned');
  const row = journalRow(economy);
  assert.equal(row.cleared, true);
  assert.equal(row.gatheringFacts?.spent?.stamina ?? null, null, 'the entry shows no cost');
});

test("a player's blind draw whose place is gone closes with no cost and no task", async () => {
  // Break: keep the start's spend on this close too, and the entry shows what the draw cost.
  const economy = economyWorld({ timed: true, selectionMode: 'blind' });
  const started = await economy.start();
  const waiting = economy.run(started.runId);
  economy.world.environments.length = 0;

  await economy.execute({ runId: waiting.id, run: waiting });

  const { entry, release } = closedEntry(economy);
  assert.equal(entry.executionJournal.intent.reason, 'missingReference');
  assert.deepEqual([entry.taskId, entry.executionJournal.intent.taskId], ['blind', 'blind']);
  assert.equal(release.planned, null);
  assert.equal(economy.stamina().current, POOL_MAX - COST, 'nothing is returned');
});

test('a crash inside the close leaves the entry flagged for the GM, with the release run once', async () => {
  // Break: mark no recovery, and the crashed entry reads as settled.
  const { economy, run } = await waitingRun();
  deletePick(economy);
  let releases = 0;
  const release = economy.world.engine._releaseBlindReservation;
  economy.world.engine._releaseBlindReservation = async function counting(...args) {
    releases += 1;
    return release.apply(this, args);
  };
  // Write 1 is the history entry with its plan; write 2 records the release applied.
  const crashed = crashAt(economy, { kind: 'journal', nth: 2 });
  void manualCollect(economy, run);
  await crashed;

  await bootRecovery(economy.world);
  await bootRecovery(economy.world);

  const { entry } = closedEntry(economy);
  assert.equal(entry.executionJournal.status, 'recoveryRequired');
  assert.equal(phases(entry).reservation, 'applying');
  assert.equal(releases, 1, 'recovery never replays the release');
  assert.equal(economy.stamina().current, POOL_MAX - COST);
});

test('a run an older release left inside its own clean-up still reads, flagged for the GM', async () => {
  const { economy, run } = await waitingRun();
  const { world } = economy;
  const operationId = 'old-cleanup';
  const plan = {
    operationId,
    requestId: 'request-old-cleanup',
    baseRunRevision: run.runRevision,
    intent: {
      activity: 'gathering',
      trigger: 'manual',
      status: 'cleared',
      reason: 'misconfigured',
      taskId: run.taskId,
    },
    effects: [
      { effectId: 'reservation', kind: 'releaseGatheringReservation', planned: null },
      { effectId: 'cleanup', kind: 'clearInvalidGatheringRun', planned: null },
    ],
  };
  await world.runManager.updateExecutionJournal(
    world.actor,
    run.id,
    [
      { type: 'plan', plan },
      { type: 'effectApplying', effectId: 'reservation' },
      {
        type: 'effectApplied',
        effectId: 'reservation',
        receipt: { released: false, reservationUnits: 0 },
      },
      { type: 'effectApplying', effectId: 'cleanup' },
    ],
    { expectedRevision: run.runRevision, executionOperationId: operationId }
  );

  await bootRecovery(world);

  const stuck = onlyRun(economy);
  assert.equal(stuck.id, run.id);
  assert.equal(stuck.executionJournal.status, 'recoveryRequired');
  assert.deepEqual(phases(stuck), { reservation: 'applied', cleanup: 'applying' });
  assert.equal(journalRow(economy), undefined, 'it is not in history');
});
