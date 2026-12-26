/**
 * d100's check triggers through the real engine. A trigger reads the face as rolled, drawn once
 * before the rows are thrown, or the answered prompt face as is. A fired shift moves every item
 * row's throw against its chance but never revives a row at 0%, and never an event's own throw;
 * the failure rule reads the face as rolled. A forced failure undrops every row and awards
 * nothing. Triggers that do not fire leave the rows exactly as no trigger would.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyD100TriggerFailure,
  d100TriggerView,
  prepareD100Triggers,
} from '../src/systems/gatheringD100Triggers.js';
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
async function attempt({
  face,
  eventThrow = 1,
  d100 = {},
  triggers = [],
  answered = false,
  modifier = 0,
  setup = () => {},
  toolBreakage = null,
}) {
  const world = gatheringFixture({ components: COMPONENTS, dropRows: structuredClone(ROWS) });
  world.task.gatheringModifier = modifier;
  setup(world);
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
    toolBreakage,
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
    journal: result.project().gatheringYield?.entries ?? [],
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

// Every attempt here without `answered` is an unversioned (legacy) run: check effects apply there.
test("unversioned: a fired shift moves the item rows' throws, never an event's or a 0% row's", async () => {
  const plain = await attempt({ face: 40, eventThrow: 55 });
  assert.deepEqual(plain.rows, [
    ['row-herb', false, undefined],
    ['row-ore', false, undefined],
  ]);
  const shifted = await attempt({ face: 40, eventThrow: 55, triggers: [SHIFT_ON_40] });
  assert.deepEqual(shifted.rows, [
    ['row-herb', true, 20],
    ['row-ore', false, undefined],
  ]);
  assert.deepEqual(shifted.events, [], 'the event keeps its own throw');
  assert.deepEqual(shifted.awarded, ['herb']);
  const top = await attempt({ face: 100, triggers: [SHIFT_ON_100] });
  assert.deepEqual(top.rows[1], ['row-ore', false, undefined], 'a 0% row is not shifted');
});

test('the failure rule reads the face as rolled, whatever the shift', async () => {
  const d100 = { failureRule: 'threshold', failureBelow: 50 };
  const result = await attempt({ face: 40, d100, triggers: [SHIFT_ON_40] });
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.checkResult.failedBy, { rule: 'threshold', below: 50, face: 40 });
  assert.deepEqual(result.awarded, []);
});

test('unversioned: a forced failure undrops every row, awards nothing and names its rule', async () => {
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

const PICK = { id: 'tool-pick', name: 'Pick', enabled: true };

/** A task needing the pick, whose breakage seam records what `checkDriven` would decide. */
async function breakageDecision(face, triggers) {
  const decided = [];
  const toolBreakage = {
    plan: async ({ checkBreakage, checkResult }) => {
      decided.push(evaluateCheckBreakage({ checkBreakage, checkResult }).forceBreak);
      return [];
    },
    apply: async () => [],
  };
  const setup = (world) => {
    world.task.toolIds = [PICK.id];
    Object.defineProperty(world.environment, '__libraryTools', {
      value: new Map([[PICK.id, PICK]]),
      enumerable: false,
    });
  };
  await attempt({ face, triggers, setup, toolBreakage });
  return decided;
}

test('the engine hands checkDriven breakage the d100 list, so a fired trigger breaks tools', async () => {
  const breaks = trigger('break', '>=', 95, { outcome: 'none', breakTools: true });
  assert.deepEqual(await breakageDecision(96, [breaks]), [true]);
  assert.deepEqual(await breakageDecision(94, [breaks]), [false]);
});

test('a fired d100 trigger forces its event on a versioned run, and only when it fires', async () => {
  const forces = trigger('force', '==', 40, { forceEventId: WOLVES.id });
  const fired = await attempt({ face: 40, answered: true, triggers: [forces] });
  assert.deepEqual(fired.events, [WOLVES.id], 'the event missed its throw and is forced');
  const missed = await attempt({ face: 41, answered: true, triggers: [forces] });
  assert.deepEqual(missed.events, []);
});

