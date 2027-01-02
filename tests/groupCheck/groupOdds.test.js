/**
 * The group odds are exact convolutions of listed outcomes (resolution-modes § Group Odds).
 * Every expected value below is derived by brute force from the rule, over the same dice; the
 * engine's own grading is compared in `groupOddsEngine.test.js`.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { countEvaluation } from '../helpers/countFixtures.js';
import { installFoundryEnv } from '../helpers/foundryEnv.js';
import { recordedRollDouble } from '../helpers/recordedRollParse.js';
import { createLabRoll } from '../view-lab/foundry/labRoll.js';

installFoundryEnv();
globalThis.foundry.dice = { terms: { Die: class Die {} } };

const { isGroupSubject, normalizeGroupSettings } =
  await import('../../src/systems/groupCheck/groupSettings.js');
const { GROUP_ODDS_WORK_LIMIT, groupOdds, subjectGroupOdds } =
  await import('../../src/ui/model/groupOdds.js');
const { GRADE_COST } = await import('../../src/ui/model/groupOddsMath.js');
const { helperMark } = await import('../../src/ui/model/groupOddsPlan.js');

const REAL = recordedRollDouble();
const Roll = createLabRoll({
  random: () => 0.5,
  replaceFormulaData: REAL.replaceFormulaData,
  validate: REAL.validate,
});
const ACTOR = { name: 'Rook', getRollData: () => ({}) };
const MODIFIED = { name: 'Rook', getRollData: () => ({ low: 1, top: 9, mid: 5 }) };
const LIBRARY = [
  { id: 'low', label: 'Low', expression: '@low' },
  { id: 'top', label: 'Top', expression: '@top' },
  { id: 'mid', label: 'Mid', expression: '@mid' },
];

const near = (actual, expected, note) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${note}: ${actual} vs ${expected}`);

const faces = (n) => Array.from({ length: n }, (_, i) => i + 1);
const uniform = (n) => new Map(faces(n).map((f) => [f, 1 / n]));

/** Probability that `holds(...rolls)` is true over independent draws of the given distributions. */
function chance(distributions, holds) {
  let total = 0;
  const walk = (index, rolls, p) => {
    if (index === distributions.length) {
      if (holds(...rolls)) total += p;
      return;
    }
    for (const [value, q] of distributions[index]) walk(index + 1, [...rolls, value], p * q);
  };
  walk(0, [], 1);
  return total;
}

/** The distribution of the lowest (or highest) of `n` dice of `sides`, by enumeration. */
function kept(sides, n, lowest) {
  const distribution = new Map();
  const walk = (rolled) => {
    if (rolled.length === n) {
      const face = lowest ? Math.min(...rolled) : Math.max(...rolled);
      distribution.set(face, (distribution.get(face) ?? 0) + (1 / sides) ** n);
      return;
    }
    for (const face of faces(sides)) walk([...rolled, face]);
  };
  walk([]);
  return distribution;
}

/** The nets of a pool of `dice` dice, each a success with chance `each`. */
function pool(dice, each) {
  const choose = (n, k) => (k === 0 ? 1 : (choose(n, k - 1) * (n - k + 1)) / k);
  return new Map(
    Array.from({ length: dice + 1 }, (_, k) => [
      k,
      choose(dice, k) * each ** k * (1 - each) ** (dice - k),
    ])
  );
}

function system({ slot = {}, group, tiers, mode = 'simple', policy = 'addAll', modifiers } = {}) {
  const sys = {
    id: 'sys',
    resolutionMode: mode,
    features: { craftingChecks: true, salvage: true },
    craftingCheck: {
      enabled: true,
      defaultModifierPolicy: policy,
      defaultModifierIds: [],
      group: normalizeGroupSettings({ level: 'optional', ...group }),
      simple: { rollFormula: '1d20', dc: 15, tiers, ...slot },
      routed: { rollFormula: '1d20', dc: 15, type: 'relative', relativeOutcomes: [], ...slot },
      progressive: { rollFormula: '1d6', ...slot },
    },
  };
  if (modifiers) {
    sys.modifiers = LIBRARY;
    sys.craftingCheck.defaultModifierIds = LIBRARY.map(({ id }) => id);
  }
  return sys;
}

