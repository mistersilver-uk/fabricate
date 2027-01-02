/**
 * The group odds against the engine's real roll path. Each row of the table authors one check,
 * lists its rolls from the rule (dice, or a binomial pool), grades every reachable combined result
 * through the real prepared runner (crafting) or the real salvage runner, and compares the share
 * that passes with `single`, `alone`, `fewest` and `full`. Help and the stage combine are the
 * plan's rules; the grading and a forced roll's dice are the engine's.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installCountDice } from '../helpers/countEngineDice.js';
import { countEvaluation, preparedCountCheck } from '../helpers/countFixtures.js';
import { installFoundryEnv } from '../helpers/foundryEnv.js';
import { installTermBearingRoll } from '../helpers/termBearingRoll.js';

installFoundryEnv();
Reflect.set(globalThis, 'game', { ...globalThis.game, user: { id: 'u1', name: 'GM' } });
const pending = [];
const termDice = installTermBearingRoll({ random: () => pending.shift() ?? 0.5 });

const { CraftingEngine } = await import('../../src/systems/CraftingEngine.js');
const { evaluatePreparedRunCheck } = await import('../../src/systems/checkRoll.js');
const { normalizeGroupSettings } = await import('../../src/systems/groupCheck/groupSettings.js');
const { preparedDecisionPolicy } = await import('../../src/systems/preparedDecisionPolicy.js');
const { describeVersionedCheck } = await import('../../src/systems/versionedCheckDescriptor.js');
const { resolveProgressiveAward } = await import('../../src/utils/progressiveAward.js');
const { groupOdds } = await import('../../src/ui/model/groupOdds.js');
const { ACTOR, preparedSum } = await import('./groupRollFixtures.js');

const Roll = termDice.Roll;
const FORCED = Object.freeze({ forceDisadvantage: true });
const BOTH = { advantage: true, disadvantage: true, kind: 'keep', detail: null };
const DIFFICULTIES = [2, 4];
const TIERS = [
  { id: 'great', name: 'Great', success: true, dc: 5 },
  { id: 'ok', name: 'Ok', success: true, dc: 0 },
  { id: 'bad', name: 'Bad', success: false, dc: -5 },
];
const BANDS = [
  { id: 'miss', name: 'Miss', success: false, start: 1, end: 11 },
  { id: 'hit', name: 'Hit', success: true, start: 12, end: 20 },
];

const faces = (n) => Array.from({ length: n }, (_, i) => i + 1);
const die = (sides, bonus = 0) => faces(sides).map((f) => ({ total: f + bonus, p: 1 / sides }));

/** The nets of a pool of `dice` dice, each a success with chance `each`: a binomial. */
function pool(dice, each) {
  const choose = (n, k) => (k === 0 ? 1 : (choose(n, k - 1) * (n - k + 1)) / k);
  return Array.from({ length: dice + 1 }, (_, k) => ({
    total: k,
    p: choose(dice, k) * each ** k * (1 - each) ** (dice - k),
  }));
}

const COUNT = { die: 10, base: '2', threshold: '8', required: 2 };
const successChance = (die_, threshold) => (die_ - threshold + 1) / die_;

function evaluationOf(direction) {
  return { product: 'sum', direction, target: { source: 'fixed' } };
}

/** One check authored as crafting or salvage, and the engine that grades a combined result. */
function build(row) {
  const { kind, slot, check, group, bonus = 0 } = row;
  const slotConfig = { rollFormula: '1d20', dc: 15, ...check };
  const groupSettings = normalizeGroupSettings({ level: 'optional', ...group });
  const modifiers = bonus ? [{ id: 'flat', label: 'Flat', expression: String(bonus) }] : [];
  const marked = bonus ? ['flat'] : [];
  if (kind === 'salvage') {
    const system = {
      id: 'sys',
      modifiers,
      features: { salvage: true },
      salvageResolutionMode: slot,
      salvageCraftingCheck: {
        enabled: true,
        defaultModifierPolicy: 'addAll',
        defaultModifierIds: marked,
        group: groupSettings,
        [slot]: slotConfig,
      },
    };
    return {
      system,
      subject: { id: 'c', name: 'Ore', salvage: { enabled: true, ...row.salvage } },
    };
  }
  const mode = { simple: 'simple', routed: 'routedByCheck', progressive: 'progressive' }[slot];
  const system = {
    id: 'sys',
    resolutionMode: mode,
    features: { craftingChecks: true },
    modifiers,
    craftingCheck: {
      enabled: true,
      defaultModifierPolicy: 'addAll',
      defaultModifierIds: marked,
      group: groupSettings,
      [slot]: slotConfig,
    },
  };
  return { system, subject: { id: 'r', name: 'Tonic', craftingSystemId: 'sys', steps: [] } };
}

