/**
 * Checks › Gathering's award cards as a model: the card a stored pair shows, the pair each card
 * writes (leaving Partial restores Meets or beats), and the worked example's states per card.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  awardCard,
  awardExample,
  chooseAwardCard,
} from '../src/ui/svelte/apps/manager/checks/gathering/gatheringAwardExample.js';

test('each stored pair shows its card, and Partial wins over a stored highest', () => {
  assert.equal(awardCard(undefined), 'all');
  assert.equal(awardCard({ awardMode: 'exceed' }), 'all');
  assert.equal(awardCard({ awardMode: 'exceed', awardStages: 'highest' }), 'highest');
  assert.equal(awardCard({ awardMode: 'partial', awardStages: 'highest' }), 'partial');
});

test('each card writes its pair, keeping the comparison except when leaving Partial', () => {
  const base = { rollFormula: '1d20' };
  assert.deepEqual(chooseAwardCard({ ...base, awardMode: 'exceed' }, 'highest'), {
    ...base,
    awardMode: 'exceed',
    awardStages: 'highest',
  });
  assert.deepEqual(chooseAwardCard({ ...base, awardMode: 'partial' }, 'all'), {
    ...base,
    awardMode: 'equal',
    awardStages: 'all',
  });
  assert.deepEqual(chooseAwardCard({ ...base, awardStages: 'highest' }, 'partial'), {
    ...base,
    awardMode: 'partial',
    awardStages: 'all',
  });
});

test('the worked example marks each step by the card and the comparison', () => {
  const states = (progressive) => awardExample(progressive).map((step) => step.state);
  const thresholds = (progressive) => awardExample(progressive).map((step) => step.threshold);
  assert.deepEqual(states({}), ['granted', 'granted', 'granted', 'short']);
  assert.deepEqual(thresholds({}), [2, 5, 8, 13]);
  assert.deepEqual(states({ awardStages: 'highest' }), ['met', 'met', 'granted', 'short']);
  assert.deepEqual(states({ awardMode: 'exceed' }), ['granted', 'granted', 'granted', 'short']);
  assert.deepEqual(thresholds({ awardMode: 'exceed' }), [3, 6, 9, 14]);
  assert.deepEqual(states({ awardMode: 'partial' }), ['granted', 'granted', 'granted', 'partial']);
});