const recipe = (id = 'r1', extra = {}) => ({ id, steps: [], ...extra });
const ask = (sys, { subject = recipe(), actor = ACTOR, ...options } = {}) =>
  groupOdds({ system: sys, kind: 'crafting', subjects: [subject], actor, Roll, ...options });
const figures = (sys, options = {}) => ask(sys, options).chance;

const HELP = { min: 0, max: 1, method: 'roll', adds: 'fixed', amount: 2, cap: null };
const STAGES = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
];
const COUNT = { die: 10, base: '2', threshold: '8', required: 1 };
const countCheck = (pool_ = {}) => ({
  rollFormula: '',
  evaluation: countEvaluation({ ...COUNT, ...pool_ }),
});
const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };

test('a single roll is one ordinary roll, whatever the shape, and alone follows who may finish', () => {
  const ordinary = chance([uniform(20)], (s) => s >= 15);
  const rows = [
    ['one roll', {}, true],
    ['one roll, required', { level: 'required', help: { ...HELP, min: 1 } }, false],
    ['one roll, a helper needed first', { help: { ...HELP, min: 1 } }, false],
    ['one roll, a character may not roll twice', { sameCharacter: 'refused' }, true],
    ['stages', { rollShape: 'stages', stages: STAGES }, true],
    ['stages, required', { level: 'required', rollShape: 'stages', stages: STAGES }, false],
    ['stages, refused', { rollShape: 'stages', stages: STAGES, sameCharacter: 'refused' }, false],
    ['one stage reads as one roll', { rollShape: 'stages', stages: STAGES.slice(0, 1) }, true],
  ];
  for (const [name, group, finishes] of rows) {
    const odds = figures(system({ group }));
    near(odds.single, ordinary, `${name}: single`);
    assert.equal(odds.alone === null, !finishes, `${name}: alone`);
  }
});

test('one person on a staged check takes forced disadvantage on every stage', () => {
  const lowest = kept(20, 2, true);
  const group = {
    rollShape: 'stages',
    stages: STAGES,
    combine: 'sum',
    sameCharacter: 'disadvantage',
  };
  const odds = figures(system({ slot: { dc: 22 }, group }));
  near(
    odds.alone,
    chance([lowest, lowest], (a, b) => a + b >= 22),
    'both stages disadvantaged'
  );
  near(
    odds.full,
    chance([uniform(20), uniform(20)], (a, b) => a + b >= 22),
    'a group'
  );
  near(odds.fewest, odds.full, 'stages have no helpers');
});

test('roll-under stages always average, sum or not, as the effective settings force', () => {
  const d20 = uniform(20);
  for (const combine of ['sum', 'average']) {
    const group = { rollShape: 'stages', stages: STAGES, combine };
    const odds = figures(system({ slot: { dc: 10, evaluation: UNDER }, group }));
    near(
      odds.full,
      chance([d20, d20], (a, b) => (a + b) / 2 <= 10),
      combine
    );
  }
});

test('roll-under margin help adds how far under the target a helper landed, with a modifier', () => {
  const sys = system({
    slot: { dc: 10, evaluation: UNDER },
    group: { help: { ...HELP, max: 2, adds: 'margin', cap: 3 } },
    modifiers: true,
  });
  sys.craftingCheck.defaultModifierIds = ['low'];
  const odds = figures(sys, { actor: MODIFIED });
  const d20 = uniform(20);
  const target = 11;
  const margin = (t) => Math.max(0, target - t);
  near(
    odds.single,
    chance([d20], (t) => t <= target),
    'the modifier raises the target'
  );
  near(
    odds.full,
    chance([d20, d20, d20], (t, a, b) => t <= target + Math.min(3, margin(a) + margin(b))),
    'full'
  );
});

