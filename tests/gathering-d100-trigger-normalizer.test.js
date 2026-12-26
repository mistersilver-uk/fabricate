/**
 * d100's trigger list as the gathering check normalizer stores it: a `d100Face` condition on a
 * whole face from 1 to 100, `outcome` `none` or `failure`, and a whole `dropChanceShift` from
 * -100 to 100 other than 0, kept only beside `none`. A d100 rule with no trigger stores as before.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { normalizeGatheringCraftingCheck } from '../src/systems/normalize/craftingCheck.js';

let saved;
beforeEach(() => {
  saved = { foundry: globalThis.foundry };
  Object.assign(globalThis, { foundry: { utils: { randomID: () => 'generated' } } });
});
afterEach(() => {
  Object.assign(globalThis, saved);
});

const face = (value, operator = '==') => ({ type: 'd100Face', operator, value });
const stored = (triggers) =>
  normalizeGatheringCraftingCheck({ d100: { checkBreakage: { triggers } } }).d100.checkBreakage
    ?.triggers ?? [];
const one = (fields) => stored([{ id: 't', condition: face(50), outcome: 'none', ...fields }]);

test('keeps a whole face from 1 to 100 and drops any other face', () => {
  for (const value of [1, 100])
    assert.equal(one({ condition: face(value) }).length, 1, String(value));
  for (const value of [0, 101, 40.5, '0']) {
    assert.deepEqual(one({ condition: face(value) }), [], String(value));
  }
  // A numeric string reads as its number, as on every numeric trigger condition.
  assert.equal(one({ condition: face('40') })[0].condition.value, 40);
});

test('keeps a whole shift from -100 to 100 other than 0, and drops it from the entry otherwise', () => {
  for (const shift of [100, -100, 7])
    assert.equal(one({ dropChanceShift: shift })[0].dropChanceShift, shift);
  for (const shift of [0, 101, -101, 5.5, '5']) {
    const [kept] = one({ dropChanceShift: shift });
    assert.equal(kept.dropChanceShift, undefined, String(shift));
  }
});

test('reads success as none, and drops a shift beside a forced failure', () => {
  assert.equal(one({ outcome: 'success' })[0].outcome, 'none');
  const [failing] = one({ outcome: 'failure', dropChanceShift: 20 });
  assert.deepEqual([failing.outcome, failing.dropChanceShift], ['failure', undefined]);
});

test('an old break-only entry keeps breaking; a shift-only entry breaks no tool', () => {
  const [legacy] = stored([{ id: 'old', condition: face(1) }]);
  assert.equal(legacy.breakTools, true);
  const [shiftOnly] = stored([{ id: 'new', condition: face(100), dropChanceShift: 20 }]);
  assert.deepEqual([shiftOnly.breakTools, shiftOnly.dropChanceShift], [false, 20]);
  const [breaks] = one({ breakTools: true, dropChanceShift: 20 });
  assert.deepEqual([breaks.breakTools, breaks.dropChanceShift], [true, 20], 'as it says');
});

test('drops every condition but d100Face', () => {
  for (const type of ['rollTotal', 'margin', 'appliedModifier', 'progressiveValue']) {
    assert.deepEqual(one({ condition: { type, operator: '>=', value: 1 } }), [], type);
  }
});

test('writes no trigger block when none is kept, so an older d100 rule stores as it did', () => {
  const before = { failureRule: 'threshold', failureBelow: 12 };
  const read = (d100) => normalizeGatheringCraftingCheck({ d100 }).d100;
  assert.deepEqual(read(before), before);
  assert.deepEqual(read({ ...before, checkBreakage: { triggers: [] } }), before);
  const dropped = { id: 'x', condition: face(0), outcome: 'none' };
  assert.deepEqual(read({ ...before, checkBreakage: { triggers: [dropped] } }), before);
});