/** The prepared crafting check of an authored system, as the engine describes it: a fresh copy. */
async function prepare(system, subject) {
  const engine = new CraftingEngine({ getToolsForSet: () => [] }, null, {
    getMode: () => 'simple',
    getResultSelection: () => ({ provider: 'check' }),
  });
  engine._getRecipeSystem = () => system;
  const { privateEvaluation } = await describeVersionedCheck(engine, {
    actor: ACTOR,
    componentSourceActors: [],
    recipe: subject,
    step: { id: 'step' },
    stepIndex: 0,
    selectedSet: { id: 'set' },
    prepareTools: async () => [],
  });
  return JSON.parse(JSON.stringify(privateEvaluation));
}

/** `async (total, targetDelta) => passed` (or results recovered), graded by the real runner. */
function engineFor(row, { system, subject }) {
  const memo = new Map();
  const read = (result) => {
    if (row.slot !== 'progressive') return result.success ? 1 : 0;
    const results = DIFFICULTIES.map((difficulty, index) => ({ index, difficulty }));
    return resolveProgressiveAward({
      results,
      initialRemaining: result.value,
      costFor: (r) => r.difficulty,
      awardMode: row.check?.awardMode ?? 'equal',
    }).awarded.length;
  };
  const run = async (group) => {
    if (row.kind === 'salvage') {
      const engine = new CraftingEngine({}, null, {});
      return engine._runSalvageCraftingCheck(subject, system, ACTOR, { interactive: false, group });
    }
    const preparation = await prepare(system, subject);
    preparation.decisionPolicy.group = group;
    return evaluatePreparedRunCheck(preparation, ACTOR, {});
  };
  return async (total, targetDelta = 0) => {
    const key = `${total}|${targetDelta}`;
    if (!memo.has(key)) memo.set(key, run({ replacesRoll: { total, targetDelta } }).then(read));
    return memo.get(key);
  };
}

/** What a set of helpers adds: a distribution of the help total, bounded by the cap. */
function helpOf(row, count) {
  const { adds, amount, cap } = row.group.help;
  let total = new Map([[0, 1]]);
  for (let helper = 0; helper < count; helper += 1) {
    const next = new Map();
    for (const [sum, p] of total) {
      for (const roll of row.rolls) {
        const { passed, margin } = row.helper(roll.total);
        const added = passed ? (adds === 'margin' ? margin : amount) : 0;
        const key = Math.min(cap ?? Infinity, sum + added);
        next.set(key, (next.get(key) ?? 0) + p * roll.p);
      }
    }
    total = next;
  }
  return total;
}

async function oneRoll(row, grade, helpers) {
  let chance = 0;
  for (const [help, q] of helpOf(row, helpers)) {
    for (const roll of row.rolls) {
      const under = row.direction === 'under';
      const value = under ? await grade(roll.total, help) : await grade(roll.total + help, 0);
      chance += q * roll.p * value;
    }
  }
  return chance;
}

async function staged(row, grade, rollsA, rollsB = rollsA) {
  let chance = 0;
  for (const a of rollsA) {
    for (const b of rollsB) {
      const mean = row.group.combine === 'average' || row.direction === 'under';
      const total = mean ? (a.total + b.total) / 2 : a.total + b.total;
      chance += a.p * b.p * (await grade(total, 0));
    }
  }
  return chance;
}

