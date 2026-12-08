/** A Starting Counter Rule's `floorAtZero`: kept only while set, and a patch's drop of it. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeStartRules } from '../src/systems/normalize/iterativeStartRules.js';
import {
  patchedStartRule,
  startRuleClause,
} from '../src/ui/svelte/apps/manager/component/startRuleEdits.js';

const rule = (extra = {}) => ({
  id: 'grip',
  counterId: 'integrity',
  op: 'add',
  amount: '@abilities.dex.mod',
  per: 'once',
  ...extra,
});
const text = (_key, fallback) => fallback;

describe('floorAtZero', () => {
  it('is kept when authored true and written nowhere else', () => {
    assert.equal(normalizeStartRules([rule({ floorAtZero: true })])[0].floorAtZero, true);
    for (const authored of [false, 'true', 1, null, undefined]) {
      const [kept] = normalizeStartRules([rule({ floorAtZero: authored })]);
      assert.equal('floorAtZero' in kept, false, String(authored));
    }
  });

  it('survives a rule kept as authored, which blocks', () => {
    const [kept] = normalizeStartRules([rule({ op: 'multiply', floorAtZero: true })]);
    assert.equal(kept.floorAtZero, true);
  });

  it('is dropped by a patch that unsets it', () => {
    const set = patchedStartRule([rule()], 'grip', { floorAtZero: true });
    assert.equal(set[0].floorAtZero, true);
    assert.equal('floorAtZero' in patchedStartRule(set, 'grip', { floorAtZero: false })[0], false);
  });

  it('reads in the summary clause only while set', () => {
    const counters = [{ id: 'integrity', label: 'Integrity' }];
    assert.equal(startRuleClause(rule(), counters, text), 'Integrity +@abilities.dex.mod');
    assert.equal(
      startRuleClause(rule({ floorAtZero: true }), counters, text),
      'Integrity +@abilities.dex.mod, floor at 0'
    );
    assert.equal(
      startRuleClause(rule({ op: 'subtract', floorAtZero: true }), counters, text),
      'Integrity −@abilities.dex.mod, ceiling at 0'
    );
  });
});