test('a player-picks check is read at its best legal pick, and an absent limit is unlimited', () => {
  const d20 = uniform(20);
  const at = (bonus) => chance([d20], (s) => s + bonus >= 25);
  const picks = (limit) => {
    const sys = system({ slot: { dc: 25 }, policy: 'playerPicks', group: {}, modifiers: true });
    if (limit) sys.craftingCheck.maxModifierPicks = limit;
    return figures(sys, { actor: MODIFIED }).single;
  };
  near(picks(null), at(15), 'no limit');
  near(picks(2), at(14), 'the two best');
  near(picks(1), at(9), 'the best one');
});

test('a stage narrows the check modifiers to its subset, and a single roll uses them all', () => {
  const stages = [
    { id: 'a', name: 'A', modifierIds: ['low', 'mid'] },
    { id: 'b', name: 'B', modifierIds: ['top'] },
  ];
  const sys = system({
    slot: { dc: 25 },
    group: { rollShape: 'stages', stages, stageModifiers: 'perStage', combine: 'sum' },
    modifiers: true,
  });
  const odds = figures(sys, { actor: MODIFIED });
  const d20 = uniform(20);
  near(
    odds.full,
    chance([d20, d20], (a, b) => a + 6 + (b + 9) >= 25),
    'each stage its subset'
  );
  near(
    odds.single,
    chance([d20], (s) => s + 15 >= 25),
    'a single roll'
  );
});

test('a salvage target is its override, cut to a whole number, else the check dc, else 15', () => {
  const salvage = (dc = null) => ({
    id: 'sys',
    features: { salvage: true },
    salvageResolutionMode: 'simple',
    salvageCraftingCheck: {
      enabled: true,
      defaultModifierPolicy: 'addAll',
      defaultModifierIds: [],
      group: normalizeGroupSettings({ level: 'optional' }),
      simple: { rollFormula: '1d20', ...(dc !== null && { dc }) },
    },
  });
  const component = (id, dcOverride) => ({ id, salvage: { enabled: true, dcOverride } });
  const single = (sys, subject) =>
    groupOdds({ system: sys, kind: 'salvage', subjects: [subject], actor: ACTOR, Roll }).chance
      .single;
  const d20 = uniform(20);
  near(
    single(salvage(30), component('a', 18.9)),
    chance([d20], (s) => s >= 18),
    'the override'
  );
  near(
    single(salvage(12), component('b', null)),
    chance([d20], (s) => s >= 12),
    'the check dc'
  );
  near(
    single(salvage(), component('c', null)),
    chance([d20], (s) => s >= 15),
    'the fallback'
  );
  const both = groupOdds({
    system: salvage(30),
    kind: 'salvage',
    subjects: [component('a', 18), component('b', 10)],
    actor: ACTOR,
    Roll,
  });
  near(both.chance.single, (3 / 20 + 11 / 20) / 2, 'the even mean of two components');
});

test('a crafting tier sets the target, and its successes set a count check requirement', () => {
  const tiers = [
    { id: 'easy', name: 'Easy', dc: 10 },
    { id: 'hard', name: 'Hard', dc: 20 },
  ];
  const d20 = uniform(20);
  const answer = ask(system({ group: {}, tiers }), {
    subject: recipe('e', { checkTierId: 'easy' }),
  }).chance;
  near(
    answer.single,
    chance([d20], (s) => s >= 10),
    'the tier dc'
  );
  const counted = system({
    slot: { ...countCheck({ required: 2 }), tiers: [{ id: 't', name: 'T', dc: 0, successes: 1 }] },
    group: {},
  });
  const dice = pool(2, 0.3);
  near(
    figures(counted).single,
    chance([dice], (n) => n >= 2),
    'the pool requirement'
  );
  const tiered = figures(counted, { subject: recipe('r', { checkTierId: 't' }) }).single;
  near(
    tiered,
    chance([dice], (n) => n >= 1),
    'the tier requirement'
  );
});

