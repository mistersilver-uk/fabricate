/**
 * What a transparent Simple task previews to a player: the check card, its target read through
 * `gatheringCheckTarget` alone, its formula read with the modifiers the engine rolls with, and what
 * passing and failing award, with no chance anywhere.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildCheckModifierContext } from '../src/systems/checkModifierResolver.js';
import { countFormulaValues } from '../src/systems/countEvaluation.js';
import { simpleTaskCard } from '../src/ui/presenters/gatheringTaskCheckCard.js';
import { formatCheckAdjustment } from '../src/utils/checkAdjustmentFormat.js';

import {
  PLAYER,
  SENTINEL,
  holds,
  playerPayload,
  composedWorld,
  playerWorld,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';
import { gatheringFixture, runRealGatheringAttempt } from './helpers/real-gathering-attempt.js';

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

const TIER = Object.freeze({ id: 'sentinel-tier-id', name: 'sentinel-tier-name', dc: 6271 });

test("a tiered task shows its tier's DC, else the system's, and never the tier itself", async () => {
  const tiered = (check) => sentinelRow({ task: { checkTierId: TIER.id }, check });
  const own = await tiered({ tiers: [{ ...TIER }] });
  assert.equal(own.row.check.dc, TIER.dc, "each task's own DC reads its tier");
  const deleted = await tiered({ tiers: [] });
  assert.equal(deleted.row.check.dc, SENTINEL.dc, 'a deleted tier falls back to the system DC');
  const one = await tiered({ tiers: [{ ...TIER }], dcScope: 'system' });
  assert.equal(one.row.check.dc, SENTINEL.dc, 'one DC for every attempt reads no tier');
  assert.equal(holds(one.text, TIER.dc), false, "the tier's DC is not sent");
  for (const [label, { text }] of Object.entries({ own, deleted, one })) {
    assert.equal(holds(text, TIER.name), false, `${label}: no tier name`);
    assert.equal(holds(text, TIER.id), false, `${label}: no tier id`);
  }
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
  assert.deepEqual(contexts[0], buildCheckModifierContext(system, 'gathering', task));
  assert.deepEqual(contexts[0].subjectModifierIds, ['task-keen'], 'the control: the task is read');
});

test('an unreadable formula sends no resolved number', async () => {
  const { row } = await sentinelRow();
  assert.equal(row.check.rollFormula, '1d20 + @@unreadable');
  assert.notEqual(row.check.formulaResolved, true);
  assert.equal(row.check.resolvedFormula, null);
});

/** A `Roll` that substitutes roll data and reads a formula only when no `@` path is left. */
const READING_ROLL = Object.assign(class {}, {
  replaceFormulaData: (formula, data) =>
    formula.replaceAll(/@([\w.]+)/g, (whole, path) => {
      const value = path.split('.').reduce((at, key) => at?.[key], data);
      return value === undefined ? 'NaN' : String(value);
    }),
  validate: () => true,
});

/** Runs `body` with `READING_ROLL` as Foundry's dice engine, then puts the old one back. */
async function withReadingRoll(body) {
  const saved = globalThis.Roll;
  Object.assign(globalThis, { Roll: READING_ROLL });
  try {
    await body();
  } finally {
    Object.assign(globalThis, { Roll: saved });
  }
}

test("a check the character's row cannot work out refuses the attempt, and says why", () =>
  withReadingRoll(async () => {
    const refused = await sentinelRow({ check: { rollFormula: '1d20 + @skills.missing' } });
    assert.equal(refused.row.check.formulaResolved, false);
    assert.equal(refused.row.attemptable, false);
    const reason = refused.row.blockedReasons.find((entry) => entry.code === 'CHECK_UNAVAILABLE');
    const messageKey = 'FABRICATE.App.Gathering.Detail.CheckUnavailableDetail';
    assert.equal(reason?.messageKey, messageKey);
    assert.equal(reason.message, refused.world.engine.localize(messageKey), 'the cause, said');
    assert.ok(reason.message);
    const read = await sentinelRow({ check: { rollFormula: '1d20 + 2' } });
    assert.equal(read.row.check.formulaResolved, true, 'the control: a formula it can read');
    assert.equal(holds(JSON.stringify(read.row), 'CHECK_UNAVAILABLE'), false);
  }));

