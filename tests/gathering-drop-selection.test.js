/**
 * Which of the rows or events that dropped each selection mode keeps. The rarest modes order hits
 * by effective chance, the final rate plus the floored roll modifier clamped to 0..100, and break a tie on
 * the lower rank.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { isRankedSelection, keepsEveryHit, selectDrops } from '../src/systems/gatheringRules.js';

const hit = (id, rank, finalDropRate, modifier = 0) => ({ id, rank, finalDropRate, modifier });
const ids = (drops) => drops.map((drop) => drop.id);

// Ranks 0..3 with chances 40, 10, 25, 10: the rarest are b and d, tied, then c. Frozen, so a
// selection that sorts its input in place throws in every test that reads it.
const HITS = Object.freeze(
  [hit('a', 0, 40), hit('b', 1, 10), hit('c', 2, 25), hit('d', 3, 10)].map(Object.freeze)
);

test('each mode keeps its own hits from one set of drops', () => {
  assert.deepEqual(ids(selectDrops(HITS, 'highestRankedDrop')), ['a']);
  assert.deepEqual(ids(selectDrops(HITS, 'allDrops')), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(selectDrops(HITS, 'limitedDrops', 2)), ['a', 'b']);
  assert.deepEqual(ids(selectDrops(HITS, 'rarestDrop')), ['b']);
  assert.deepEqual(ids(selectDrops(HITS, 'limitedRarestDrops', 3)), ['b', 'c', 'd']);
});

test('a tie goes to the lower rank, three ways and across the limit', () => {
  const tied = [hit('x', 2, 15), hit('y', 0, 15), hit('z', 1, 15)];
  assert.deepEqual(ids(selectDrops(tied, 'rarestDrop')), ['y']);
  assert.deepEqual(ids(selectDrops(tied, 'limitedRarestDrops', 2)), ['y', 'z']);
  const acrossLimit = [hit('first', 0, 15), hit('second', 1, 15), hit('common', 2, 90)];
  assert.deepEqual(ids(selectDrops(acrossLimit, 'limitedRarestDrops', 1)), ['first']);
});

test('a missing or non-numeric rank loses a tie and keeps input order among its kind', () => {
  const drops = [hit('none', undefined, 15), hit('text', 'x', 15), hit('ranked', 4, 15)];
  assert.deepEqual(ids(selectDrops(drops, 'rarestDrop')), ['ranked']);
  assert.deepEqual(ids(selectDrops(drops, 'limitedRarestDrops', 3)), ['ranked', 'none', 'text']);
  const stringRank = [hit('later', 1, 15), hit('earlier', '0', 15)];
  assert.deepEqual(ids(selectDrops(stringRank, 'rarestDrop')), ['earlier']);
});

test('a non-finite or non-numeric rate counts as the commonest', () => {
  for (const rate of [null, '', undefined, '15', NaN, Infinity, -Infinity]) {
    const drops = [hit('odd', 0, rate), hit('common', 1, 99)];
    assert.deepEqual(ids(selectDrops(drops, 'rarestDrop')), ['common'], String(rate));
  }
});

test('the roll modifier is part of the chance, and the clamp makes ties', () => {
  // An event's own modifier lifts a 10% event to 30%, so the 20% one is rarer.
  const events = [hit('lifted', 0, 10, 20), hit('plain', 1, 20)];
  assert.deepEqual(ids(selectDrops(events, 'rarestDrop')), ['plain']);
  // 95% and 99% both clamp to 100 under +10, so rank decides.
  const clamped = [hit('first', 0, 99, 10), hit('second', 1, 95, 10)];
  assert.deepEqual(ids(selectDrops(clamped, 'rarestDrop')), ['first']);
  // A 0% row that a +60 bonus made drop is the rarest: 60% against the other row's 100%.
  const bonus = [hit('common', 0, 50, 60), hit('never', 1, 0, 60)];
  assert.deepEqual(ids(selectDrops(bonus, 'rarestDrop')), ['never']);
});

test('a fractional modifier moves the chance by its floor, as the whole d100 face does', () => {
  // [rows, expected rarest]: each pair ties only under the floor, so the lower rank wins.
  const cases = [
    [[hit('half', 0, 30, 0.5), hit('whole', 1, 30)], 'half'],
    [[hit('minus', 0, 30, -0.5), hit('whole', 1, 29)], 'minus'],
    [[hit('plus', 0, 30, 1.75), hit('whole', 1, 31)], 'plus'],
    [[hit('minus', 0, 31, -1.25), hit('whole', 1, 29)], 'minus'],
  ];
  for (const [drops, expected] of cases) {
    assert.deepEqual(ids(selectDrops(drops, 'rarestDrop')), [expected], ids(drops).join(','));
  }
});

test('a limit at or above the hits keeps them all, and an invalid limit keeps one', () => {
  assert.deepEqual(ids(selectDrops(HITS, 'limitedRarestDrops', 4)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(selectDrops(HITS, 'limitedRarestDrops', 9)), ['a', 'b', 'c', 'd']);
  for (const limit of [0, -1, NaN, null, 'x']) {
    assert.deepEqual(ids(selectDrops(HITS, 'limitedRarestDrops', limit)), ['b'], String(limit));
    assert.deepEqual(ids(selectDrops(HITS, 'limitedDrops', limit)), ['a'], String(limit));
  }
  assert.deepEqual(selectDrops([], 'rarestDrop'), []);
  assert.deepEqual(selectDrops([], 'limitedRarestDrops', 3), []);
});

test('selection returns clones and never reorders its input', () => {
  // Neither rank nor chance order, so any in-place sort shows.
  const input = [hit('c', 2, 25), hit('a', 0, 40), hit('d', 3, 10), hit('b', 1, 10)];
  const before = structuredClone(input);
  for (const mode of ['rarestDrop', 'limitedRarestDrops', 'highestRankedDrop', 'allDrops']) {
    const kept = selectDrops(input, mode, 2);
    kept[0].id = 'changed';
    assert.deepEqual(input, before, mode);
  }
});

test('only the two authored-order modes are ranked, and only allDrops keeps every hit', () => {
  const ranked = ['highestRankedDrop', 'limitedDrops'];
  for (const mode of [...ranked, 'allDrops', 'rarestDrop', 'limitedRarestDrops', 'junk']) {
    assert.equal(isRankedSelection(mode), ranked.includes(mode), mode);
    assert.equal(keepsEveryHit(mode), mode === 'allDrops', mode);
  }
});
