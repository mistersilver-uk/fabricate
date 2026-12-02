/**
 * Recipe Values at attempt time (E6 D-4, #3018): `@recipe.<id>` reads the step's own value, else
 * the value's default, through the roots one attempt builds, in every field profile.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAttemptLibrary, expressionRoots } from '../src/systems/iterative/attemptLibrary.js';
import {
  evaluateIterativeExpression,
  ITERATIVE_EXPRESSION_PROFILES,
} from '../src/systems/iterative/expression.js';

const SYSTEM = Object.freeze({
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [],
  recipeValues: [
    { id: 'temper', label: 'Temper', defaultValue: 2 },
    { id: 'edge', label: 'Edge', defaultValue: 5 },
  ],
});

const RECIPE = Object.freeze({
  iterative: { counters: [{ counterId: 'heat', start: 0 }] },
  steps: [
    {
      name: 'Rough',
      iterative: {
        values: [
          { recipeValueId: 'temper', value: 7 },
          { recipeValueId: 'ghost', value: 9 },
        ],
      },
    },
    { name: 'Finish', iterative: {} },
  ],
});

const rootsAt = (stepIndex, system = SYSTEM) =>
  expressionRoots(buildAttemptLibrary(system, RECIPE, stepIndex), {
    counters: new Map([['heat', 0]]),
    sessionCount: 1,
    checkValue: null,
  });

const read = (text, roots, profile = 'effect') =>
  evaluateIterativeExpression(text, { profile, roots, rollData: {}, rollDie: () => 1 });

describe('Recipe Values in the expression roots', () => {
  it('read the step value over the default, and the default where the step sets none', () => {
    assert.deepEqual(
      [...rootsAt(0).recipe],
      [
        ['temper', 7],
        ['edge', 5],
      ]
    );
    assert.deepEqual(
      [...rootsAt(1).recipe],
      [
        ['temper', 2],
        ['edge', 5],
      ]
    );
  });

  it('ignore a step value naming no Recipe Value, so its read stays unresolved', () => {
    assert.equal(rootsAt(0).recipe.has('ghost'), false);
    assert.deepEqual(read('@recipe.ghost', rootsAt(0)), { ok: false, reason: 'unresolved-path' });
  });

  it('evaluate @recipe.<id> in every field profile at the step it starts', () => {
    for (const profile of Object.keys(ITERATIVE_EXPRESSION_PROFILES)) {
      assert.equal(read('@recipe.temper * 2', rootsAt(0), profile).value, 14, profile);
      assert.equal(read('@recipe.temper * 2', rootsAt(1), profile).value, 4, profile);
    }
  });

  it('read an unreadable default as unresolved rather than as zero', () => {
    const system = { ...SYSTEM, recipeValues: [{ id: 'temper', label: 'T', defaultValue: null }] };
    assert.deepEqual(read('@recipe.temper', rootsAt(1, system)), {
      ok: false,
      reason: 'unresolved-path',
    });
  });

  it('are empty for a library with no Recipe Values', () => {
    assert.equal(rootsAt(0, { counters: SYSTEM.counters, actions: [] }).recipe.size, 0);
  });
});

describe('buildAttemptLibrary', () => {
  it('copies the Action Adjustments, Recipe Values and prerequisite definitions it is given', () => {
    const terms = {
      ...SYSTEM,
      actionAdjustments: [{ id: 'thrift' }],
      prerequisites: [{ id: 'strong', name: 'Strong' }],
    };
    const library = buildAttemptLibrary(terms, RECIPE, 0);
    assert.deepEqual(library.actionAdjustments, [{ id: 'thrift' }]);
    assert.deepEqual(library.recipeValues, SYSTEM.recipeValues);
    assert.deepEqual(library.prerequisites, [{ id: 'strong', name: 'Strong' }]);
  });

  it('gives empty lists for a library without them', () => {
    const library = buildAttemptLibrary({ counters: [], actions: [] }, RECIPE, 0);
    assert.deepEqual(
      [library.actionAdjustments, library.recipeValues, library.prerequisites],
      [[], [], []]
    );
  });
});
