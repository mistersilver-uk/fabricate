/**
 * The three-way compare every draft save goes through (#3847): the baseline the editor opened
 * with, the GM's draft and what is stored now.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { stagedChanges, WHOLE_VALUE, writesSomething } from '../src/utils/stagedChanges.js';

const BASE = Object.freeze({ rollFormula: '1d20', dc: 12, checkBreakage: { triggers: [] } });

test('an edited key is written over what is stored, and an unedited one takes the stored value', () => {
  const result = stagedChanges({
    baseline: BASE,
    draft: { ...BASE, checkBreakage: { triggers: [{ id: 'a' }] } },
    stored: { ...BASE, rollFormula: '', dc: 15 },
  });

  assert.deepEqual(result.merged, {
    rollFormula: '',
    dc: 15,
    checkBreakage: { triggers: [{ id: 'a' }] },
  });
  assert.deepEqual([result.changed, result.removed, result.conflicts], [['checkBreakage'], [], []]);
  assert.equal(writesSomething(result), true);
});

test('a key both sides moved to different values is a conflict, and keeps the stored value', () => {
  // Break: take the draft whenever the GM edited a key, and the other client's DC is lost.
  const result = stagedChanges({
    baseline: BASE,
    draft: { ...BASE, dc: 14, rollFormula: '2d10' },
    stored: { ...BASE, dc: 15 },
  });

  assert.equal(result.merged.dc, 15);
  assert.equal(result.merged.rollFormula, '2d10', 'the rest still saves');
  assert.deepEqual(result.conflicts, [{ key: 'dc', baseline: 12, draft: 14, stored: 15 }]);
  assert.deepEqual(result.changed, ['rollFormula']);
});

test('the same value on both sides is neither a change nor a conflict', () => {
  // Break: compare the draft with the baseline alone, and a GM's own save echoing back clashes.
  const result = stagedChanges({
    baseline: BASE,
    draft: { ...BASE, dc: 15 },
    stored: { ...BASE, dc: 15 },
  });

  assert.deepEqual([result.changed, result.conflicts], [[], []]);
  assert.equal(writesSomething(result), false);
  assert.deepEqual(result.merged, { ...BASE, dc: 15 });
});

test('a key the draft removed stays removed, and one added elsewhere is kept', () => {
  // Break: write only the keys the draft holds, and the removed list survives.
  const result = stagedChanges({
    baseline: { failureRule: 'none', checkBreakage: { triggers: [{ id: 'a' }] } },
    draft: { failureRule: 'none' },
    stored: { failureRule: 'none', checkBreakage: { triggers: [{ id: 'a' }] }, dcScope: 'task' },
  });

  assert.deepEqual(result.merged, { failureRule: 'none', dcScope: 'task' });
  assert.deepEqual(result.removed, ['checkBreakage']);
  assert.equal(writesSomething(result), true);
});

test('a list is one key, compared whole', () => {
  const result = stagedChanges({
    baseline: { tiers: [{ id: 't1' }] },
    draft: { tiers: [{ id: 't1' }, { id: 'mine' }] },
    stored: { tiers: [{ id: 't1' }, { id: 'theirs' }] },
  });

  assert.deepEqual(
    result.conflicts.map((entry) => entry.key),
    ['tiers']
  );
  assert.deepEqual(result.merged.tiers, [{ id: 't1' }, { id: 'theirs' }]);
});

test('a value that is not a plain object is compared as one key', () => {
  const mine = stagedChanges({ baseline: false, draft: true, stored: false });
  assert.deepEqual([mine.merged, mine.changed], [true, [WHOLE_VALUE]]);

  const clash = stagedChanges({ baseline: 'none', draft: 'simple', stored: 'tiered' });
  assert.equal(clash.merged, 'tiered');
  assert.deepEqual(clash.conflicts, [
    { key: WHOLE_VALUE, baseline: 'none', draft: 'simple', stored: 'tiered' },
  ]);

  const theirs = stagedChanges({ baseline: false, draft: false, stored: true });
  assert.deepEqual([theirs.merged, theirs.changed, theirs.conflicts], [true, [], []]);
});
