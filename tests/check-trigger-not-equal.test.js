/**
 * "is not" (`!=`) is the negation of "is exactly" on every numeric condition the one shared
 * evaluator reads, so it means the same in crafting, salvage and gathering: in tool breakage, in
 * a forced outcome and in a tier step.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyCheckTotal, resolveForcedOutcome } from '../src/systems/checkRouting.js';
import { countTriggerRescues, poolCanFire } from '../src/systems/countTriggerReach.js';
import {
  evaluateCheckBreakage,
  evaluateCheckBreakageCondition,
} from '../src/toolBreakageRuntime.js';

/** An engine-evaluated result: `data`, and a `value` only when `valued` gives one. */
const result = (data, valued = {}) => ({ engineEvaluated: true, data, ...valued });
const DICE = [{ groupId: 0, sum: 7, results: [3, 4] }];

/** Each numeric kind, the checked result it reads 7 off, and that result reading 8 instead. */
const KINDS = [
  ['rollTotal', {}, result({ total: 7 }), result({ total: 8 })],
  ['progressiveValue', {}, result({}, { value: 7 }), result({}, { value: 8 })],
  ['margin', {}, result({ dcMargin: 7 }), result({ dcMargin: 8 })],
  ['appliedModifier', {}, result({ appliedModifier: 7 }), result({ appliedModifier: 8 })],
  [
    'diceGroup',
    { groupId: 0, aggregate: 'total' },
    result({ diceGroups: DICE }),
    result({ diceGroups: [{ ...DICE[0], sum: 8 }] }),
  ],
];

describe('the "is not" operator', () => {
  for (const [type, extra, seven, eight] of KINDS) {
    it(`negates "is exactly" on ${type}`, () => {
      const condition = (operator) => ({ type, ...extra, operator, value: 7 });
      assert.equal(evaluateCheckBreakageCondition(condition('!='), seven), false);
      assert.equal(evaluateCheckBreakageCondition(condition('!='), eight), true);
      assert.equal(evaluateCheckBreakageCondition(condition('=='), seven), true);
    });
  }

  it('reads per die on any and all dice', () => {
    const condition = (aggregate) => ({
      type: 'diceGroup',
      groupId: 0,
      aggregate,
      operator: '!=',
      value: 3,
    });
    const checked = result({ diceGroups: DICE });
    assert.equal(evaluateCheckBreakageCondition(condition('anyDie'), checked), true, 'the 4');
    assert.equal(evaluateCheckBreakageCondition(condition('allDice'), checked), false, 'the 3');
  });

  it('can fire on a counting pool, unless the die shows only that face', () => {
    const condition = { type: 'diceGroup', groupId: 0, aggregate: 'anyDie', operator: '!=' };
    assert.equal(poolCanFire({ ...condition, value: 1 }, { groupId: 0, sides: 6 }), true);
    assert.equal(poolCanFire({ ...condition, value: 1 }, { groupId: 0, sides: 1 }), false);
    const triggers = [{ id: 'ne', outcome: 'success', condition: { ...condition, value: 1 } }];
    const evaluation = { product: 'count', pool: { die: 6 } };
    assert.equal(countTriggerRescues({ triggers, evaluation }), true);
  });

  it('never matches an absent fact, whatever the operator', () => {
    for (const type of ['margin', 'appliedModifier']) {
      for (const absent of [undefined, null, '3', NaN]) {
        const checked = result({ dcMargin: absent, appliedModifier: absent });
        assert.equal(
          evaluateCheckBreakageCondition({ type, operator: '!=', value: 7 }, checked),
          false
        );
      }
    }
  });

  it('breaks tools, forces an outcome and steps a tier', () => {
    const trigger = { id: 'ne', condition: { type: 'rollTotal', operator: '!=', value: 20 } };
    const breakage = { triggers: [{ ...trigger, breakTools: true }] };
    assert.equal(
      evaluateCheckBreakage({ checkBreakage: breakage, checkResult: result({ total: 5 }) })
        .forceBreak,
      true
    );
    assert.equal(
      evaluateCheckBreakage({ checkBreakage: breakage, checkResult: result({ total: 20 }) })
        .forceBreak,
      false
    );

    const forcing = [{ ...trigger, outcome: 'failure' }];
    assert.deepEqual(resolveForcedOutcome(forcing, { total: 5 }), { disposition: 'failure' });
    assert.equal(resolveForcedOutcome(forcing, { total: 20 }), null);

    const tiers = [
      { id: 'high', name: 'High', success: true, dc: 5 },
      { id: 'mid', name: 'Mid', success: true, dc: 0 },
      { id: 'low', name: 'Low', success: false, dc: -100 },
    ];
    const step = [{ ...trigger, tierStep: { mode: 'up', steps: 1, tierId: null } }];
    const classify = (total) =>
      classifyCheckTotal({
        type: 'relative',
        total,
        dc: 10,
        relativeOutcomes: tiers,
        triggers: step,
      });
    assert.equal(classify(12).matched?.id, 'high', 'a 12 is not 20, so Mid steps up');
    assert.equal(classify(20).matched?.id, 'high', 'a 20 reaches High itself');
    assert.equal(classify(12).tierStepApplied?.fromOutcomeId, 'mid');
  });
});
