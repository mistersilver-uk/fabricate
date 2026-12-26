/**
 * What a d100 task's row tells a player a failed attempt awards: its Failure set, read as the award
 * stage reads it, only where the failure policy permits it, and nothing from any other mode.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { d100FailureYields } from '../src/ui/presenters/gatheringTaskCheckCard.js';

import {
  PLAYER,
  SENTINEL,
  holds,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const ids = (yields) => (yields ?? []).map((entry) => entry.id);

/** The sentinel row and its payload's text, in `mode` under `policy`. */
async function sentinelRow({ mode = 'd100', policy, task = {} } = {}) {
  const world = await playerWorld({ mode, selectionMode: 'targeted', tasks: [sentinelTask(task)] });
  if (policy) world.system.gatheringCraftingCheck.failureResultPolicy = policy;
  const payload = await playerPayload(world, PLAYER, [SENTINEL.task]);
  const row = payload.listing.environments[0].tasks.find((entry) => entry.id === SENTINEL.task);
  return { row, text: JSON.stringify(payload) };
}

test('a d100 row sends its Failure set under a permitting policy', async () => {
  for (const policy of [undefined, 'perRecord', 'always']) {
    const { row } = await sentinelRow({ policy });
    assert.deepEqual(ids(row.failureYields), ['fail-r'], String(policy));
    assert.equal(row.failureYields[0].quantity, '×1', String(policy));
  }
});

test('a d100 row sends no Failure set under a never policy, nor one it does not hold', async () => {
  const never = await sentinelRow({ policy: 'never' });
  assert.equal('failureYields' in never.row, false, 'none under never');
  assert.equal(holds(never.text, 'fail-r'), false, 'its result is not sent');
  const kept = sentinelTask().resultGroups.filter((group) => group.role !== 'failure');
  const none = await sentinelRow({ task: { resultGroups: kept } });
  assert.equal('failureYields' in none.row, false, 'none for a task with no Failure set');
});

test('no other mode sends failureYields', async () => {
  for (const mode of ['simple-on', 'simple-off', 'routed', 'progressive']) {
    const { row } = await sentinelRow({ mode });
    assert.equal('failureYields' in row, false, mode);
  }
});

test('a dice amount reads as its expression', () => {
  const task = {
    resolutionMode: 'd100',
    resultGroups: [
      {
        id: 'fail',
        role: 'failure',
        results: [{ id: 'r', componentId: 'ore', quantity: 1, quantityFormula: '1d4' }],
      },
    ],
  };
  const components = () => new Map([['ore', { id: 'ore', name: 'Ore', img: 'ore.webp' }]]);
  const [entry] = d100FailureYields({ task, system: null, localize: (key) => key, components });
  assert.equal(entry.quantity, '×1d4');
  assert.equal(entry.name, 'Ore');
});
