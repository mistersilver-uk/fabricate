/**
 * A d100 task's Failure set, which a failed attempt awards, is checked at the start gate and at
 * Save as Simple's is: at most one set, and each result with an amount the award can make.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateTaskConfiguration } from '../src/systems/gatheringTaskValidation.js';
import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

/** A dice engine that cannot roll `bad` and rolls every other formula to 4. */
class FixtureRoll {
  formula = '';
  total = null;

  constructor(formula) {
    if (formula === 'bad') throw new Error('unrollable');
    this.formula = formula;
  }

  evaluateSync() {
    this.total = 4;
    return this;
  }
}

const ROW = { id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 50, enabled: true };
const set = (id, results) => ({ id, name: id, role: 'failure', results });
const scrap = (fields = {}) => ({ id: 'r-scrap', componentId: 'scrap', quantity: 1, ...fields });
const d100Task = (resultGroups) => ({
  id: 'task',
  name: 'Forage',
  resolutionMode: 'd100',
  dropRows: [ROW],
  resultGroups,
});
const startErrors = (groups) => validateTaskConfiguration(d100Task(groups), null, FixtureRoll);
const saveErrors = (groups) => taskResultSetErrors('d100', groups, null, 'Task');

describe('the start gate', () => {
  it('passes a d100 task with no Failure set or one well-formed set', () => {
    assert.deepEqual(startErrors([]), []);
    assert.deepEqual(
      startErrors([set('fail', [scrap(), scrap({ id: 'r-2', quantityFormula: '1d4' })])]),
      []
    );
  });

  it('refuses two Failure sets, a fixed amount below one and an amount it cannot roll', () => {
    const cases = [
      [[set('a', [scrap()]), set('b', [scrap()])], 'at most one Failure set'],
      [[set('fail', [scrap({ quantity: 0 })])], 'finite positive numeric quantities'],
      [[set('fail', [scrap({ quantityFormula: 'bad' })])], 'cannot be rolled'],
    ];
    for (const [groups, fragment] of cases) {
      const errors = startErrors(groups);
      assert.ok(
        errors.some((error) => error.includes(fragment)),
        `${fragment}: ${JSON.stringify(errors)}`
      );
    }
  });

  it('reads no success set of a d100 task', () => {
    const success = { id: 'kept', name: 'Kept', results: [scrap({ quantity: 0 })] };
    assert.deepEqual(startErrors([success]), []);
  });
});

describe('Save', () => {
  it('blocks two Failure sets and a result whose quantity is not positive', () => {
    assert.deepEqual(saveErrors([]), []);
    assert.deepEqual(saveErrors([set('fail', [scrap()])]), []);
    const two = saveErrors([set('a', [scrap()]), set('b', [scrap()])]);
    assert.ok(
      two.some((error) => error.includes('at most one Failure set')),
      JSON.stringify(two)
    );
    const zero = saveErrors([set('fail', [scrap({ quantity: 0 })])]);
    assert.ok(
      zero.some((error) => error.includes('quantity must be a positive finite number')),
      JSON.stringify(zero)
    );
  });
});
