/**
 * The step outcome rules and Produced when lines a step may hold: only counters decide a step's
 * end and which result set it produces, so a rule reading anything else is a malformed entry.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { producedWhenLineFault, stepConfigFault } from '../src/models/iterativeStepConfig.js';

const heat = { source: 'counter', counterId: 'heat', op: '>=', value: 3 };
const temper = { source: 'counter', counterId: 'temper', op: '>=', value: 1 };
const sessionCount = { source: 'sessionCount', op: '>=', value: 2 };
const previousAction = { source: 'previousAction', op: 'in', actionIds: ['stoke'] };
const status = { source: 'status', op: 'in', statusIds: ['molten'] };
const circumstance = { source: 'circumstance', op: 'in', circumstanceIds: ['storm'] };
const ALL_ACTIONS = Object.freeze({ mode: 'all', actionIds: [] });

describe('stepConfigFault', () => {
  it('accepts counter rules on either end', () => {
    assert.equal(
      stepConfigFault({ actions: ALL_ACTIONS, success: [heat], failure: [temper] }),
      null
    );
  });

  for (const end of ['success', 'failure']) {
    for (const [name, rule] of [
      ['the session count', sessionCount],
      ['the previous action', previousAction],
    ]) {
      it(`names ${end} for a rule there reading ${name}`, () => {
        assert.equal(stepConfigFault({ actions: ALL_ACTIONS, [end]: [heat, rule] }), end);
      });
    }
  }
});

describe('producedWhenLineFault', () => {
  it('accepts an end alone, or an end and one counter comparison', () => {
    assert.equal(producedWhenLineFault({ end: 'success' }), null);
    assert.equal(producedWhenLineFault({ end: 'failure', rules: [] }), null);
    assert.equal(producedWhenLineFault({ end: 'success', rules: [heat] }), null);
  });

  it('refuses a second rule, even two counter comparisons', () => {
    assert.equal(producedWhenLineFault({ end: 'success', rules: [heat, temper] }), 'rules');
  });

  for (const [name, rule] of [
    ['a status', status],
    ['a circumstance', circumstance],
    ['the session count', sessionCount],
    ['the previous action', previousAction],
  ]) {
    it(`refuses a rule reading ${name}`, () => {
      assert.equal(producedWhenLineFault({ end: 'success', rules: [rule] }), 'rules');
    });
  }
});