test('the fired triggers on one face sum their points, clamped to 100 either way', async () => {
  const shift = (id, points) => trigger(id, '==', 40, { dropChanceShift: points });
  const summed = await attempt({ face: 40, triggers: [shift('a', 20), shift('b', 15)] });
  assert.deepEqual(summed.rows[0], ['row-herb', true, 35]);
  const high = await attempt({ face: 40, triggers: [shift('a', 80), shift('b', 80)] });
  assert.deepEqual(high.rows[0], ['row-herb', true, 100]);
  const low = (id, points) => trigger(id, '==', 70, { dropChanceShift: points });
  assert.deepEqual((await attempt({ face: 70 })).rows[0], ['row-herb', true, undefined]);
  const lowered = await attempt({ face: 70, triggers: [low('a', -20)] });
  assert.deepEqual(lowered.rows[0], ['row-herb', false, -20], '70 - 20 is under 51');
  const floored = await attempt({ face: 70, triggers: [low('a', -80), low('b', -80)] });
  assert.deepEqual(floored.rows[0], ['row-herb', false, -100]);
});

test('a forced failure throws the rows unshifted, whatever else fired on its face', async () => {
  const fails = trigger('fail', '==', 40, { outcome: 'failure' });
  const result = await attempt({ face: 40, triggers: [fails, SHIFT_ON_40] });
  assert.deepEqual(result.checkResult.failedBy, { rule: 'trigger', face: 40 });
  assert.deepEqual(result.rows, [
    ['row-herb', false, undefined],
    ['row-ore', false, undefined],
  ]);
});

test('a 0% row is left exactly as it would be with no trigger', async () => {
  // A +5 task modifier lifts face 97 to 102, past a 0% row's bar of 101.
  const ore = async (triggers) => (await attempt({ face: 97, modifier: 5, triggers })).rows[1];
  const shift = (points) => [trigger('s', '==', 97, { dropChanceShift: points })];
  assert.deepEqual(await ore([]), ['row-ore', true, undefined]);
  assert.deepEqual(await ore(shift(-50)), ['row-ore', true, undefined]);
  assert.deepEqual(await ore(shift(20)), ['row-ore', true, undefined]);
});

test("a shifted row drops exactly at its bar: a 50% row's 51 reached from 31 with 20", async () => {
  const at = async (face) =>
    (await attempt({ face, triggers: [trigger('s', '<=', 31, { dropChanceShift: 20 })] })).rows[0];
  assert.deepEqual(await at(31), ['row-herb', true, 20]);
  assert.deepEqual(await at(30), ['row-herb', false, 20]);
});

// The engine refuses a d100 task with no enabled row before it rolls, so this is the guard alone.
test('with no enabled row no face is drawn, and no trigger fires, even on is not', () => {
  const draws = [];
  const prepared = prepareD100Triggers({
    triggers: [trigger('fail', '!=', 50, { outcome: 'failure' })],
    hasEnabledRows: false,
    rollD100: () => {
      draws.push(1);
      return 1;
    },
  });
  assert.deepEqual(draws, []);
  assert.deepEqual([prepared.face, prepared.failure], [null, false]);
});

test('a face that is not a whole number is no face, and only a resolved attempt is failed', () => {
  assert.deepEqual(d100TriggerView(70.5).data, { d100Face: null });
  assert.deepEqual(d100TriggerView('70').data, { d100Face: null });
  const misconfigured = { status: 'misconfigured' };
  assert.equal(applyD100TriggerFailure(misconfigured, { failure: true }), misconfigured);
});

test("the Journal shows a shifted row's roll with its points added, against its own bar", async () => {
  const result = await attempt({ face: 40, triggers: [SHIFT_ON_40] });
  const herb = result.journal.find((entry) => entry.id.startsWith('row-herb'));
  assert.deepEqual([herb.rawRoll, herb.effectiveRoll, herb.threshold], [40, 60, 51]);
  const plain = (await attempt({ face: 40 })).journal.find((entry) =>
    entry.id.startsWith('row-herb')
  );
  assert.deepEqual([plain.effectiveRoll, plain.threshold], [40, 51]);
});