const HELP = { min: 0, max: 2, method: 'roll', adds: 'fixed', amount: 2, cap: null };
const MARGIN = { ...HELP, adds: 'margin', cap: 4 };
const STAGES = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
];
const over = (t, dc, strict = false) => ({
  passed: strict ? t > dc : t >= dc,
  margin: Math.max(0, t - dc - (strict ? 1 : 0)),
});
const under = (t, dc, strict = false) => ({
  passed: strict ? t < dc : t <= dc,
  margin: Math.max(0, dc - t - (strict ? 1 : 0)),
});

const base = { kind: 'crafting', slot: 'simple', direction: 'over', check: {}, rolls: die(20) };
const ROWS = [
  { ...base, name: 'roll-high, meet', group: { help: HELP }, helper: (t) => over(t, 15) },
  {
    ...base,
    name: 'roll-high, exceed, margin help, a helper required',
    check: { thresholdMode: 'exceed' },
    group: { help: { ...MARGIN, min: 1 } },
    helper: (t) => over(t, 15, true),
    alone: null,
  },
  {
    ...base,
    name: 'roll-under, meet',
    direction: 'under',
    check: { dc: 10, evaluation: evaluationOf('under') },
    group: { help: HELP },
    helper: (t) => under(t, 10),
  },
  {
    ...base,
    name: 'roll-under, exceed, margin help',
    direction: 'under',
    check: { dc: 10, thresholdMode: 'exceed', evaluation: evaluationOf('under') },
    group: { help: MARGIN },
    helper: (t) => under(t, 10, true),
  },
  {
    ...base,
    name: 'count on the pool',
    check: { rollFormula: '', evaluation: countEvaluation({ ...COUNT }) },
    rolls: pool(2, successChance(10, 8)),
    group: { help: { ...HELP, amount: 1, cap: 2 } },
    helper: (t) => over(t, 2),
  },
  {
    ...base,
    name: 'count on the threshold',
    check: {
      rollFormula: '',
      evaluation: countEvaluation({ ...COUNT, modifierDestination: 'threshold' }),
    },
    rolls: pool(2, successChance(10, 8)),
    group: { help: { ...HELP, amount: 1, cap: 2 } },
    helper: (t) => over(t, 2),
  },
  {
    ...base,
    name: 'routed relative, exceed: the lowest successful tier is the mark',
    slot: 'routed',
    check: { type: 'relative', relativeOutcomes: TIERS, thresholdMode: 'exceed' },
    group: { help: MARGIN },
    helper: (t) => over(t, 15, true),
  },
  {
    ...base,
    name: 'routed fixed bands, with a helper above the top band',
    slot: 'routed',
    check: { type: 'fixed', fixedOutcomes: BANDS },
    bonus: 5,
    rolls: die(20, 5),
    group: { help: { ...HELP, max: 1, amount: 8 } },
    helper: (t) => over(t, 12),
  },
  {
    ...base,
    name: 'routed fixed bands rolled under: the end of the lowest successful band',
    direction: 'under',
    slot: 'routed',
    check: {
      type: 'fixed',
      fixedOutcomes: [
        { id: 'hit', name: 'Hit', success: true, start: 1, end: 10 },
        { id: 'miss', name: 'Miss', success: false, start: 11, end: 40 },
      ],
      evaluation: evaluationOf('under'),
    },
    group: { help: MARGIN },
    helper: (t) => under(t, 10),
  },
  {
    ...base,
    name: 'progressive, modifier help',
    slot: 'progressive',
    check: { rollFormula: '1d6' },
    bonus: 2,
    rolls: die(6, 2),
    group: { help: { ...HELP, method: 'modifier', cap: 5 } },
    modifierHelp: 2,
  },
  {
    ...base,
    name: 'progressive under the exceed award mode',
    slot: 'progressive',
    check: { rollFormula: '1d6', awardMode: 'exceed' },
    bonus: 2,
    rolls: die(6, 2),
    group: { help: { ...HELP, method: 'modifier', cap: 5 } },
    modifierHelp: 2,
  },
  {
    ...base,
    name: 'salvage with a component override',
    kind: 'salvage',
    salvage: { dcOverride: 18 },
    group: { help: HELP },
    helper: (t) => over(t, 18),
  },
  {
    ...base,
    name: 'salvage routed relative',
    kind: 'salvage',
    slot: 'routed',
    check: { type: 'relative', relativeOutcomes: TIERS },
    group: { help: MARGIN },
    helper: (t) => over(t, 15),
  },
];