test('subjects are averaged evenly, and only those that can be listed', () => {
  const tiers = [
    { id: 'easy', name: 'Easy', dc: 10 },
    { id: 'hard', name: 'Hard', dc: 20 },
  ];
  const sys = system({ group: { subjectsOff: ['off'] }, tiers });
  const subjects = [
    recipe('e', { checkTierId: 'easy' }),
    recipe('h', { checkTierId: 'hard' }),
    recipe('off'),
  ];
  const answer = groupOdds({ system: sys, kind: 'crafting', subjects, actor: ACTOR, Roll });
  near(answer.chance.single, (11 / 20 + 1 / 20) / 2, 'even mean of the two switched on');
  assert.deepEqual([answer.chance.subjects, answer.off], [2, ['off']]);
  const none = groupOdds({ system: sys, kind: 'crafting', subjects: [recipe('off')], Roll });
  assert.deepEqual([none.chance, none.results], [null, null]);
  assert.equal(groupOdds({ system: sys, kind: 'crafting', subjects: [], Roll }).chance, null);
});

const LEFT_OUT = [
  ['a macro target', { slot: { dcMode: 'dynamic' } }, 'macro-dc'],
  [
    'a character-value target',
    { slot: { evaluation: { ...UNDER, target: { source: 'attribute', expression: '@x' } } } },
    'character-dc',
  ],
  ['a formula that cannot be listed', { slot: { rollFormula: '2d6' } }, 'non-unit-count'],
  ['a progressive check without result difficulties', { mode: 'progressive' }, 'no-result-order'],
  [
    'a roll that reads the character, with no character',
    { slot: { rollFormula: '1d20 + @x', evaluation: UNDER } },
    'needs-preview-actor',
    { actor: null },
  ],
  [
    'a progressive check rolled under',
    { mode: 'progressive', slot: { evaluation: UNDER } },
    'progressive-under-unsupported',
    { resultDifficulties: () => [2, 4] },
  ],
  [
    'a forced bonus that cannot be listed',
    {
      slot: { advantage: { mode: 'bonus', bonusExpression: '2d6' } },
      group: { rollShape: 'stages', stages: STAGES, sameCharacter: 'disadvantage' },
    },
    'bonus-not-listable',
  ],
  [
    'a forced keep whose first die follows a character value',
    {
      slot: { rollFormula: '@x + 1d20', advantage: { mode: 'keep' } },
      group: { rollShape: 'stages', stages: STAGES, sameCharacter: 'disadvantage' },
    },
    'keep-not-listable',
    { actor: { name: 'Rook', getRollData: () => ({ x: 2 }) } },
  ],
  [
    'a keep that cannot be listed',
    {
      slot: { rollFormula: '1d20 + 1d4kh1', advantage: { mode: 'keep' } },
      group: { rollShape: 'stages', stages: STAGES, sameCharacter: 'disadvantage' },
    },
    'die-modifiers',
  ],
];

for (const [name, authored, reason, options = {}] of LEFT_OUT) {
  test(`${name} is left out of the average, with its reason`, () => {
    const sys = system({ group: {}, ...authored });
    const known = recipe('known');
    const answer = ask(sys, { subject: known, ...options });
    assert.equal(answer.chance, null);
    assert.deepEqual(answer.unknown, [{ id: 'known', reason }]);
  });
}

test('an unknown subject is named and leaves the known subject its own figure', () => {
  const sys = system({ mode: 'progressive', group: {} });
  const order = { known: [2, 4], other: [3], bare: [] };
  const difficulties = (subject) => order[subject.id];
  const only = ask(sys, { subject: recipe('known'), resultDifficulties: difficulties }).results;
  const mixed = groupOdds({
    system: sys,
    kind: 'crafting',
    subjects: [recipe('known'), recipe('bare')],
    actor: ACTOR,
    Roll,
    resultDifficulties: difficulties,
  });
  assert.deepEqual(mixed.unknown, [{ id: 'bare', reason: 'no-result-order' }]);
  assert.equal(mixed.results.subjects, 1);
  near(mixed.results.single, only.single, 'the known subject alone');
  const both = groupOdds({
    system: sys,
    kind: 'crafting',
    subjects: [recipe('known'), recipe('other')],
    actor: ACTOR,
    Roll,
    resultDifficulties: difficulties,
  });
  const lone = ask(sys, { subject: recipe('other'), resultDifficulties: difficulties }).results;
  assert.equal(both.results.subjects, 2);
  near(both.results.single, (only.single + lone.single) / 2, 'an even mean of two subjects');
});