const ROLLED_MODES = ['simple-on', 'routed', 'progressive'];
const slotOf = (mode) => (mode === 'simple-on' ? 'simple' : mode);

test('a Routed or Progressive row its character cannot work out carries the reason, as Simple', () =>
  withReadingRoll(async () => {
    for (const mode of ['routed', 'progressive']) {
      const row = async (rollFormula) => {
        const world = await playerWorld({ mode, selectionMode: 'targeted' });
        world.system.gatheringCraftingCheck[mode].rollFormula = rollFormula;
        const payload = await playerPayload(world, PLAYER, [SENTINEL.task]);
        return payload.listing.environments[0].tasks.find((entry) => entry.id === SENTINEL.task);
      };
      const refused = await row('1d20 + @skills.missing');
      assert.equal(refused.attemptable, false, mode);
      const codes = refused.blockedReasons.map((reason) => reason.code);
      assert.ok(codes.includes('CHECK_UNAVAILABLE'), `${mode}: ${codes}`);
      assert.equal(refused.check.formulaResolved, false, `${mode}: no resolved number`);
      const read = await row('1d20 + 2');
      assert.equal(holds(JSON.stringify(read), 'CHECK_UNAVAILABLE'), false, `${mode}: control`);
    }
  }));

test('a blind place no one has discovered keeps its Attempt and names no check', () =>
  withReadingRoll(async () => {
    for (const mode of ROLLED_MODES) {
      const place = async (rollFormula) => {
        const world = await playerWorld({ mode, selectionMode: 'blind' });
        world.system.gatheringCraftingCheck[slotOf(mode)].rollFormula = rollFormula;
        const payload = await playerPayload(world, PLAYER);
        return payload.listing.environments[0];
      };
      const unreadable = await place('1d20 + @skills.missing');
      const readable = await place('1d20 + 2');
      const attemptable = (environment) => environment.tasks.map((row) => row.attemptable);
      assert.deepEqual(attemptable(readable), [true], `${mode}: the opaque row can be attempted`);
      assert.deepEqual(attemptable(unreadable), attemptable(readable), mode);
      assert.equal(holds(JSON.stringify(unreadable), 'CHECK_UNAVAILABLE'), false, mode);
    }
  }));

/** A localizer that keeps each key's data, so a test reads the numbers a line was built from. */
const KEYED = (key, data) => (data === undefined ? key : `${key}${JSON.stringify(data)}`);
const dataOf = (text, key) => {
  const at = String(text ?? '').indexOf(`${key}{`);
  if (at === -1) return null;
  const tail = String(text).slice(at + key.length);
  return JSON.parse(tail.slice(0, tail.indexOf('}') + 1));
};
const CHECK = 'FABRICATE.App.Crafting.Check.';
const COMPARISON = {
  over: { meet: `${CHECK}MeetOrBeat`, exceed: `${CHECK}Beat` },
  under: { meet: `${CHECK}StayAtOrUnder`, exceed: `${CHECK}StayUnder` },
};

/** One world holding the sentinel task, and the listing its actor reads there. */
async function listedWorld({ check, task = {}, rollData = { skills: { sur: 12 } } }) {
  const world = await playerWorld({
    mode: 'simple-on',
    selectionMode: 'targeted',
    tasks: [sentinelTask(task)],
  });
  world.engine.localize = KEYED;
  world.actor.getRollData = () => rollData;
  Object.assign(world.system.gatheringCraftingCheck.simple, { rollFormula: '1d20' }, check);
  const listing = await world.engine.listForActor({ viewer: PLAYER, actor: world.actor });
  const row = listing.environments[0].tasks.find((entry) => entry.id === SENTINEL.task);
  return { world, row, text: JSON.stringify(listing) };
}
const listedRow = async (variant) => (await listedWorld(variant)).row;