/** The chance of each figure the row states, graded by the engine. */
async function expected(row, engine) {
  if (row.modifierHelp) {
    const grade = async (extra) => {
      let sum = 0;
      for (const roll of row.rolls) sum += roll.p * (await engine(roll.total + extra));
      return sum;
    };
    const { max, cap } = row.group.help;
    const single = await grade(0);
    return {
      single,
      alone: single,
      fewest: await grade(0),
      full: await grade(Math.min(cap, row.modifierHelp * max)),
    };
  }
  const { min, max } = row.group.help;
  const single = await oneRoll(row, engine, 0);
  return {
    single,
    alone: row.alone === null ? null : single,
    fewest: await oneRoll(row, engine, min),
    full: await oneRoll(row, engine, max),
  };
}

for (const row of ROWS) {
  test(`the odds match the engine: ${row.name}`, async () => {
    const authored = build(row);
    const engine = engineFor(row, authored);
    const want = await expected(row, engine);
    const answer = groupOdds({
      system: authored.system,
      kind: row.kind,
      subjects: [authored.subject],
      actor: ACTOR,
      Roll,
      resultDifficulties: () => DIFFICULTIES,
    });
    const got = row.slot === 'progressive' ? answer.results : answer.chance;
    assert.deepEqual(answer.unknown, [], 'every figure is listed');
    for (const [figure, value] of Object.entries(want)) {
      if (value === null) assert.equal(got[figure], null, figure);
      else assert.ok(Math.abs(got[figure] - value) < 1e-9, `${figure}: ${got[figure]} vs ${value}`);
    }
  });
}

const RELATIVE = { type: 'relative', relativeOutcomes: TIERS };
const COUNT_CHECK = { rollFormula: '', evaluation: countEvaluation({ ...COUNT }) };
const STAGED = [
  { name: 'two stages summed', combine: 'sum', check: { dc: 22 } },
  { name: 'two stages averaged, with a mean on the target', combine: 'average', check: { dc: 15 } },
  {
    name: 'two stages averaged, exceed',
    combine: 'average',
    check: { dc: 15, thresholdMode: 'exceed' },
  },
  {
    name: 'two stages rolled under average',
    combine: 'sum',
    direction: 'under',
    check: { dc: 10, evaluation: evaluationOf('under') },
  },
  {
    name: 'routed relative, summed',
    combine: 'sum',
    slot: 'routed',
    check: { dc: 22, ...RELATIVE },
  },
  {
    name: 'a count check, stage nets summed',
    combine: 'sum',
    check: COUNT_CHECK,
    rolls: pool(2, successChance(10, 8)),
  },
];

for (const shape of STAGED) {
  test(`the staged odds match the engine: ${shape.name}`, async () => {
    const row = {
      ...base,
      slot: shape.slot ?? 'simple',
      direction: shape.direction ?? 'over',
      rolls: shape.rolls ?? base.rolls,
      check: shape.check,
      group: { rollShape: 'stages', stages: STAGES, combine: shape.combine },
    };
    const authored = build(row);
    const engine = engineFor(row, authored);
    const want = await staged(row, engine, row.rolls);
    const { chance } = groupOdds({
      system: authored.system,
      kind: 'crafting',
      subjects: [authored.subject],
      actor: ACTOR,
      Roll,
    });
    for (const figure of ['full', 'fewest', 'alone']) {
      assert.ok(Math.abs(chance[figure] - want) < 1e-9, `${figure}: ${chance[figure]} vs ${want}`);
    }
    const single = await oneRoll(
      { ...row, group: { help: HELP }, helper: () => ({ passed: false, margin: 0 }) },
      engine,
      0
    );
    assert.ok(Math.abs(chance.single - single) < 1e-9, `single: ${chance.single} vs ${single}`);
  });
}