describe('the pass mark skips tiers the engine cannot reach', () => {
  const routed = (type, outcomes) => ({
    kind: 'routed',
    args: {
      type,
      dc: 15,
      thresholdMode: 'meet',
      [type === 'fixed' ? 'fixedOutcomes' : 'relativeOutcomes']: outcomes,
    },
  });
  const hit = { success: true, start: 12, end: 20 };

  test('a fixed tier with no start, or no end, leaves the valid one its mark', () => {
    for (const broken of [
      { success: true, end: 20 },
      { success: true, start: 3 },
    ]) {
      assert.deepEqual(helperMark(routed('fixed', [broken, hit]), 'over'), {
        mark: 12,
        strict: false,
      });
    }
  });

  test('a relative tier with no dc leaves the valid one its mark', () => {
    const tiers = [{ success: true }, { success: true, dc: 3 }, { success: false, dc: -4 }];
    assert.deepEqual(helperMark(routed('relative', tiers), 'over'), { mark: 18, strict: false });
  });

  test('with no reachable successful tier no helper can pass', () => {
    const { mark } = helperMark(routed('fixed', [{ success: true, end: 20 }]), 'over');
    assert.equal(mark, Infinity);
  });

  test('unsorted successful ranges rolled under use the greatest end', () => {
    const bands = [
      { success: true, start: 5, end: 8 },
      { success: true, start: 1, end: 12 },
      { success: true, start: 9, end: 10 },
    ];
    assert.deepEqual(helperMark(routed('fixed', bands), 'under'), {
      mark: 15 - 12 - 1,
      strict: true,
    });
  });
});

test('a forced keep and bonus are listed exactly, in each form the engine can roll', () => {
  const group = {
    rollShape: 'stages',
    stages: STAGES,
    combine: 'sum',
    sameCharacter: 'disadvantage',
  };
  const d20 = uniform(20);
  const alone = (advantage, slot = {}) =>
    figures(system({ slot: { dc: 22, advantage, ...slot }, group })).alone;
  const lowest3 = kept(20, 3, true);
  near(
    alone({ mode: 'keep', extraDice: 2 }),
    chance([lowest3, lowest3], (a, b) => a + b >= 22),
    'three dice, keep the lowest'
  );
  const highest = kept(20, 2, false);
  const under = { dc: 10, evaluation: UNDER };
  near(
    alone({ mode: 'keep', extraDice: 1 }, under),
    chance([highest, highest], (a, b) => (a + b) / 2 <= 10),
    'roll-under keeps the highest'
  );
  near(
    alone({ mode: 'keep', extraDice: 1 }, { rollFormula: '1d20 + 1d4' }),
    chance(
      [kept(20, 2, true), uniform(4), kept(20, 2, true), uniform(4)],
      (a, x, b, y) => a + x + b + y >= 22
    ),
    'only the first die is kept'
  );
  near(
    alone({ mode: 'bonus', bonusExpression: '2' }),
    chance([d20, d20], (a, b) => a - 2 + (b - 2) >= 22),
    'a bonus that is a number'
  );
  const blocked = figures(
    system({ slot: { advantage: { mode: 'bonus', bonusExpression: '2d6' } }, group })
  );
  assert.equal(blocked, null);
});

test('forced count disadvantage removes dice even past the pool, leaving a zero pool', () => {
  const group = {
    rollShape: 'stages',
    stages: STAGES,
    combine: 'sum',
    sameCharacter: 'disadvantage',
  };
  const advantage = { countEnabled: true, countDice: 3 };
  const odds = figures(system({ slot: { ...countCheck(), advantage }, group }));
  near(odds.alone, 0, 'a zero pool never passes');
  near(
    odds.full,
    chance([pool(2, 0.3), pool(2, 0.3)], (a, b) => a + b >= 1),
    'a group'
  );
});

