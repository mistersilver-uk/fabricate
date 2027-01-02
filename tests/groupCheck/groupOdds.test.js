/**
 * The group odds are exact convolutions of listed outcomes (resolution-modes § Group Odds).
 * Every expected value below is derived by brute force from the rule, over the same dice.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';
import { recordedRollDouble } from '../helpers/recordedRollParse.js';
import { createLabRoll } from '../view-lab/foundry/labRoll.js';

installFoundryEnv();
globalThis.foundry.dice = { terms: { Die: class Die {} } };

const { isGroupSubject, normalizeGroupSettings } =
  await import('../../src/systems/groupCheck/groupSettings.js');
const { GROUP_ODDS_WORK_LIMIT, groupOdds, subjectGroupOdds } =
  await import('../../src/ui/model/groupOdds.js');

const REAL = recordedRollDouble();
const Roll = createLabRoll({
  random: () => 0.5,
  replaceFormulaData: REAL.replaceFormulaData,
  validate: REAL.validate,
});
const ACTOR = { name: 'Rook', getRollData: () => ({}) };
const CLOSE = 1e-9;

const near = (actual, expected, note) =>
  assert.ok(Math.abs(actual - expected) < CLOSE, `${note}: ${actual} vs ${expected}`);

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

function system({ slot = {}, group, tiers, mode = 'simple', policy = 'addAll' } = {}) {
  return {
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
}

const recipe = (id = 'r1', extra = {}) => ({ id, steps: [], ...extra });
const one = (sys, subject = recipe(), options = {}) => {
  const [group] = [
    groupOdds({
      system: sys,
      kind: 'crafting',
      subjects: [subject],
      actor: ACTOR,
      Roll,
      ...options,
    }),
  ];
  return group;
};

test('alone, with the fewest helpers and with full help on a roll-high check', () => {
  const sys = system({
    group: { help: { min: 0, max: 1, method: 'roll', adds: 'fixed', amount: 2, cap: null } },
  });
  const { chance: odds } = one(sys);
  const d20 = uniform(20);
  near(
    odds.alone,
    chance([d20], (s) => s >= 15),
    'alone'
  );
  near(odds.fewest, odds.alone, 'no helper is required');
  near(
    odds.full,
    chance([d20, d20], (s, h) => s + (h >= 15 ? 2 : 0) >= 15),
    'full'
  );
});

test('a margin help is the helper margin, bounded by the cap, and the fewest helpers are counted', () => {
  const sys = system({
    group: { help: { min: 1, max: 3, method: 'roll', adds: 'margin', amount: 2, cap: 4 } },
  });
  const { chance: odds } = one(sys);
  const d20 = uniform(20);
  const margin = (h) => (h >= 15 ? h - 15 : 0);
  near(
    odds.fewest,
    chance([d20, d20], (s, h) => s + Math.min(4, margin(h)) >= 15),
    'fewest'
  );
  near(
    odds.full,
    chance(
      [d20, d20, d20, d20],
      (s, a, b, c) => s + Math.min(4, margin(a) + margin(b) + margin(c)) >= 15
    ),
    'full'
  );
});

test('under the exceed comparison a pass must beat the target and the margin is one less', () => {
  const sys = system({
    slot: { thresholdMode: 'exceed' },
    group: { help: { min: 0, max: 1, method: 'roll', adds: 'margin', amount: 2, cap: null } },
  });
  const { chance: odds } = one(sys);
  const d20 = uniform(20);
  near(
    odds.alone,
    chance([d20], (s) => s > 15),
    'alone'
  );
  near(
    odds.full,
    chance([d20, d20], (s, h) => s + (h > 15 ? h - 16 : 0) > 15),
    'full'
  );
});

test('a roll-under check is raised at its target by a passing helper', () => {
  const evaluation = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
  const sys = system({
    slot: { dc: 10, evaluation },
    group: { help: { min: 0, max: 1, method: 'roll', adds: 'fixed', amount: 3, cap: null } },
  });
  const { chance: odds } = one(sys);
  const d20 = uniform(20);
  near(
    odds.alone,
    chance([d20], (s) => s <= 10),
    'alone'
  );
  near(
    odds.full,
    chance([d20, d20], (s, h) => s <= 10 + (h <= 10 ? 3 : 0)),
    'full'
  );
});

test('a count check adds successes for a helper who met the successes needed', () => {
  const evaluation = {
    product: 'count',
    direction: 'over',
    pool: { die: 10, base: '2', threshold: '8', required: 2 },
  };
  const sys = system({
    slot: { rollFormula: '', evaluation },
    group: { help: { min: 0, max: 1, method: 'roll', adds: 'fixed', amount: 1, cap: null } },
  });
  const { chance: odds } = one(sys);
  const pool = new Map([
    [0, 0.49],
    [1, 0.42],
    [2, 0.09],
  ]);
  near(odds.alone, 0.09, 'alone');
  near(
    odds.full,
    chance([pool, pool], (s, h) => s + (h >= 2 ? 1 : 0) >= 2),
    'full'
  );
});

test('a progressive check answers the mean results recovered, never a chance', () => {
  const sys = system({ mode: 'progressive', group: {} });
  const { chance: none, results } = one(sys, recipe(), { resultDifficulties: () => [2, 4] });
  assert.equal(none, null);
  const d6 = uniform(6);
  const recovered = (t) => (t >= 2 ? 1 : 0) + (t >= 6 ? 1 : 0);
  const mean = [...d6].reduce((sum, [t, p]) => sum + p * recovered(t), 0);
  near(results.alone, mean, 'alone');
});

test('stages are summed or averaged, and a lone character takes forced disadvantage', () => {
  const stages = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];
  const d20 = uniform(20);
  const lowest = new Map(faces(20).map((k) => [k, (2 * (20 - k) + 1) / 400]));
  const averaged = one(
    system({
      group: { rollShape: 'stages', stages, combine: 'average', sameCharacter: 'disadvantage' },
    })
  ).chance;
  near(
    averaged.full,
    chance([d20, d20], (a, b) => (a + b) / 2 >= 15),
    'group average'
  );
  near(averaged.fewest, averaged.full, 'stages have no helpers');
  near(
    averaged.alone,
    chance([lowest, lowest], (a, b) => (a + b) / 2 >= 15),
    'alone, disadvantaged'
  );
  const summed = one(system({ group: { rollShape: 'stages', stages, combine: 'sum' } })).chance;
  near(
    summed.full,
    chance([d20, d20], (a, b) => a + b >= 15),
    'group sum'
  );
  near(summed.alone, summed.full, 'allowed means no penalty');
  const refused = one(
    system({ group: { rollShape: 'stages', stages, sameCharacter: 'refused' } })
  ).chance;
  assert.equal(refused.alone, null);
});

test('a forced count disadvantage removes its dice from the pool of a lone character', () => {
  const evaluation = {
    product: 'count',
    direction: 'over',
    pool: { die: 10, base: '2', threshold: '8', required: 1 },
  };
  const stages = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];
  const sys = system({
    slot: { rollFormula: '', evaluation },
    group: { rollShape: 'stages', stages, combine: 'sum', sameCharacter: 'disadvantage' },
  });
  const { chance: odds } = one(sys);
  near(odds.alone, 1 - 0.7 ** 2, 'one die per stage');
  near(odds.full, 1 - 0.7 ** 4, 'two dice per stage');
});

test('each subject is graded at its own target and the answer is their even mean', () => {
  const tiers = [
    { id: 't1', name: 'Easy', dc: 10 },
    { id: 't2', name: 'Hard', dc: 20 },
  ];
  const sys = system({ group: {}, tiers });
  const answer = groupOdds({
    system: sys,
    kind: 'crafting',
    actor: ACTOR,
    Roll,
    subjects: [recipe('e', { checkTierId: 't1' }), recipe('h', { checkTierId: 't2' })],
  });
  near(answer.chance.alone, (11 / 20 + 1 / 20) / 2, 'even mean of 55% and 5%');
  assert.equal(answer.chance.subjects, 2);
});

test('a switched-off subject is not averaged, and with none on the answer is null', () => {
  const sys = system({ group: { subjectsOff: ['off'] } });
  const answer = groupOdds({
    system: sys,
    kind: 'crafting',
    actor: ACTOR,
    Roll,
    subjects: [recipe('off')],
  });
  assert.equal(answer.chance, null);
  assert.equal(answer.results, null);
  assert.deepEqual(answer.off, ['off']);
  const none = groupOdds({ system: system({ group: {} }), kind: 'crafting', subjects: [], Roll });
  assert.equal(none.chance, null);
});

test('an unknown target is left out of the average and named', () => {
  const sys = system({ group: {} });
  sys.craftingCheck.simple.evaluation = {
    product: 'sum',
    direction: 'under',
    target: { source: 'attribute', expression: '@x' },
  };
  const attribute = groupOdds({
    system: sys,
    kind: 'crafting',
    actor: ACTOR,
    Roll,
    subjects: [recipe('a')],
  });
  assert.equal(attribute.chance, null);
  assert.deepEqual(attribute.unknown, [{ id: 'a', reason: 'character-dc' }]);
  const macro = system({ group: {}, slot: { dcMode: 'dynamic' } });
  const dynamic = groupOdds({
    system: macro,
    kind: 'crafting',
    actor: ACTOR,
    Roll,
    subjects: [recipe('m')],
  });
  assert.deepEqual(dynamic.unknown, [{ id: 'm', reason: 'macro-dc' }]);
  const unlisted = system({ group: {}, slot: { rollFormula: '2d6kh1' } });
  const formula = groupOdds({
    system: unlisted,
    kind: 'crafting',
    actor: ACTOR,
    Roll,
    subjects: [recipe('f')],
  });
  assert.equal(formula.chance, null);
  assert.equal(formula.unknown.length, 1);
});

test('a routed fixed check passes at the start of its lowest successful band', () => {
  const band = (id, start, end, success) => ({ id, name: id, success, start, end });
  const sys = system({
    mode: 'routedByCheck',
    slot: {
      type: 'fixed',
      fixedOutcomes: [
        band('miss', 1, 11, false),
        band('ok', 12, 17, true),
        band('great', 18, 20, true),
      ],
    },
    group: { help: { min: 0, max: 1, method: 'roll', adds: 'margin', amount: 2, cap: null } },
  });
  const { chance: odds } = one(sys);
  const d20 = uniform(20);
  near(
    odds.alone,
    chance([d20], (s) => s >= 12),
    'alone'
  );
  // A combined total above the top band is in no band, as the engine grades it.
  const inBands = (total) => total >= 12 && total <= 20;
  near(
    odds.full,
    chance([d20, d20], (s, h) => inBands(s + (h >= 12 ? h - 12 : 0))),
    'full'
  );
});

test('the work is bounded: the largest legal settings fit, and a small limit answers unknown', () => {
  const stages = faces(6).map((n) => ({ id: `s${n}`, name: `S${n}` }));
  const big = system({
    slot: { rollFormula: '1d100', dc: 60 },
    group: { help: { min: 0, max: 10, method: 'roll', adds: 'margin', amount: 20, cap: null } },
  });
  const helpers = subjectGroupOdds(probe(big));
  assert.equal(helpers.ok, true);
  assert.ok(helpers.work > 0 && helpers.work < GROUP_ODDS_WORK_LIMIT, `work ${helpers.work}`);
  const staged = system({
    slot: { rollFormula: '1d100', dc: 60 },
    group: { rollShape: 'stages', stages, combine: 'sum' },
  });
  const sixStages = subjectGroupOdds(probe(staged));
  assert.equal(sixStages.ok, true);
  assert.ok(sixStages.work < GROUP_ODDS_WORK_LIMIT, `work ${sixStages.work}`);
  const refused = subjectGroupOdds({ ...probe(big), workLimit: 100 });
  assert.deepEqual([refused.ok, refused.reason], [false, 'work-limit']);
});

function probe(sys) {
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
  };
}

test('a forced bonus-mode disadvantage takes the bonus die off each stage of a lone character', () => {
  const stages = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];
  const sys = system({
    slot: { advantage: { mode: 'bonus', bonusExpression: '1d4', offerDisadvantage: false } },
    group: { rollShape: 'stages', stages, combine: 'sum', sameCharacter: 'disadvantage' },
  });
  const { chance: odds } = one(sys);
  const d20 = uniform(20);
  const d4 = uniform(4);
  near(
    odds.alone,
    chance([d20, d4, d20, d4], (a, x, b, y) => a - x + (b - y) >= 15),
    'alone'
  );
  near(
    odds.full,
    chance([d20, d20], (a, b) => a + b >= 15),
    'group'
  );
});

test('a single roll is one ordinary roll, and one person may not finish a required check', () => {
  const stages = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];
  const d20 = uniform(20);
  const ordinary = chance([d20], (s) => s >= 15);
  const optional = one(system({ group: {} })).chance;
  near(optional.single, ordinary, 'single');
  near(optional.alone, ordinary, 'one person, no help needed');
  const help = { min: 1, max: 2, method: 'roll', adds: 'fixed', amount: 2, cap: null };
  const required = one(system({ group: { level: 'required', help } })).chance;
  near(required.single, ordinary, 'single still answers');
  assert.equal(required.alone, null);
  const waiting = one(system({ group: { level: 'optional', help } })).chance;
  assert.equal(waiting.alone, null, 'the final roll waits for helpers');
  const staged = one(
    system({ group: { level: 'required', rollShape: 'stages', stages, combine: 'sum' } })
  ).chance;
  near(staged.single, ordinary, 'a staged single is one ordinary roll, not the stages');
  assert.equal(staged.alone, null);
  near(
    staged.full,
    chance([d20, d20], (a, b) => a + b >= 15),
    'the group still answers'
  );
});

const LIBRARY = [
  { id: 'low', label: 'Low', expression: '@low' },
  { id: 'top', label: 'Top', expression: '@top' },
  { id: 'mid', label: 'Mid', expression: '@mid' },
];
const MODIFIED = { name: 'Rook', getRollData: () => ({ low: 1, top: 9, mid: 5 }) };

function modified(options, slot = { dc: 25 }) {
  const sys = system({ slot, ...options });
  sys.modifiers = LIBRARY;
  sys.craftingCheck.defaultModifierIds = LIBRARY.map(({ id }) => id);
  return sys;
}

const withActor = (sys) =>
  groupOdds({ system: sys, kind: 'crafting', subjects: [recipe()], actor: MODIFIED, Roll }).chance;

test('a player-picks check is read at the best legal pick, and an absent limit is unlimited', () => {
  const d20 = uniform(20);
  const at = (bonus) => chance([d20], (s) => s + bonus >= 25);
  near(withActor(modified({ policy: 'playerPicks', group: {} })).single, at(15), 'no limit');
  const two = modified({ policy: 'playerPicks', group: {} });
  two.craftingCheck.maxModifierPicks = 2;
  near(withActor(two).single, at(14), 'the two best');
  const one_ = modified({ policy: 'playerPicks', group: {} });
  one_.craftingCheck.maxModifierPicks = 1;
  near(withActor(one_).single, at(9), 'the best one');
});

test('a stage narrows the check modifiers to its subset, as a real stage roll does', () => {
  const stages = [
    { id: 'a', name: 'A', modifierIds: ['low', 'mid'] },
    { id: 'b', name: 'B', modifierIds: ['top'] },
  ];
  const sys = modified({
    group: { rollShape: 'stages', stages, stageModifiers: 'perStage', combine: 'sum' },
  });
  const odds = withActor(sys);
  const d20 = uniform(20);
  near(
    odds.full,
    chance([d20, d20], (a, b) => a + 6 + (b + 9) >= 25),
    'each stage its subset'
  );
  near(
    odds.single,
    chance([d20], (s) => s + 15 >= 25),
    'a single roll uses every modifier'
  );
});

test('a combined total above the top band is in no band, so help can lower the odds', () => {
  const band = (id, start, end, success) => ({ id, name: id, success, start, end });
  const sys = system({
    mode: 'routedByCheck',
    slot: { type: 'fixed', fixedOutcomes: [band('miss', 1, 10, false), band('hit', 11, 20, true)] },
    group: { help: { min: 0, max: 1, method: 'roll', adds: 'fixed', amount: 15, cap: null } },
  });
  const { chance: odds } = one(sys);
  near(odds.single, 0.5, 'alone');
  // s <= 5 and a passing helper lands in the hit band; s >= 11 survives only when the helper fails.
  near(odds.full, (5 / 20) * 0.5 + 0.5 * 0.5, 'above the top band fails');
});