/** The listing row's card and the engine's own roll prompt for the sentinel task, in one world. */
async function cardAndPrompt(variant) {
  const { world, row, text } = await listedWorld(variant);
  const environment = composedWorld(world);
  const composed = environment.tasks.find((entry) => entry.id === SENTINEL.task);
  const { publicPrompt, privateEvaluation } = world.engine._versionedCheckDescriptor({
    actor: world.actor,
    run: { taskId: SENTINEL.task },
    system: world.system,
    environment,
    task: composed,
  });
  const policy = privateEvaluation.decisionPolicy;
  return { card: row.check, prompt: publicPrompt, policy, text };
}

/** What the card states: its target, the successes it needs, the direction and the adjustment. */
function cardFacts(card) {
  if (Number.isInteger(card.successesNeeded)) {
    const line = dataOf(card.resolvedFormula, 'FABRICATE.Check.CountRoll.Pool');
    const { pool, comparison: sign, threshold } = line;
    return { needed: card.successesNeeded, pool, sign, threshold };
  }
  if (card.dc !== null) {
    return { target: card.dc, direction: 'over', comparison: card.comparison, adjustment: null };
  }
  const line = dataOf(card.target.text, `${CHECK}TargetLine`);
  const adjustment = dataOf(card.target.source, `${CHECK}TargetDifficulty`)?.value ?? null;
  const { target, comparison } = line;
  return { target, direction: card.target.direction, comparison, adjustment };
}

/** The same facts as the roll prompt and its decision policy state them. */
function promptFacts(prompt, policy) {
  if (prompt.product === 'count') {
    const { comparison: sign } = countFormulaValues(prompt);
    return { needed: prompt.required, pool: prompt.pool, sign, threshold: prompt.threshold };
  }
  const facts = {
    target: prompt.target,
    direction: prompt.direction,
    comparison: COMPARISON[prompt.direction][prompt.comparison],
  };
  if (prompt.targetSource !== 'attribute') return { ...facts, adjustment: null };
  const term = (policy.targetTerms ?? []).find((entry) => entry.kind !== 'anchor') ?? null;
  const kind = term?.kind === 'multiplier' ? 'multiply' : 'add';
  return { ...facts, adjustment: term ? formatCheckAdjustment(kind, term.value) : null };
}

const ATTRIBUTE = (direction, adjustmentKind) => ({
  evaluation: {
    direction,
    target: { source: 'attribute', expression: '@skills.sur', adjustmentKind, baseAdjustment: 2 },
  },
});
const COUNT = (direction, threshold, required) => ({
  evaluation: { product: 'count', direction, pool: { base: '4', die: 6, threshold, required } },
});
const VARIANTS = [
  ['a DC to meet', { check: { dc: 11 } }],
  ['a DC to exceed', { check: { dc: 11, thresholdMode: 'exceed' } }],
  ['a target to stay under', { check: { dc: 9, evaluation: { direction: 'under' } } }],
  ['a character value with an added adjustment', { check: ATTRIBUTE('over', 'add') }],
  [
    "a character value with the task's own adjustment",
    { check: ATTRIBUTE('over', 'add'), task: { adjustmentOverride: 3 } },
  ],
  ['a character value multiplied, rolled under', { check: ATTRIBUTE('under', 'multiply') }],
  ['a count over', { check: COUNT('over', '5', 2) }],
  ['a count under', { check: COUNT('under', '3', 3), task: { successesOverride: 4 } }],
  ["the task's own DC", { check: { dc: 11 }, task: { dcOverride: 14 } }],
  [
    "one DC for every attempt over the task's own",
    { check: { dc: 11, dcScope: 'system' }, task: { dcOverride: 14, successesOverride: 4 } },
  ],
];

test('the card states the target, need, direction and adjustment the roll prompt does', async () => {
  for (const [name, variant] of VARIANTS) {
    const { card, prompt, policy } = await cardAndPrompt(variant);
    assert.deepEqual(cardFacts(card), promptFacts(prompt, policy), name);
  }
});

