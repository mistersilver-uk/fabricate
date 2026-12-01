/** Survivors of the #3019 P1 mutation pass: Action Difficulty resolution, the landing rank and the difficulty types. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  difficultyField,
  resolveActionDifficulty,
} from '../src/systems/iterative/actionDifficulty.js';
import { landedCheckSummary } from '../src/systems/iterative/checkLanding.js';
import {
  difficultyEntry,
  difficultyFault,
  normalizeDifficulty,
  normalizeIterativeCheck,
} from '../src/systems/normalize/iterativeCheck.js';

const TIERS = [
  { id: 'easy', name: 'Easy', dc: -2, adjustment: null, successes: null },
  { id: 'hard', name: 'Hard', dc: 5, adjustment: null, successes: null },
];
const ROUTED = {
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  tiers: TIERS,
  relativeOutcomes: [{ id: 'pass', name: 'Pass', success: true, dc: 0 }],
};
const hammer = (difficulty) => ({ id: 'hammer', label: 'Hammer', difficulty });
const recipe = ({ checkTierId = null, difficulty } = {}) => ({
  id: 'blade',
  checkTierId,
  iterative: {
    counters: [],
    ...(difficulty && { actionDifficulty: [{ actionId: 'hammer', difficulty }] }),
  },
});
const resolve = (action, recipeLike = recipe()) =>
  resolveActionDifficulty({ routed: ROUTED, recipe: recipeLike, action });
const SYSTEM = { source: 'system', tierId: null, custom: null, label: null };

describe('resolveActionDifficulty: survivors', () => {
  it('answers the system default for a recipe Check tier the check no longer holds', () => {
    assert.deepEqual(resolve(hammer(undefined), recipe({ checkTierId: 'deleted' })), SYSTEM);
  });

  it('lets a tier beat a custom value held in the same pick, on an action and an override', () => {
    const both = { tierId: 'easy', dc: 18 };
    assert.equal(resolve(hammer(both)).custom, null);
    assert.equal(resolve(hammer(both)).tierId, 'easy');
    const overridden = resolve(hammer(undefined), recipe({ difficulty: both }));
    assert.deepEqual(
      [overridden.source, overridden.tierId, overridden.custom],
      ['recipe', 'easy', null]
    );
  });

  it('keeps the custom value of an override whose tier was deleted, never the action pick', () => {
    const resolved = resolve(
      hammer({ tierId: 'easy' }),
      recipe({ difficulty: { tierId: 'deleted', dc: 7 } })
    );
    assert.deepEqual(resolved, {
      source: 'recipe',
      tierId: null,
      custom: { field: 'dc', value: 7 },
      label: null,
    });
  });

  it('reads zero as a pick, and a non-number or NaN as none', () => {
    assert.deepEqual(resolve(hammer({ dc: 0 })).custom, { field: 'dc', value: 0 });
    for (const dc of ['12', NaN, Infinity, null, true]) {
      const resolved = resolve(hammer({ dc }), recipe({ checkTierId: 'hard' }));
      assert.deepEqual([resolved.source, resolved.tierId], ['recipeTier', 'hard'], String(dc));
    }
  });

  it('reads successes under a count, whatever the target source', () => {
    const count = { ...ROUTED, evaluation: { product: 'count', target: { source: 'attribute' } } };
    assert.equal(difficultyField(count), 'successes');
  });
});

describe('landedCheckSummary: ranking survivors', () => {
  const landed = (outcomeId) => ({ success: true, outcomeId, value: null, landed: true });
  const off = { enabled: false, landingOutcomeId: null };

  it('ranks a roll-under fixed check the other way round', () => {
    const outcomes = [
      { id: 'crit', name: 'Crit', success: true, start: 1, end: 1 },
      { id: 'hit', name: 'Hit', success: true, start: 2, end: 10 },
      { id: 'miss', name: 'Miss', success: false, start: 11, end: 20 },
    ];
    const over = { type: 'fixed', rollFormula: '1d20', fixedOutcomes: outcomes };
    assert.deepEqual(landedCheckSummary(off, over), landed('crit'), 'over: the lowest start');
    const under = { ...over, evaluation: { product: 'sum', direction: 'under' } };
    assert.deepEqual(landedCheckSummary(off, under), landed('hit'), 'under: the highest start');
  });

  it('ranks a character-value multiply check by its adjustment, in either direction', () => {
    const relativeOutcomes = [
      { id: 'a', name: 'A', success: true, adjustment: 1.5 },
      { id: 'b', name: 'B', success: true, adjustment: 1 },
      { id: 'f', name: 'F', success: false, adjustment: null },
    ];
    const target = { source: 'attribute', adjustmentKind: 'multiply' };
    const routed = (direction) => ({
      type: 'relative',
      rollFormula: '1d20',
      dc: 12,
      relativeOutcomes,
      evaluation: { product: 'sum', direction, target },
    });
    assert.deepEqual(landedCheckSummary(off, routed('over')), landed('b'));
    assert.deepEqual(landedCheckSummary(off, routed('under')), landed('a'));
  });

  it('reads a landing id of only whitespace as none', () => {
    assert.deepEqual(normalizeIterativeCheck({ enabled: false, landingOutcomeId: '  ' }), {
      enabled: false,
      landingOutcomeId: null,
    });
  });
});

describe('the difficulty types: survivors', () => {
  it('keeps a zero as a value, never as an absent field', () => {
    const zeros = { dc: 0, adjustment: 0, successes: 0 };
    assert.equal(difficultyFault(zeros), null);
    assert.deepEqual(normalizeDifficulty(zeros), zeros);
    assert.deepEqual(difficultyEntry(zeros), { difficulty: zeros });
  });

  it('faults a false, an empty string and an unsafe integer, never coercing them', () => {
    assert.equal(difficultyFault({ dc: false }), 'dc');
    assert.equal(difficultyFault({ adjustment: '' }), 'adjustment');
    assert.equal(difficultyFault({ dc: 2 ** 53 }), 'dc');
  });

  it('holds the success count inside 0 to 20', () => {
    for (const successes of [0, 20]) assert.equal(difficultyFault({ successes }), null);
    for (const successes of [-1, 21]) assert.equal(difficultyFault({ successes }), 'successes');
  });

  it('keeps a half-malformed difficulty whole, its well-typed keys untrimmed', () => {
    assert.deepEqual(normalizeDifficulty({ tierId: ' hard ', dc: 'x', junk: 1 }), {
      tierId: ' hard ',
      dc: 'x',
    });
  });
});