/** The stage distribution the real forced roll produces, one run per scripted outcome. */
async function forcedKeepRolls({ extraDice = 1, evaluation, dc = 15 } = {}) {
  const decision = {
    ...preparedDecisionPolicy({ allowAdvantage: true, advantageOffer: BOTH }),
    advantage: 'advantage',
    rollMode: 'selfroll',
  };
  const totals = new Map();
  const dice = extraDice + 1;
  const each = 1 / 20 ** dice;
  const walk = async (drawn) => {
    if (drawn.length < dice) {
      for (const face of faces(20)) await walk([...drawn, face]);
      return;
    }
    pending.push(...drawn.map((face) => (face - 0.5) / 20));
    const preparation = preparedSum({
      advantage: { mode: 'off', extraDice },
      group: FORCED,
      config: { dc },
      ...(evaluation && { evaluation }),
    });
    const result = await evaluatePreparedRunCheck(preparation, ACTOR, decision);
    assert.equal(result.groupDisadvantage, true);
    totals.set(result.data.total, (totals.get(result.data.total) ?? 0) + each);
  };
  await walk([]);
  return [...totals].map(([total, p]) => ({ total, p }));
}

/** The pool the real forced count roll leaves: one die of the two, whatever the destination. */
async function forcedCountRolls(destination, countDice = 1) {
  const totals = new Map();
  const drawn = Math.max(0, 2 - countDice);
  const draws = drawn === 0 ? [[]] : faces(10).map((face) => [face]);
  for (const script of draws) {
    const preparation = preparedCountCheck({
      evaluation: countEvaluation({ ...COUNT, modifierDestination: destination }),
      count: { required: 2, modifierDestination: destination },
    });
    preparation.checkConfig.advantage = { countEnabled: false, countDice };
    preparation.decisionPolicy.group = FORCED;
    const dice = installCountDice({ faces: script, chat: false });
    try {
      const decision = {
        ...preparedDecisionPolicy({ allowAdvantage: true, advantageOffer: BOTH }),
        advantage: 'advantage',
      };
      const result = await evaluatePreparedRunCheck(preparation, ACTOR, decision);
      // A zero pool rolls nothing and reads a null total: its score is 0.
      const net = result.data.total ?? 0;
      totals.set(net, (totals.get(net) ?? 0) + 1 / draws.length);
    } finally {
      dice.restore();
    }
  }
  return [...totals].map(([total, p]) => ({ total, p }));
}

test('one person on forced disadvantage matches the engine: keep, two stages summed', async () => {
  const row = {
    ...base,
    check: { dc: 15, advantage: { mode: 'off', extraDice: 1 } },
    group: { rollShape: 'stages', stages: STAGES, combine: 'sum', sameCharacter: 'disadvantage' },
  };
  const authored = build(row);
  const engine = engineFor(row, authored);
  const forced = await forcedKeepRolls();
  const { chance } = groupOdds({
    system: authored.system,
    kind: 'crafting',
    subjects: [authored.subject],
    actor: ACTOR,
    Roll,
  });
  const want = await staged(row, engine, forced);
  assert.ok(Math.abs(chance.alone - want) < 1e-9, `alone: ${chance.alone} vs ${want}`);
  const together = await staged(row, engine, row.rolls);
  assert.ok(Math.abs(chance.full - together) < 1e-9, `full: ${chance.full} vs ${together}`);
});

for (const destination of ['pool', 'threshold']) {
  test(`one person on forced count disadvantage matches the engine: ${destination}`, async () => {
    const row = {
      ...base,
      check: {
        rollFormula: '',
        evaluation: countEvaluation({ ...COUNT, modifierDestination: destination }),
      },
      rolls: pool(2, successChance(10, 8)),
      group: { rollShape: 'stages', stages: STAGES, combine: 'sum', sameCharacter: 'disadvantage' },
    };
    const authored = build(row);
    const engine = engineFor(row, authored);
    const forced = await forcedCountRolls(destination);
    const { chance } = groupOdds({
      system: authored.system,
      kind: 'crafting',
      subjects: [authored.subject],
      actor: ACTOR,
      Roll,
    });
    const want = await staged(row, engine, forced);
    assert.ok(Math.abs(chance.alone - want) < 1e-9, `alone: ${chance.alone} vs ${want}`);
  });
}

