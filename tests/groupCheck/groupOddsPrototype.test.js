/**
 * The group odds against the prototype's own maths. The oracle below is the prototype's
 * convolution (its one-roll help, stage combine and worse-of-two disadvantage) applied to
 * independently listed dice, run on the settings of its four demo systems. Where the product's
 * rules differ from the prototype the expectation is derived by hand and the test says which rule.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';
import { recordedRollDouble } from '../helpers/recordedRollParse.js';
import { createLabRoll } from '../view-lab/foundry/labRoll.js';

installFoundryEnv();
globalThis.foundry.dice = { terms: { Die: class Die {} } };

const { normalizeGroupSettings } = await import('../../src/systems/groupCheck/groupSettings.js');
const { groupOdds } = await import('../../src/ui/model/groupOdds.js');

const REAL = recordedRollDouble();
const Roll = createLabRoll({
  random: () => 0.5,
  replaceFormulaData: REAL.replaceFormulaData,
  validate: REAL.validate,
});
const ACTOR = { name: 'Rook', getRollData: () => ({ lore: 2, hand: 3 }) };
const LIBRARY = [
  { id: 'tn-lore', label: 'Lore', expression: '@lore' },
  { id: 'tn-hand', label: 'Hand', expression: '@hand' },
];

const near = (actual, expected, note) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${note}: ${actual} vs ${expected}`);

const add = (m, k, p) => m.set(k, (m.get(k) ?? 0) + p);
const jn = (a, b, f = (x, y) => x + y) => {
  const m = new Map();
  for (const [x, p] of a) for (const [y, q] of b) add(m, f(x, y), p * q);
  return m;
};
const mp = (a, f) => {
  const m = new Map();
  for (const [x, p] of a) add(m, f(x), p);
  return m;
};
const ms = (a, ok) => [...a].reduce((s, [x, p]) => s + (ok(x) ? p : 0), 0);
const die = (n, bonus = 0) => new Map(Array.from({ length: n }, (_, i) => [i + 1 + bonus, 1 / n]));
const worse = (a) => jn(a, a, Math.min);

/** The prototype's one-roll group distribution: help by roll, `adds` set or margin, bounded. */
function protoOneRoll(one, need, { max, adds, amount, cap }) {
  const each = mp(one, (x) => (x < need ? 0 : adds === 'margin' ? x - need : amount));
  let help = new Map([[0, 1]]);
  for (let i = 0; i < max; i += 1) help = mp(jn(help, each), (x) => Math.min(x, cap));
  return jn(one, help);
}

const protoStages = (dists, combine) => {
  const all = dists.reduce((a, b) => jn(a, b));
  return combine === 'avg' ? mp(all, (x) => x / dists.length) : all;
};

function craftingSystem({ slot, group, slotName = 'simple', mode = 'simple' }) {
  return {
    id: 'sys',
    resolutionMode: mode,
    modifiers: LIBRARY,
    features: { craftingChecks: true },
    craftingCheck: {
      enabled: true,
      defaultModifierPolicy: 'addAll',
      defaultModifierIds: LIBRARY.map(({ id }) => id),
      group: normalizeGroupSettings({ level: 'optional', ...group }),
      [slotName]: { rollFormula: '1d20', dc: 15, ...slot },
    },
  };
}

const ask = (system, kind, subject) =>
  groupOdds({ system, kind, subjects: [subject], actor: ACTOR, Roll });

test('RUNE: one roll with the prototype defaults matches figure for figure', () => {
  const group = { help: { min: 0, max: 3, method: 'roll', adds: 'fixed', amount: 2, cap: 5 } };
  const { chance } = ask(craftingSystem({ group }), 'crafting', { id: 'r', steps: [] });
  // The modifiers add +5 to a d20 against DC 15; the prototype's `mark` is the DC.
  const one = die(20, 5);
  const proto = protoOneRoll(one, 15, { max: 3, adds: 'set', amount: 2, cap: 5 });
  near(
    chance.single,
    ms(one, (x) => x >= 15),
    'single is its one-roll column'
  );
  near(
    chance.full,
    ms(proto, (x) => x >= 15),
    'full is its group column'
  );
  near(chance.alone, chance.single, 'no helper is required');
});

test('TONIC: two stages, each with its own modifier, averaged, match', () => {
  const stages = [
    { id: 'a', name: 'A', modifierIds: ['tn-lore'] },
    { id: 'b', name: 'B', modifierIds: ['tn-hand'] },
  ];
  const group = { rollShape: 'stages', stages, stageModifiers: 'perStage', combine: 'average' };
  const { chance } = ask(craftingSystem({ group }), 'crafting', { id: 'r', steps: [] });
  const proto = protoStages([die(20, 2), die(20, 3)], 'avg');
  near(
    chance.full,
    ms(proto, (x) => x >= 15),
    'group'
  );
  near(chance.alone, chance.full, 'one person may roll every stage, without disadvantage');
  near(
    chance.single,
    ms(die(20, 5), (x) => x >= 15),
    'one ordinary roll carries both modifiers'
  );
});