test('help by modifier adds the floored scalar per helper, bounded by the cap', () => {
  const d20 = uniform(20);
  const sys = (help) =>
    system({
      slot: { dc: 25 },
      group: { help: { ...HELP, method: 'modifier', ...help } },
      modifiers: true,
    });
  const run = (help) => figures(sys(help), { actor: MODIFIED });
  const bonus = 15;
  const uncapped = run({ min: 2, max: 3, amount: 99, cap: null });
  near(
    uncapped.fewest,
    chance([d20], (s) => s + bonus + 2 * bonus >= 25),
    'two helpers'
  );
  near(
    uncapped.full,
    chance([d20], (s) => s + bonus + 3 * bonus >= 25),
    'three helpers'
  );
  near(
    run({ max: 3, cap: 20 }).full,
    chance([d20], (s) => s + bonus + 20 >= 25),
    'the cap'
  );
  near(run({ max: 1 }).single, run({ max: 1, amount: 9 }).single, 'the amount is unused');
});

test('a progressive check recovers results under its award mode, alone and with help', () => {
  const d6 = uniform(6);
  const results = (awardMode, modifier = 0) => {
    const sys = system({
      mode: 'progressive',
      slot: { awardMode },
      group: { help: { ...HELP, max: 2, method: 'modifier', cap: null } },
      modifiers: modifier > 0,
    });
    if (modifier) sys.craftingCheck.defaultModifierIds = ['mid'];
    return ask(sys, { actor: MODIFIED, resultDifficulties: () => [2, 4] }).results;
  };
  const recovered = (mode, total) => {
    let left = total;
    let count = 0;
    for (const cost of [2, 4]) {
      if (!(mode === 'exceed' ? left > cost : left >= cost)) break;
      left -= cost;
      count += 1;
    }
    return count;
  };
  const mean = (mode, bonus = 0) =>
    [...d6].reduce((sum, [t, p]) => sum + p * recovered(mode, t + bonus), 0);
  for (const mode of ['equal', 'exceed']) {
    const odds = results(mode, 1);
    near(odds.single, mean(mode, 5), `${mode}: single`);
    near(odds.alone, odds.single, `${mode}: alone`);
    near(odds.fewest, odds.single, `${mode}: fewest`);
    near(odds.full, mean(mode, 5 + 10), `${mode}: full, two helpers add two modifiers`);
  }
});

test('a pass mark nobody reaches and a check that cannot fail both answer a number, not null', () => {
  const d20 = uniform(20);
  const margin = { ...HELP, max: 1, adds: 'margin' };
  const never = figures(system({ slot: { dc: 30 }, group: { help: margin } }));
  assert.deepEqual([never.single, never.fewest, never.full], [0, 0, 0]);
  const always = figures(system({ slot: { dc: -5 }, group: { help: margin } }));
  near(always.single, 1, 'cannot fail');
  near(
    always.full,
    chance([d20, d20], (s, h) => s + (h + 5) >= -5),
    'full'
  );
});

test('an exceed average is judged on the exact mean, fractional or not', () => {
  const d20 = uniform(20);
  const stages = faces(3).map((n) => ({ id: `s${n}`, name: `S${n}` }));
  const odds = figures(
    system({
      slot: { thresholdMode: 'exceed' },
      group: { rollShape: 'stages', stages, combine: 'average' },
    })
  );
  near(
    odds.full,
    chance([d20, d20, d20], (a, b, c) => (a + b + c) / 3 > 15),
    'three stages'
  );
});

test('an exceed comparison does not move a fixed band, as the engine ignores it there', () => {
  const bands = [
    { id: 'miss', name: 'Miss', success: false, start: 1, end: 11 },
    { id: 'hit', name: 'Hit', success: true, start: 12, end: 20 },
  ];
  const odds = (thresholdMode) =>
    figures(
      system({
        mode: 'routedByCheck',
        slot: { type: 'fixed', fixedOutcomes: bands, thresholdMode },
        group: {},
      })
    ).single;
  near(odds('exceed'), odds('meet'), 'exceed');
  near(odds('meet'), 9 / 20, 'the band');
});

