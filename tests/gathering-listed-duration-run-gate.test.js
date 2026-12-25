/**
 * The wait a transparent task row names is the wait its run is gated on: the listing's
 * `duration.seconds` equals the `timeGate.requiredSeconds` a real timed start arms, months and
 * years included.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';

import {
  ENVIRONMENT_ID,
  PLAYER,
  SENTINEL,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const DAY = 86_400;

/** Each authored wait and its length in seconds: a month is 30 days and a year 365. */
const WAITS = [
  [{ minutes: 45 }, 2700],
  [{ hours: 2 }, 7200],
  [{ days: 3 }, 3 * DAY],
  [{ months: 1 }, 30 * DAY],
  [{ years: 1 }, 365 * DAY],
  [{ years: 1, months: 2, days: 3, hours: 4, minutes: 5 }, 428 * DAY + 14_700],
];

function runManager() {
  let id = 0;
  return new GatheringRunManager({
    randomID: () => `run-${++id}`,
    nowWorldTime: () => 1000,
    getUserId: () => PLAYER.id,
    getActors: () => [],
  });
}

for (const [wait, seconds] of WAITS) {
  test(`a listed wait of ${JSON.stringify(wait)} is the wait its started run is gated on`, async () => {
    const tasks = [sentinelTask({ timeRequirement: wait, toolIds: [] })];
    const world = await playerWorld({ selectionMode: 'targeted', tasks, runManager: runManager() });
    const { listing } = await playerPayload(world, PLAYER, [SENTINEL.task]);
    const row = listing.environments[0].tasks.find((task) => task.id === SENTINEL.task);
    const started = await world.engine.startAttempt({
      viewer: PLAYER,
      actor: world.actor,
      environmentId: ENVIRONMENT_ID,
      taskId: SENTINEL.task,
      interactive: false,
    });
    assert.equal(started.accepted, true, JSON.stringify(started.blockedReasons));
    assert.equal(started.run.status, 'waitingTime');
    assert.equal(row.duration.seconds, seconds);
    assert.equal(row.duration.seconds, started.run.timeGate.requiredSeconds);
  });
}
