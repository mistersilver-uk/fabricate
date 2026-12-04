/** `amountCodes`, the one amount-expression chain readiness runs (issue 3162). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeIterativeExpression } from '../src/systems/iterative/expression.js';
import { amountCodes } from '../src/systems/iterative/expressionReadiness.js';

const KNOWN = {
  libraryCounterIds: new Set(['heat']),
  recipeValueIds: new Set(['temper']),
  libraryStatusIds: new Set(['molten']),
};
const codesOf = (...amounts) =>
  amountCodes(
    amounts.map((amount) => analyzeIterativeExpression(amount, 'effect')),
    KNOWN
  );

describe('amountCodes', () => {
  it('raises nothing for amounts that read only what the library holds', () => {
    assert.deepEqual(codesOf('1d4 + @counter.heat + @recipe.temper + @status.molten'), []);
    assert.deepEqual(amountCodes([], KNOWN), []);
  });

  it('raises each code alone', () => {
    assert.deepEqual(codesOf('1 +'), ['iterativeInvalidExpression']);
    assert.deepEqual(codesOf('1d1x'), ['iterativeExplodeUnbounded']);
    assert.deepEqual(codesOf('@counter.ghost'), ['iterativeUnknownCounter']);
    assert.deepEqual(codesOf('@max.ghost'), ['iterativeUnknownCounter']);
    assert.deepEqual(codesOf('@recipe.ghost'), ['iterativeUnknownRecipeValue']);
    assert.deepEqual(codesOf('@status.ghost'), ['iterativeUnknownStatus']);
  });

  it('raises every code once, in order, across several analyses', () => {
    assert.deepEqual(codesOf('@status.ghost', '@recipe.ghost', '@counter.ghost +', '1d1x', '1 +'), [
      'iterativeInvalidExpression',
      'iterativeExplodeUnbounded',
      'iterativeUnknownCounter',
      'iterativeUnknownRecipeValue',
      'iterativeUnknownStatus',
    ]);
  });
});
