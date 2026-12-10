/** The Starting counters card's library write: replace, drop when empty, and refuse. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { withComponentRules } from '../../src/ui/svelte/stores/adminComponentRulesSection.js';

const rule = (extra = {}) => ({
  id: 'r1',
  counterId: 'heat',
  op: 'add',
  amount: '2',
  per: 'unit',
  ...extra,
});
const library = (componentRules) => ({ counters: [{ id: 'heat' }], componentRules });

describe('withComponentRules', () => {
  it('replaces a component’s entry in place and appends a new one', () => {
    const held = library([
      { componentId: 'ore', rules: [rule()] },
      { componentId: 'coal', rules: [rule()] },
    ]);
    const next = withComponentRules(held, 'ore', [rule({ amount: '3' })]).library.componentRules;
    assert.deepEqual(
      next.map((entry) => entry.componentId),
      ['ore', 'coal']
    );
    assert.equal(next[0].rules[0].amount, '3');
    const added = withComponentRules(held, 'hemp', [rule()]).library.componentRules;
    assert.deepEqual(
      added.map((entry) => entry.componentId),
      ['ore', 'coal', 'hemp']
    );
  });

  it('writes a floored rule', () => {
    const next = withComponentRules(library([]), 'ore', [rule({ floorAtZero: true })]);
    assert.equal(next.library.componentRules[0].rules[0].floorAtZero, true);
  });

  it('drops the entry when the list empties', () => {
    const next = withComponentRules(library([{ componentId: 'ore', rules: [rule()] }]), 'ore', []);
    assert.deepEqual(next.library.componentRules, []);
  });

  it('refuses a cap off per unit, a value outside an enum, and a list held as authored', () => {
    assert.equal(withComponentRules(library([]), 'ore', [rule({ per: 'once', cap: 4 })]), null);
    assert.equal(withComponentRules(library([]), 'ore', [rule({ op: 'multiply' })]), null);
    assert.equal(withComponentRules(library([]), 'ore', [rule({ cap: 0 })]), null);
    assert.equal(withComponentRules(library([]), 'ore', [rule({ floorAtZero: 'yes' })]), null);
    assert.equal(withComponentRules(library('kept'), 'ore', [rule()]), null);
    assert.equal(withComponentRules(library([]), '', [rule()]), null);
  });
});