test('dice that are listed one at a time are summed exactly', () => {
  const d6 = uniform(6);
  const odds = figures(system({ slot: { rollFormula: '1d6 + 1d6 + 1d6', dc: 12 }, group: {} }));
  near(
    odds.single,
    chance([d6, d6, d6], (a, b, c) => a + b + c >= 12),
    'three dice'
  );
  near(
    figures(system({ slot: { rollFormula: '1d6 + 1d6 + 1d6', dc: 10 }, group: {} })).single,
    0.625,
    'a multi-die sum'
  );
  const huge = ask(system({ slot: { rollFormula: '20d6', dc: 60 }, group: {} }));
  assert.deepEqual(huge.unknown, [{ id: 'r1', reason: 'non-unit-count' }]);
  const three = ask(system({ slot: { rollFormula: '3d6', dc: 12 }, group: {} }));
  assert.deepEqual(three.unknown, huge.unknown);
});

test('with no character and no modifiers the odds are the plain dice', () => {
  const d20 = uniform(20);
  const sys = system({ group: { help: { ...HELP, method: 'modifier' } } });
  const odds = figures(sys, { actor: null });
  near(
    odds.single,
    chance([d20], (s) => s >= 15),
    'single'
  );
  near(odds.full, odds.single, 'no modifier to add');
});

const WIDE = { min: 10, max: 10, method: 'roll', adds: 'margin', amount: 20, cap: null };

function probe(sys, options = {}) {
  const subject = recipe();
  const group = isGroupSubject({ kind: 'crafting', system: sys, subject });
  return {
    system: sys,
    kind: 'crafting',
    subject,
    settings: group.effective,
    slot: group.slot,
    evaluation: group.evaluation,
    actor: ACTOR,
    Roll,
    ...options,
  };
}

test('the largest legal settings fit the work limit, and the limit is a boundary', () => {
  const helpers = system({ slot: { rollFormula: '1d100', dc: 1 }, group: { help: WIDE } });
  const many = subjectGroupOdds(probe(helpers));
  assert.equal(many.ok, true);
  assert.ok(many.work > 100_000 && many.work < GROUP_ODDS_WORK_LIMIT, `work ${many.work}`);
  const stages = faces(6).map((n) => ({ id: `s${n}`, name: `S${n}` }));
  const six = system({
    slot: { rollFormula: '1d100', dc: 300 },
    group: { rollShape: 'stages', stages, combine: 'sum', sameCharacter: 'disadvantage' },
  });
  const staged = subjectGroupOdds(probe(six));
  assert.equal(staged.ok, true);
  assert.ok(staged.work < GROUP_ODDS_WORK_LIMIT, `work ${staged.work}`);
  const at = subjectGroupOdds({ ...probe(helpers), workLimit: many.work });
  const under = subjectGroupOdds({ ...probe(helpers), workLimit: many.work - 1 });
  assert.equal(at.ok, true);
  assert.deepEqual([under.ok, under.reason], [false, 'work-limit']);
});

test('listing, the kept-die loop and grading are each charged to the work', () => {
  const plain = subjectGroupOdds(probe(system({ group: { help: { ...HELP, max: 1 } } })));
  assert.ok(plain.work >= 20 + 20 * GRADE_COST, `listing and grading: ${plain.work}`);
  const group = { rollShape: 'stages', stages: STAGES, sameCharacter: 'disadvantage' };
  const forced = subjectGroupOdds(probe(system({ slot: { advantage: { mode: 'keep' } }, group })));
  const unforced = subjectGroupOdds(
    probe(system({ group: { ...group, sameCharacter: 'allowed' } }))
  );
  assert.ok(forced.work > unforced.work, 'the kept-die loop costs more than the plain listing');
});

test('the work budget is per subject', () => {
  const sys = system({ slot: { rollFormula: '1d100', dc: 1 }, group: { help: WIDE } });
  const one = subjectGroupOdds(probe(sys));
  const answer = groupOdds({
    system: sys,
    kind: 'crafting',
    subjects: [recipe('a'), recipe('b')],
    actor: ACTOR,
    Roll,
    workLimit: one.work,
  });
  assert.deepEqual([answer.chance.subjects, answer.unknown], [2, []]);
});
