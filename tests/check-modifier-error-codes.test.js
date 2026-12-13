import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CHECK_MODIFIER_ERROR_CODES as CODES,
  planModifierPlacement,
  settlePlacement,
} from '../src/systems/checkModifierRouter.js';

const sum = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
const count = { product: 'count', direction: 'over', pool: { modifierDestination: 'pool' } };
const scalar = (extra = {}) => ({ source: 'tool', label: 'T', form: 'scalar', value: 1, ...extra });
const expression = (extra = {}) => ({
  source: 'library',
  label: 'L',
  form: 'expression',
  expression: '1d4',
  ...extra,
});

const planCases = [
  [CODES.EVALUATION_PRODUCT_REQUIRED, { evaluation: { direction: 'over' } }],
  [CODES.EVALUATION_DIRECTION_REQUIRED, { evaluation: { product: 'sum' } }],
  [CODES.COUNT_DESTINATION_REQUIRED, { evaluation: { product: 'count', direction: 'over' } }],
  [CODES.CONTRIBUTIONS_NOT_ARRAY, { evaluation: sum, contributions: 'tool' }],
  [CODES.UNKNOWN_SOURCE, { evaluation: sum, contributions: [scalar({ source: 'mystery' })] }],
  [
    CODES.BOUGHT_DICE_OUTSIDE_COUNT_POOL,
    { evaluation: sum, contributions: [scalar({ source: 'additionalDice' })] },
  ],
  [CODES.SCALAR_NOT_FINITE, { evaluation: sum, contributions: [scalar({ value: NaN })] }],
  [CODES.CONTRIBUTION_FORM_REQUIRED, { evaluation: sum, contributions: [scalar({ form: 'x' })] }],
  [CODES.NEGATE_NOT_BOOLEAN, { evaluation: sum, contributions: [scalar({ negate: 'yes' })] }],
  [
    CODES.PRE_ROLL_EVIDENCE_NOT_SCALAR,
    { evaluation: sum, contributions: [expression({ preRoll: { expression: '1d4', total: 1 } })] },
  ],
  [
    CODES.PRE_ROLL_EVIDENCE_MISMATCH,
    { evaluation: sum, contributions: [scalar({ preRoll: { expression: '1d4', total: 2 } })] },
  ],
  [
    CODES.PRE_ROLL_EVIDENCE_MISMATCH,
    { evaluation: sum, contributions: [scalar({ preRoll: { expression: 4, total: 1 } })] },
  ],
  [
    CODES.PRE_ROLL_EVIDENCE_MISMATCH,
    { evaluation: sum, contributions: [scalar({ preRoll: { expression: '  ', total: 1 } })] },
  ],
  [
    CODES.PRE_ROLL_EVIDENCE_MISMATCH,
    {
      evaluation: sum,
      contributions: [scalar({ preRoll: { expression: '1d4', total: NaN } })],
    },
  ],
  [
    CODES.SCALAR_ADVANTAGE_OUTSIDE_COUNT_POOL,
    { evaluation: sum, contributions: [scalar({ source: 'advantage' })] },
  ],
];

for (const [code, input] of planCases) {
  test(`planModifierPlacement refuses with ${code}`, () => {
    assert.throws(
      () => planModifierPlacement(input),
      (error) => error instanceof TypeError && error.code === code
    );
  });
}

const pendingPlan = () =>
  planModifierPlacement({ evaluation: count, contributions: [expression()] });
const settleCases = [
  [CODES.PRE_ROLL_RESULTS_NOT_ARRAY, {}],
  [
    CODES.DUPLICATE_PRE_ROLL_RESULT,
    [
      { index: 0, total: 1 },
      { index: 0, total: 1 },
    ],
  ],
  [CODES.UNKNOWN_PRE_ROLL_RESULT, [{ index: 9, total: 1 }]],
  [CODES.PRE_ROLL_TOTAL_NOT_FINITE, [{ index: 0, total: NaN }]],
  [CODES.MISSING_PRE_ROLL_RESULT, []],
];

for (const [code, results] of settleCases) {
  test(`settlePlacement refuses with ${code}`, () => {
    assert.throws(
      () => settlePlacement(pendingPlan(), results),
      (error) => error instanceof TypeError && error.code === code
    );
  });
}

test('a valid placement settles without a code', () => {
  const settled = settlePlacement(pendingPlan(), [{ index: 0, total: 3 }]);
  assert.equal(settled.poolDelta, 3);
});

test('every code has a case and the table is frozen', () => {
  assert.ok(Object.isFrozen(CODES));
  const covered = new Set([...planCases, ...settleCases].map(([code]) => code));
  assert.deepEqual(
    [...covered].sort((a, b) => a.localeCompare(b)),
    Object.values(CODES).sort((a, b) => a.localeCompare(b))
  );
});
