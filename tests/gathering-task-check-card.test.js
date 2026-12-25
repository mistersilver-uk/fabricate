/**
 * What a transparent Simple task previews to a player: the check card, its target read through
 * `gatheringCheckTarget` alone, its formula read with the modifiers the engine rolls with, and what
 * passing and failing award, with no chance anywhere.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { simpleTaskCard } from '../src/ui/presenters/gatheringTaskCheckCard.js';

import {
  PLAYER,
  SENTINEL,
  holds,
  playerPayload,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const OVERRIDE = 8111;
const ids = (yields) => (yields ?? []).map((entry) => entry.id);

/** The sentinel row and the whole payload a player receives in a targeted place. */
async function sentinelRow({ mode = 'simple-on', task = {}, check = {}, policy } = {}) {
  const world = await playerWorld({ mode, selectionMode: 'targeted', tasks: [sentinelTask(task)] });
  Object.assign(world.system.gatheringCraftingCheck.simple, check);
  if (policy) world.system.gatheringCraftingCheck.failureResultPolicy = policy;
  const payload = await playerPayload(world, PLAYER, [SENTINEL.task]);
  const row = payload.listing.environments[0].tasks.find((entry) => entry.id === SENTINEL.task);
  return { row, breakdown: payload.breakdowns[0], text: JSON.stringify(payload), world };
}

test("one DC for every attempt shows the check's DC, never the task's override", async () => {
  const one = await sentinelRow({ task: { dcOverride: OVERRIDE }, check: { dcScope: 'system' } });
  assert.equal(one.row.check.dc, SENTINEL.dc);
  assert.equal(holds(one.text, OVERRIDE), false, 'the override is not sent');
  const own = await sentinelRow({ task: { dcOverride: OVERRIDE }, check: { dcScope: 'task' } });
  assert.equal(own.row.check.dc, OVERRIDE, "the control: each task's own DC shows its override");
});

test('a task that needs no roll sends that fact alone, and its Success set', async () => {
  const { row } = await sentinelRow({ mode: 'simple-off' });
  assert.deepEqual(row.check, { rolls: false });
  assert.deepEqual(Object.keys(row.outcomes), ['success']);
  assert.deepEqual(ids(row.outcomes.success), [SENTINEL.yield]);
});

test('a rolling task lists its Success and Failure sets apart, the Failure set only as permitted', async () => {
  const { row } = await sentinelRow();
  assert.deepEqual(ids(row.outcomes.success), [SENTINEL.yield]);
  assert.deepEqual(ids(row.outcomes.failure), ['fail-r']);
  const never = await sentinelRow({ policy: 'never' });
  assert.equal('failure' in never.row.outcomes, false, 'no Failure set under a never policy');
  assert.equal(holds(never.text, 'fail-r'), false, 'its result is not sent');
});

test('a dice amount shows as its expression, not as one', async () => {
  const { row } = await sentinelRow();
  assert.equal(row.outcomes.success[0].quantity, `×${SENTINEL.amount}`);
});

test('neither Simple state claims a chance, on the row or in the breakdown', async () => {
  for (const mode of ['simple-on', 'simple-off']) {
    const { row, breakdown } = await sentinelRow({ mode });
    assert.equal(row.successChance, null, mode);
    const text = JSON.stringify({ row, breakdown });
    assert.equal(/"(successChance|finalChance|chance)":\d/.test(text), false, `${mode}: no chance`);
  }
});

test("the formula is read with the task's own check modifiers, as the engine rolls", () => {
  const contexts = [];
  const resolve = (formula, actor, context) => {
    contexts.push(context);
    return { display: '1d20 + 4', resolved: true, modifiers: [] };
  };
  // A runtime task as the engine composes it: its mode stamped, its check switched on.
  const task = sentinelTask({
    checkModifierIds: ['task-keen'],
    resolutionMode: 'simple',
    checkEnabled: true,
  });
  const system = {
    gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20', dc: 12 } },
  };
  const card = simpleTaskCard({
    task,
    system,
    actor: { id: 'actor' },
    localize: (key) => key,
    resolve,
    components: () => new Map(),
  });
  assert.equal(card.check.rolls, true);
  assert.equal(card.check.resolvedFormula, '1d20 + 4');
  assert.equal(contexts[0].activity, 'gathering');
  assert.deepEqual(contexts[0].subjectModifierIds, ['task-keen']);
});

test('an unreadable formula sends no resolved number', async () => {
  const { row } = await sentinelRow();
  assert.equal(row.check.rollFormula, '1d20 + @@unreadable');
  assert.notEqual(row.check.formulaResolved, true);
  assert.equal(row.check.resolvedFormula, null);
});
