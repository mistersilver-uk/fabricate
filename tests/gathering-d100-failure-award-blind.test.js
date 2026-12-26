/**
 * A d100 Failure set in a blind place: a failed versioned attempt awards it under a permitting
 * policy and nothing under `never`, while the actor's run never names the set or its component,
 * and the opaque row a player sees before attempting carries no Failure set at all.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';

import { BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { economyWorld } from './helpers/gatheringEconomyWorld.js';
import {
  PLAYER,
  holds,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const FAILURE_SET = {
  id: 'set-hidden-failure',
  name: 'Hidden Scraps',
  role: 'failure',
  results: [{ id: 'r-scrap', componentId: 'comp-ore', quantity: 2 }],
};

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** One blind d100 attempt on a natural 1 under `policy`, its task holding the Failure set. */
async function blindFailure(policy) {
  restore = installTriggerGlobals().restore;
  const economy = economyWorld({
    selectionMode: 'blind',
    rolls: [1, 100],
    mode: 'd100',
    check: { d100: { failureRule: 'natural1' }, failureResultPolicy: policy },
  });
  const { tasks } = economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[
    BLIND_SYSTEM_ID
  ];
  tasks[0].resultGroups = [structuredClone(FAILURE_SET)];
  const started = await economy.start();
  const response = await economy.execute(started);
  return { economy, response, run: economy.run(started.runId) };
}

describe('a blind d100 attempt and its Failure set', () => {
  it('awards the set on a failure under a permitting policy, and nothing under never', async () => {
    for (const [policy, awarded] of [
      ['perRecord', [['set-hidden-failure', 2]]],
      ['never', []],
    ]) {
      const { economy, run } = await blindFailure(policy);
      assert.equal(run.status, 'failed', policy);
      const groups = economy.world.created.flatMap((payload) => payload.resultGroups);
      assert.deepEqual(
        groups.map((group) => [group.id, group.results[0].quantity]),
        awarded,
        policy
      );
      restore();
      restore = null;
    }
  });

  it('keeps the set out of the actor’s run and the player’s response', async () => {
    const { run, response } = await blindFailure('perRecord');
    assert.equal(run.taskId, 'blind', 'the run names no task');
    for (const text of [JSON.stringify(run), JSON.stringify(response)]) {
      for (const secret of [FAILURE_SET.id, FAILURE_SET.name, 'r-scrap']) {
        assert.equal(text.includes(secret), false, secret);
      }
    }
  });

  it('sends no Failure set on the opaque row a player sees', async () => {
    const world = await playerWorld({ mode: 'd100', tasks: [sentinelTask()] });
    world.system.gatheringCraftingCheck.failureResultPolicy = 'perRecord';
    const payload = await playerPayload(world, PLAYER, []);
    const rows = payload.listing.environments.flatMap((place) => place.tasks);
    assert.ok(rows.length > 0, 'the place lists its opaque row');
    for (const row of rows) assert.equal('failureYields' in row, false);
    assert.equal(holds(JSON.stringify(payload), 'fail-r'), false, 'its result is not sent');
  });
});