test("a tier's adjustment or need shows as its number, never as its name or id", async () => {
  const { id, name } = TIER;
  const kinds = [
    ['adjustment', { ...ATTRIBUTE('over', 'add'), tiers: [{ id, name, adjustment: 3 }] }, 15, 14],
    ['successes', { ...COUNT('over', '5', 2), tiers: [{ id, name, successes: 4 }] }, 4, 2],
  ];
  for (const [kind, check, tiered, untiered] of kinds) {
    for (const [dcScope, expected] of [
      ['task', tiered],
      ['system', untiered],
    ]) {
      const label = `${kind}, ${dcScope}`;
      const variant = { check: { ...check, dcScope }, task: { checkTierId: id } };
      const { card, prompt, policy, text } = await cardAndPrompt(variant);
      const facts = cardFacts(card);
      assert.equal(facts.needed ?? facts.target, expected, label);
      assert.deepEqual(facts, promptFacts(prompt, policy), label);
      assert.equal(holds(text, name), false, `${label}: no tier name`);
      assert.equal(holds(text, id), false, `${label}: no tier id`);
    }
  }
});

test("a target the character's sheet cannot supply refuses the attempt", async () => {
  const reasons = (row) => row.blockedReasons.filter(({ code }) => code === 'CHECK_UNAVAILABLE');
  const check = ATTRIBUTE('over', 'add');
  const missing = await listedRow({ check, rollData: { skills: {} } });
  assert.ok(missing.check.target.unresolved);
  assert.equal(missing.attemptable, false);
  assert.equal(reasons(missing).length, 1);
  const read = await listedRow({ check });
  assert.equal(read.check.target.unresolved ?? null, null, 'the control: a skill it has');
  assert.deepEqual(reasons(read), []);
});

test("a DC to exceed reads apart from a DC to meet, in the prompt's words", async () => {
  const meet = await cardAndPrompt({ check: { dc: 11 } });
  const exceed = await cardAndPrompt({ check: { dc: 11, thresholdMode: 'exceed' } });
  assert.equal(meet.card.comparison, `${CHECK}MeetOrBeat`);
  assert.equal(exceed.card.comparison, `${CHECK}Beat`);
  assert.deepEqual([meet.prompt.comparison, exceed.prompt.comparison], ['meet', 'exceed']);
});

const SCRAP = { id: 'scrap', name: 'Scrap', difficulty: 1 };
const ASH = { id: 'ash', name: 'Ash', difficulty: 1 };
const PASS_SET = { id: 'win', name: 'Success', results: [{ id: 'r1', componentId: 'scrap' }] };
const FAIL_SET = {
  id: 'lose',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'r2', componentId: 'ash', quantity: 1 }],
};
const names = (yields) => (yields ?? []).map((entry) => entry.name);
const NAME = new Map([SCRAP, ASH].map((component) => [component.id, component.name]));

/** The card's outcomes for a Simple task, and what a real attempt at `rollTotal` awards. */
async function outcomesAndAward({ policy, rolls, rollTotal }) {
  const fixture = gatheringFixture({
    mode: 'simple',
    components: [SCRAP, ASH],
    resultGroups: [PASS_SET, FAIL_SET],
    failureResultPolicy: policy,
  });
  fixture.task.checkEnabled = rolls;
  fixture.system.gatheringCraftingCheck.simple = rolls ? { rollFormula: '1d20', dc: 15 } : {};
  const { outcomes } = simpleTaskCard({
    task: fixture.task,
    system: fixture.system,
    actor: null,
    localize: (key) => key,
    resolve: () => null,
    components: () => new Map([SCRAP, ASH].map((component) => [component.id, component])),
  });
  const result = await runRealGatheringAttempt({ ...fixture, rollTotal });
  const awarded = (result.record?.createdResults ?? []).map((entry) => NAME.get(entry.componentId));
  return { outcomes, awarded, status: result.record?.status };
}

test('what the card lists is what a real attempt awards, on a pass and on a fail', async () => {
  for (const policy of ['never', 'perRecord', 'always']) {
    for (const rolls of [true, false]) {
      for (const rollTotal of [18, 3]) {
        const label = `${policy}, ${rolls ? 'rolls' : 'no roll'}, ${rollTotal}`;
        const { outcomes, awarded, status } = await outcomesAndAward({ policy, rolls, rollTotal });
        const shown = status === 'succeeded' ? outcomes.success : outcomes.failure;
        assert.deepEqual(awarded, names(shown), label);
        if (!rolls) assert.equal(status, 'succeeded', `${label}: no roll, no failure`);
      }
    }
  }
});