test('FORGE: a required count check matches, except that one person cannot finish it', () => {
  const evaluation = {
    product: 'count',
    direction: 'over',
    pool: { die: 10, base: '2', threshold: '8', required: 2 },
  };
  const group = {
    level: 'required',
    help: { min: 1, max: 2, method: 'roll', adds: 'fixed', amount: 1, cap: 2 },
  };
  const system = craftingSystem({ slot: { rollFormula: '', evaluation }, group });
  system.craftingCheck.defaultModifierIds = [];
  const { chance } = ask(system, 'crafting', { id: 'r', steps: [] });
  const pool = new Map([
    [0, 0.49],
    [1, 0.42],
    [2, 0.09],
  ]);
  const proto = protoOneRoll(pool, 2, { max: 2, adds: 'set', amount: 1, cap: 2 });
  near(
    chance.single,
    ms(pool, (x) => x >= 2),
    'single is its one-roll column'
  );
  near(
    chance.full,
    ms(proto, (x) => x >= 2),
    'full is its group column'
  );
  assert.equal(chance.alone, null, 'deviation: one person may not complete a required check');
  near(
    chance.fewest,
    ms(protoOneRoll(pool, 2, { max: 1, adds: 'set', amount: 1, cap: 2 }), (x) => x >= 2),
    'fewest'
  );
});

test('HUNT: summed stages match, and one person takes disadvantage on every stage', () => {
  const stages = [
    { id: 'a', name: 'A', modifierIds: ['tn-lore'] },
    { id: 'b', name: 'B', modifierIds: ['tn-hand'] },
  ];
  const group = {
    rollShape: 'stages',
    stages,
    stageModifiers: 'perStage',
    combine: 'sum',
    sameCharacter: 'disadvantage',
  };
  const system = {
    id: 'sys',
    modifiers: LIBRARY,
    features: { salvage: true },
    salvageResolutionMode: 'simple',
    salvageCraftingCheck: {
      enabled: true,
      defaultModifierPolicy: 'addAll',
      defaultModifierIds: LIBRARY.map(({ id }) => id),
      group: normalizeGroupSettings({ level: 'optional', ...group }),
      simple: { rollFormula: '1d20', dc: 30 },
    },
  };
  const { chance } = ask(system, 'salvage', { id: 'c', salvage: { enabled: true } });
  const together = protoStages([die(20, 2), die(20, 3)], 'sum');
  const apart = protoStages([worse(die(20, 2)), worse(die(20, 3))], 'sum');
  near(
    chance.full,
    ms(together, (x) => x >= 30),
    'group'
  );
  near(
    chance.alone,
    ms(apart, (x) => x >= 30),
    'alone, worse of two rolls per stage'
  );
});

test('a progressive check matches on the results recovered', () => {
  const group = { help: { min: 0, max: 2, method: 'modifier', adds: 'fixed', amount: 1, cap: 3 } };
  const system = craftingSystem({
    group,
    mode: 'progressive',
    slotName: 'progressive',
    slot: { rollFormula: '1d6' },
  });
  system.craftingCheck.defaultModifierIds = ['tn-lore'];
  const answer = groupOdds({
    system,
    kind: 'crafting',
    subjects: [{ id: 'r', steps: [] }],
    actor: ACTOR,
    Roll,
    resultDifficulties: () => [2, 4],
  });
  // The modifier adds 2; two helpers add 2 each, bounded by the cap of 3.
  const marks = [2, 6];
  const recovered = (d) =>
    [...d].reduce((s, [x, p]) => s + p * marks.filter((m) => x >= m).length, 0);
  near(answer.results.single, recovered(die(6, 2)), 'single');
  near(answer.results.full, recovered(die(6, 2 + 3)), 'full');
  assert.equal(answer.chance, null);
});

test('deviation: a player-picks check with no limit applies every modifier, not the best one', () => {
  const system = craftingSystem({ group: {}, slot: { dc: 25 } });
  system.craftingCheck.defaultModifierPolicy = 'playerPicks';
  const { chance } = ask(system, 'crafting', { id: 'r', steps: [] });
  // The prototype reads an absent limit as 1 and keeps only Hand: +3. An absent limit is
  // unlimited, so both modifiers apply: +5.
  near(
    chance.single,
    ms(die(20, 5), (x) => x >= 25),
    'both modifiers'
  );
  assert.notEqual(
    chance.single,
    ms(die(20, 3), (x) => x >= 25)
  );
});
