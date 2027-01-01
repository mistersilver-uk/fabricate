import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isNewlyLearned,
  learnedEntry,
  learnedWorldTimeField,
} from '../src/systems/learnedWorldTime.js';
import { LEARNED_RECIPE_ENTRY_FIELDS } from '../src/systems/recipeKeyedFlagEntries.js';
import { learnedWorldOf } from '../src/ui/presenters/recipeLearnedWorld.js';

const DAY = 86_400;
const FORTNIGHT = 14 * DAY;

test('a recipe learned exactly 14 days ago is new and one second later is not', () => {
  assert.equal(isNewlyLearned({ learnedAtWorld: 1000, now: 1000 + FORTNIGHT }), true);
  assert.equal(isNewlyLearned({ learnedAtWorld: 1000, now: 1000 + FORTNIGHT + 1 }), false);
});

test('the 14 days follow the world day length', () => {
  const secondsPerDay = 3600 * 10;
  const window = 14 * secondsPerDay;
  assert.equal(isNewlyLearned({ learnedAtWorld: 0, now: window, secondsPerDay }), true);
  assert.equal(isNewlyLearned({ learnedAtWorld: 0, now: window + 1, secondsPerDay }), false);
});

test('a negative age is new, and world time zero is a valid learn time', () => {
  assert.equal(isNewlyLearned({ learnedAtWorld: 5000, now: 10 }), true);
  assert.equal(isNewlyLearned({ learnedAtWorld: 0, now: 0 }), true);
});

test('an entry with no usable learn time is never new', () => {
  for (const learnedAtWorld of [undefined, null, NaN, '100', Infinity]) {
    assert.equal(isNewlyLearned({ learnedAtWorld, now: 100 }), false);
  }
  assert.equal(isNewlyLearned({ learnedAtWorld: 1, now: NaN }), false);
});

test('an unusable day length falls back to the Earth day', () => {
  for (const secondsPerDay of [0, -5, NaN, undefined]) {
    assert.equal(isNewlyLearned({ learnedAtWorld: 0, now: FORTNIGHT, secondsPerDay }), true);
    assert.equal(isNewlyLearned({ learnedAtWorld: 0, now: FORTNIGHT + 1, secondsPerDay }), false);
  }
});

test('the world-time field is a finite number or absent', () => {
  assert.deepEqual(learnedWorldTimeField(0), { learnedAtWorld: 0 });
  assert.deepEqual(learnedWorldTimeField(NaN), {});
  assert.deepEqual(learnedWorldTimeField('7'), {});
  assert.deepEqual(Object.keys(learnedEntry('uuid', 5)), ['learnedAt', 'sourceItemUuid']);
});

test('world time is not an entry marker', () => {
  assert.ok(!LEARNED_RECIPE_ENTRY_FIELDS.includes('learnedAtWorld'));
});

const flagActor = (entries) => ({
  getFlag: (scope, key) => (key === 'fabricate.learnedRecipes' ? entries : undefined),
});

test('only a recipe visible because it was learned reports its learn time', () => {
  const actor = flagActor({ 'r-a': { learnedAt: 1, learnedAtWorld: 99 }, 'r-b': { learnedAt: 1 } });
  const learned = { hasLearned: true, hasMatchedItem: false };
  assert.equal(learnedWorldOf(actor, 'r-a', false, learned), 99);
  assert.equal(learnedWorldOf(actor, 'r-b', false, learned), null);
  assert.equal(learnedWorldOf(actor, 'r-a', true, learned), null);
  assert.equal(learnedWorldOf(actor, 'r-a', false, { ...learned, hasMatchedItem: true }), null);
  assert.equal(learnedWorldOf(actor, 'r-a', false, null), null);
});
