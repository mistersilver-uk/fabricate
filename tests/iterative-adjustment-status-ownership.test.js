/**
 * Which Status owns an Action Adjustment: the Statuses card draws each under its first owner, the
 * Sessions rail counts only owned ones, and readiness judges only owned ones, since an adjustment
 * no Status owns applies to nothing. The step terms carry the library's adjustments to the attempt.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { adjustmentLibraryRows } from '../src/systems/iterative/adjustmentReadiness.js';
import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import {
  adjustmentStatusOwned,
  ownedActionAdjustments,
} from '../src/systems/normalize/iterativeAdjustments.js';
import { sessionsCount } from '../src/ui/svelte/apps/manager/iterative/sessionsRailCount.js';
import { adjustmentsByStatus } from '../src/ui/svelte/apps/manager/iterative/workpieceStatusModel.js';

const statusRule = (op, ...statusIds) => ({ source: 'status', op, statusIds });
const adjustment = (id, rules = []) => ({
  id,
  name: id,
  op: 'add',
  target: 'cost',
  counterId: null,
  from: { kind: 'all' },
  amount: '1',
  when: { combine: 'all', rules },
});
const ROARING = { id: 'roaring', label: 'Roaring', maxStacks: 1 };
const SEALED = { id: 'sealed', label: 'Sealed', maxStacks: 1 };
const idsOf = (list) => list.map((entry) => entry.id);

describe('adjustmentsByStatus', () => {
  it('draws an adjustment under the first status, in the Statuses’ order, that owns it', () => {
    const both = adjustment('both', [statusRule('in', 'sealed'), statusRule('in', 'roaring')]);
    const map = adjustmentsByStatus([ROARING, SEALED], [both]);
    assert.deepEqual(idsOf(map.get('roaring')), ['both']);
    assert.deepEqual(idsOf(map.get('sealed')), [], 'never twice');
  });

  it('draws nowhere an adjustment a notIn rule names, or one naming no status', () => {
    const map = adjustmentsByStatus(
      [ROARING],
      [adjustment('away', [statusRule('notIn', 'roaring')]), adjustment('orphan')]
    );
    assert.deepEqual(idsOf(map.get('roaring')), []);
  });
});

describe('ownership', () => {
  it('is a status rule saying one is active, one the library holds when given its ids', () => {
    assert.equal(adjustmentStatusOwned(adjustment('a', [statusRule('in', 'roaring')])), true);
    assert.equal(adjustmentStatusOwned(adjustment('a', [statusRule('notIn', 'roaring')])), false);
    assert.equal(adjustmentStatusOwned(adjustment('a')), false);
    assert.equal(adjustmentStatusOwned({ id: 'junk' }), false);
    const known = new Set(['sealed']);
    assert.equal(
      adjustmentStatusOwned(adjustment('a', [statusRule('in', 'roaring')]), known),
      false
    );
  });

  it('keeps the library’s owned adjustments in library order', () => {
    const library = {
      statuses: [ROARING],
      actionAdjustments: [
        adjustment('orphan'),
        adjustment('warm', [statusRule('in', 'roaring')]),
        adjustment('ghost', [statusRule('in', 'missing')]),
      ],
    };
    assert.deepEqual(idsOf(ownedActionAdjustments(library)), ['warm']);
  });
});

describe('the Sessions rail count', () => {
  it('counts the adjustments a status owns and no orphan', () => {
    const library = {
      statuses: [ROARING],
      actionAdjustments: [adjustment('orphan'), adjustment('warm', [statusRule('in', 'roaring')])],
    };
    assert.equal(sessionsCount(library), 2, 'the status and the one it owns');
  });
});

describe('readiness', () => {
  it('raises nothing for an unreadable adjustment no status owns, and blocks an owned one', () => {
    const context = (entry) => ({
      library: { statuses: [ROARING], counters: [], actions: [], actionAdjustments: [entry] },
      recipes: [],
    });
    assert.deepEqual(adjustmentLibraryRows(context({ id: 'junk', op: 'halve' })), []);
    const owned = {
      id: 'junk',
      op: 'halve',
      when: { combine: 'all', rules: [statusRule('in', 'roaring')] },
    };
    assert.deepEqual(
      adjustmentLibraryRows(context(owned)).map((row) => row.code),
      ['iterativeInvalidAdjustment']
    );
  });
});

describe('buildStepTerms', () => {
  const RECIPE = Object.freeze({
    iterative: { counters: [{ counterId: 'heat', start: 0 }] },
    steps: [{ name: 'Rough', iterative: {} }],
  });
  const LIBRARY = Object.freeze({
    counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
    actions: [],
  });

  it('copies the Action Adjustments and prerequisite definitions it is given', () => {
    const terms = {
      ...LIBRARY,
      actionAdjustments: [{ id: 'thrift' }],
      prerequisites: [{ id: 'strong', name: 'Strong' }],
    };
    const stepTerms = buildStepTerms(terms, RECIPE, 0);
    assert.deepEqual(stepTerms.actionAdjustments, [{ id: 'thrift' }]);
    assert.deepEqual(stepTerms.prerequisites, [{ id: 'strong', name: 'Strong' }]);
  });

  it('gives empty lists for a library without them', () => {
    const stepTerms = buildStepTerms(LIBRARY, RECIPE, 0);
    assert.deepEqual([stepTerms.actionAdjustments, stepTerms.prerequisites], [[], []]);
  });
});
