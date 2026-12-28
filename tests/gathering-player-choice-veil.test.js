/**
 * A blind place veils a choice from its player: a found Routed task's tier and a d100 task's
 * Failure set name no member anywhere in the row, and the row says it is veiled, so a set left
 * with nothing to show draws no "Awards nothing."; a GM reads the same place's group whole.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ENVIRONMENT_ID,
  GM,
  PLAYER,
  SENTINEL,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const GROUP = Object.freeze({
  id: 'veiled-group',
  alternatives: [
    { id: 'm1', componentId: 'herb', quantity: 1 },
    { id: 'm2', componentId: 'ash', quantity: 2 },
  ],
});
const MEMBER_NAMES = ['HerbName', 'AshName'];

/** The found sentinel row of a blind place in `mode`, whose set holds the group alone. */
async function foundRow(mode, viewer) {
  const task = sentinelTask();
  task.resultGroups[mode === 'd100' ? 1 : 0].results = [structuredClone(GROUP)];
  const world = await playerWorld({
    mode,
    tasks: [task],
    routedFailure: mode === 'd100' ? 'perRecord' : null,
  });
  const names = [
    { id: 'herb', name: MEMBER_NAMES[0] },
    { id: 'ash', name: MEMBER_NAMES[1] },
  ];
  world.system.components.splice(0, Infinity, ...names);
  const where = { environmentId: ENVIRONMENT_ID, taskId: SENTINEL.task };
  await world.service.revealTask(world.actor, where);
  const payload = await playerPayload(world, viewer, [SENTINEL.task]);
  const place = payload.listing.environments[0];
  const rows = [...(place.discoveredTasks ?? []), ...(place.tasks ?? [])];
  const row = rows.find((entry) => entry.id === SENTINEL.task);
  return { row, text: JSON.stringify(row) };
}

const groupsIn = (yields) => (yields ?? []).filter((entry) => entry?.kind === 'group');

test("a blind place's Routed tier keeps its heading and names no member", async () => {
  const { row, text } = await foundRow('routed', PLAYER);
  const [tier] = row.outcomes.tiers;
  assert.equal(tier?.id, 'tier-haul', 'the tier is still sent');
  assert.equal(tier.yields.length, 0);
  assert.equal(row.choicesVeiled, true, 'its emptiness is not read as "Awards nothing."');
  for (const name of MEMBER_NAMES) assert.equal(text.includes(name), false, name);
  assert.equal(text.includes(GROUP.id), false, 'not even the group id');
});

test("a blind place's d100 Failure set names no member", async () => {
  const { row, text } = await foundRow('d100', PLAYER);
  assert.equal(groupsIn(row.failureYields).length, 0);
  assert.equal(row.choicesVeiled, true);
  for (const name of MEMBER_NAMES) assert.equal(text.includes(name), false, name);
});

test('a GM reads the same blind place with its group whole and nothing veiled', async () => {
  const routed = await foundRow('routed', GM);
  assert.equal(groupsIn(routed.row.outcomes.tiers[0].yields).length, 1);
  assert.equal('choicesVeiled' in routed.row, false);
  const d100 = await foundRow('d100', GM);
  assert.equal(groupsIn(d100.row.failureYields)[0]?.detail, MEMBER_NAMES.join(' · '));
});
