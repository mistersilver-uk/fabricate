/**
 * The grading facts a group roll is judged by, built from a real prepared check, agree with the
 * engine's own grading of that check on each side of the pass mark; and the preparation a group
 * roll is evaluated under fires no trigger and keeps the anchor its target is read against.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluatePreparedRunCheck } from '../../src/systems/checkRoll.js';
import {
  groupGradingFacts,
  groupRollPreparation,
} from '../../src/systems/groupCheck/groupRollFacts.js';
import { helperOutcome, helperPassMark } from '../../src/systems/groupCheck/openCheckRulesHelp.js';

import { ACTOR, TIERS, UNDER, preparedCount, preparedSum, replaced } from './groupRollFixtures.js';

const BANDS = Object.freeze([
  { id: 'low', name: 'Low', success: false, start: 1, end: 9 },
  { id: 'mid', name: 'Mid', success: true, start: 10, end: 15 },
  { id: 'high', name: 'High', success: true, start: 16, end: 20 },
]);

/** A second, harder successful tier, so the least demanding one must be chosen. */
function withSuperbTier(preparation) {
  const superb = { id: 'superb', name: 'Superb', success: true, breakTools: false, dc: 5 };
  preparation.decisionPolicy.relativeOutcomes = [superb, ...TIERS];
  return preparation;
}

function fixedBands(preparation) {
  Object.assign(preparation.decisionPolicy, {
    type: 'fixed',
    relativeOutcomes: [],
    fixedOutcomes: BANDS,
  });
  return preparation;
}

/** `preparation` graded by the engine with its roll replaced by `total`. */
function engineGrades(preparation, total) {
  const policy = { ...preparation.decisionPolicy, group: replaced({ total }) };
  return evaluatePreparedRunCheck({ ...preparation, decisionPolicy: policy }, ACTOR);
}

/** Each check, the pass mark its rule names, and the step from the mark to a failing total. */
const CHECKS = [
  ['over', () => preparedSum(), 14, -1],
  ['over, exceeding', () => preparedSum({ thresholdMode: 'exceed' }), 15, -1],
  ['under', () => preparedSum({ evaluation: UNDER }), 14, 1],
  ['count', () => preparedCount('simple'), 2, -1],
  ['relative routed over', () => withSuperbTier(preparedSum({ kind: 'routed' })), 14, -1],
  [
    'relative routed under',
    () => withSuperbTier(preparedSum({ kind: 'routed', evaluation: UNDER })),
    14,
    1,
  ],
  ['fixed routed', () => fixedBands(preparedSum({ kind: 'routed' })), 10, -1],
  ['routed count', () => withSuperbTier(preparedCount('routed')), 2, -1],
];

describe('the grading facts of a prepared check', () => {
  for (const [name, prepare, mark, toFail] of CHECKS) {
    it(`put the pass mark of ${name} where the engine grades it`, async () => {
      const preparation = prepare();
      const facts = groupGradingFacts(preparation);
      assert.equal(helperPassMark(facts), mark);
      for (const [total, passes] of [
        [mark, true],
        [mark + toFail, false],
      ]) {
        const graded = await engineGrades(preparation, total);
        assert.equal(graded.success, passes, `the engine grades ${total}`);
        assert.equal(helperOutcome(facts, { total }).passed, passes, `the helper at ${total}`);
      }
    });
  }

  it('pass every helper on a progressive check, as the engine does', async () => {
    const preparation = preparedSum({ kind: 'progressive' });
    const facts = groupGradingFacts(preparation);
    assert.equal(facts.family, 'progressive');
    for (const total of [1, 30]) {
      assert.equal((await engineGrades(preparation, total)).success, true);
      assert.equal(helperOutcome(facts, { total }).passed, true);
    }
  });

  it('read the starter anchor and the comparison the check was prepared with', () => {
    const facts = groupGradingFacts(preparedSum({ thresholdMode: 'exceed' }));
    assert.deepEqual(facts, {
      family: 'over',
      anchor: 14,
      passTarget: 14,
      band: null,
      exceed: true,
    });
  });
});

describe('the preparation a group roll is evaluated under', () => {
  const FAIL_ALWAYS = {
    id: 'fail',
    condition: { type: 'rollTotal', operator: '>=', value: 0 },
    outcome: 'failure',
  };

  it('fires none of the check’s triggers', async () => {
    const preparation = preparedSum({ triggers: [FAIL_ALWAYS] });
    assert.equal((await engineGrades(preparation, 20)).success, false, 'the trigger fires');
    const group = groupRollPreparation(preparation);
    assert.equal((await engineGrades(group, 20)).success, true);
  });

  it('reads a routed roll-under target as the anchor, not the tier it reached', async () => {
    const preparation = preparedSum({ kind: 'routed', evaluation: UNDER });
    const routed = await engineGrades(preparation, 16);
    assert.equal(routed.data.target, 19, 'the routed result names the tier it reached');
    const group = await engineGrades(groupRollPreparation(preparation), 16);
    assert.equal(group.data.target, 14);
  });

  it('keeps a progressive check progressive', () => {
    const preparation = preparedSum({ kind: 'progressive' });
    assert.equal(groupRollPreparation(preparation).slot, 'progressive');
  });
});