const SUM_STAGES = { rollShape: 'stages', stages: STAGES, combine: 'sum' };
const ONE_PERSON = { ...SUM_STAGES, sameCharacter: 'disadvantage' };

/** One person rolling both stages under forced disadvantage, against the engine's own grading. */
async function assertAloneMatches(row, forced) {
  const authored = build(row);
  const engine = engineFor(row, authored);
  const { chance } = groupOdds({
    system: authored.system,
    kind: 'crafting',
    subjects: [authored.subject],
    actor: ACTOR,
    Roll,
  });
  const want = await staged(row, engine, forced);
  assert.ok(Math.abs(chance.alone - want) < 1e-9, `alone: ${chance.alone} vs ${want}`);
  return want;
}

test('one person on forced disadvantage matches the engine: keep with two extra dice', async () => {
  const row = {
    ...base,
    check: { dc: 22, advantage: { mode: 'off', extraDice: 2 } },
    group: ONE_PERSON,
  };
  await assertAloneMatches(row, await forcedKeepRolls({ extraDice: 2, dc: 22 }));
});

test('one person on forced disadvantage matches the engine: roll-under keeps the highest', async () => {
  const evaluation = evaluationOf('under');
  const row = {
    ...base,
    direction: 'under',
    check: { dc: 10, evaluation, advantage: { mode: 'off', extraDice: 1 } },
    group: ONE_PERSON,
  };
  await assertAloneMatches(row, await forcedKeepRolls({ evaluation, dc: 10 }));
});

test('one person on forced count disadvantage matches the engine: dice beyond the pool', async () => {
  const forced = await forcedCountRolls('pool', 3);
  assert.deepEqual(forced, [{ total: 0, p: 1 }]);
  const row = {
    ...base,
    check: { ...COUNT_CHECK, advantage: { countEnabled: true, countDice: 3 } },
    rolls: pool(2, successChance(10, 8)),
    group: ONE_PERSON,
  };
  assert.equal(await assertAloneMatches(row, forced), 0);
});

/** The share of scripted rolls the real, unreplaced runner passes, over every draw of the dice. */
async function realShare(row, draws, scriptFor) {
  const authored = build(row);
  let passed = 0;
  for (const draw of draws) {
    const preparation = await prepare(authored.system, authored.subject);
    const script = scriptFor(draw);
    const restore = script.restore;
    try {
      const result = await evaluatePreparedRunCheck(preparation, ACTOR, {});
      if (result.success) passed += 1;
    } finally {
      restore?.();
    }
  }
  const { chance } = groupOdds({
    system: authored.system,
    kind: 'crafting',
    subjects: [authored.subject],
    actor: ACTOR,
    Roll,
  });
  return { share: passed / draws.length, single: chance.single };
}

test('a modifier on a roll-under target reaches the engine as the odds read it', async () => {
  const row = {
    ...base,
    direction: 'under',
    bonus: 3,
    check: { dc: 10, evaluation: evaluationOf('under') },
    group: {},
  };
  const { share, single } = await realShare(row, faces(20), (face) => {
    pending.push((face - 0.5) / 20);
    return {};
  });
  assert.ok(share > 0 && share < 1);
  assert.ok(Math.abs(single - share) < 1e-9, `single: ${single} vs ${share}`);
});

test('a modifier on a count threshold reaches the engine as the odds read it', async () => {
  const row = {
    ...base,
    bonus: 1,
    check: {
      rollFormula: '',
      evaluation: countEvaluation({ ...COUNT, modifierDestination: 'threshold' }),
    },
    group: {},
  };
  const draws = faces(10).flatMap((a) => faces(10).map((b) => [a, b]));
  const { share, single } = await realShare(row, draws, (draw) => {
    const dice = installCountDice({ faces: draw, chat: false });
    return { restore: () => dice.restore() };
  });
  assert.ok(share > 0 && share < 1);
  assert.ok(Math.abs(single - share) < 1e-9, `single: ${single} vs ${share}`);
});
