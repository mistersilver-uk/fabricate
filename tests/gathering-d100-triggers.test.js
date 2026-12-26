/**
 * d100's check triggers through the real engine. A trigger reads the face as rolled, drawn once
 * before the rows are thrown, or the answered prompt face as is. A fired shift moves every item
 * row's throw against its chance but never revives a row at 0%, and never an event's own throw;
 * the failure rule reads the face as rolled. A forced failure undrops every row and awards
 * nothing. Triggers that do not fire leave the rows exactly as no trigger would.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { gatheringCheckBreakage } from '../src/systems/gatheringTriggerFacts.js';
import { normalizeGatheringCraftingCheck } from '../src/systems/normalize/craftingCheck.js';
import { evaluateCheckBreakage } from '../src/toolBreakageRuntime.js';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const ITEMS = ['herb', 'ore'];
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: 'i' })])
);
const COMPONENTS = ITEMS.map((id) => ({ id, name: id, registeredItemUuid: uuidOf(id) }));
// Herb drops from 51 up; ore never drops.
const ROWS = [
  { id: 'row-herb', componentId: 'herb', quantity: 1, dropRate: 50, enabled: true },
  { id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 0, enabled: true },
];
// Wolves drop from a throw of 61 up.
const WOLVES = { id: 'event-wolves', name: 'Wolves', dropRate: 40, enabled: true };
const trigger = (id, operator, value, effects) => ({
  id,
  condition: { type: 'd100Face', operator, value },
  ...effects,
});
const SHIFT_ON_40 = trigger('shift', '==', 40, { dropChanceShift: 20 });
const SHIFT_ON_100 = trigger('shift-100', '==', 100, { dropChanceShift: 100 });
const FAIL_ON_90 = trigger('fail', '>=', 90, { outcome: 'failure' });

/** One attempt at `face` with the event thrown at `eventThrow`, under `d100` and its triggers. */
async function attempt({ face, eventThrow = 1, d100 = {}, triggers = [], answered = false }) {
  const world = gatheringFixture({ components: COMPONENTS, dropRows: structuredClone(ROWS) });
  Object.assign(world.environment, { events: [{ ...WOLVES }], rules: { eventLimit: 9 } });
  const checkBreakage = triggers.length > 0 ? { triggers } : undefined;
  world.system.gatheringCraftingCheck = normalizeGatheringCraftingCheck({
    ...world.system.gatheringCraftingCheck,
    d100: { ...d100, checkBreakage },
  });
  const dice = [];
  const queue = answered ? [eventThrow] : [face, eventThrow];
  const result = await runRealGatheringAttempt({
    ...world,
    sources: SOURCES,
    versioned: answered,
    resolvedCheckResult: answered
      ? { success: true, value: face, data: { d100: { roll: face } }, engineEvaluated: true }
      : null,
    richStateOptions: {
      rollD100: () => {
        const drawn = queue.shift() ?? 1;
        dice.push(drawn);
        return drawn;
      },
    },
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  const checkResult = result.record.checkResult;
  return {
    dice,
    status: result.record.status,
    checkResult,
    rows: checkResult.itemRows.map(({ id, dropped, dropChanceShift }) => [
      id,
      dropped,
      dropChanceShift,
    ]),
    events: checkResult.events.map(({ id }) => id),
    awarded: result.actor.items.map((item) => item.name),
    world,
  };
}

test('triggers draw the face once and, unfired, leave every row as no trigger would', async () => {
  const plain = await attempt({ face: 70, eventThrow: 30 });
  const unfired = await attempt({ face: 70, eventThrow: 30, triggers: [SHIFT_ON_40, FAIL_ON_90] });
  assert.deepEqual(unfired.dice, plain.dice, 'the same dice, in the same order');
  assert.deepEqual(unfired.checkResult.itemRows, plain.checkResult.itemRows);
  assert.deepEqual([unfired.status, unfired.awarded], [plain.status, plain.awarded]);
  assert.equal(plain.checkResult.data, undefined, 'no trigger, no trigger evidence');
  assert.deepEqual(unfired.checkResult.data, { d100Face: 70 });
});

test('an answered prompt face is read as is, never re-rolled', async () => {
  const answered = await attempt({
    face: 40,
    eventThrow: 30,
    answered: true,
    triggers: [SHIFT_ON_40],
  });
  assert.deepEqual(answered.dice, [30], 'only the event is thrown');
  assert.deepEqual(answered.rows[0], ['row-herb', true, 20]);
});

test("a fired shift moves the item rows' throws, never an event's, and never revives 0%", async () => {
  const plain = await attempt({ face: 40, eventThrow: 55 });
  assert.deepEqual(plain.rows, [
    ['row-herb', false, undefined],
    ['row-ore', false, undefined],
  ]);
  const shifted = await attempt({ face: 40, eventThrow: 55, triggers: [SHIFT_ON_40] });
  assert.deepEqual(shifted.rows, [
    ['row-herb', true, 20],
    ['row-ore', false, 20],
  ]);
  assert.deepEqual(shifted.events, [], 'the event keeps its own throw');
  assert.deepEqual(shifted.awarded, ['herb']);
  const top = await attempt({ face: 100, triggers: [SHIFT_ON_100] });
  assert.deepEqual(top.rows[1], ['row-ore', false, 100], 'a 0% row stays at 0%');
});

test('the failure rule reads the face as rolled, whatever the shift', async () => {
  const d100 = { failureRule: 'threshold', failureBelow: 50 };
  const result = await attempt({ face: 40, d100, triggers: [SHIFT_ON_40] });
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.checkResult.failedBy, { rule: 'threshold', below: 50, face: 40 });
  assert.deepEqual(result.awarded, []);
});

test('a forced failure undrops every row, awards nothing and names the trigger rule', async () => {
  const result = await attempt({ face: 95, eventThrow: 90, triggers: [FAIL_ON_90] });
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.checkResult.failedBy, { rule: 'trigger', face: 95 });
  assert.deepEqual(result.checkResult.items, [], 'the record selects nothing');
  assert.deepEqual(result.rows, [
    ['row-herb', false, undefined],
    ['row-ore', false, undefined],
  ]);
  assert.deepEqual(result.awarded, []);
  assert.deepEqual(result.events, [WOLVES.id], 'events still roll, as under the failure rule');
});

