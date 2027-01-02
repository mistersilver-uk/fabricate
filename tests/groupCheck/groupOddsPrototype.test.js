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