test('the failure rule keeps its own reason when a trigger would also fail the attempt', async () => {
  const d100 = { failureRule: 'threshold', failureBelow: 99 };
  const result = await attempt({ face: 95, d100, triggers: [FAIL_ON_90] });
  assert.deepEqual(result.checkResult.failedBy, { rule: 'threshold', below: 99, face: 95 });
});

// What the engine hands `checkDriven` tool breakage: the d100 list and the recorded check result.
test('a fired d100 trigger breaks tools under checkDriven, as any check trigger does', async () => {
  const breaks = trigger('break', '>=', 95, { outcome: 'none', breakTools: true });
  const decide = async (face) => {
    const { world, checkResult } = await attempt({ face, triggers: [breaks] });
    const checkBreakage = gatheringCheckBreakage(world.system, world.task);
    return evaluateCheckBreakage({ checkBreakage, checkResult }).forceBreak;
  };
  assert.equal(await decide(96), true);
  assert.equal(await decide(94), false);
});

test('a fired d100 trigger forces its event on a versioned run, and only when it fires', async () => {
  const forces = trigger('force', '==', 40, { forceEventId: WOLVES.id });
  const fired = await attempt({ face: 40, answered: true, triggers: [forces] });
  assert.deepEqual(fired.events, [WOLVES.id], 'the event missed its throw and is forced');
  const missed = await attempt({ face: 41, answered: true, triggers: [forces] });
  assert.deepEqual(missed.events, []);
});
