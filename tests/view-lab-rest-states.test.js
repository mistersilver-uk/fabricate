/**
 * The lab's rest-bearing worlds (issues 3081, 3212): each is a rest state, so its Ironworks holds
 * the tempering recipe its resting runs need, and `restingStatuses` also carries the statuses.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { workpieceContent } from './helpers/iterativeJournalListing.js';
import { isRestState } from './view-lab/world/labIterativeSupply.js';

const REST_WORLDS = ['resting', 'restDue', 'rested', 'restAhead', 'restingStatuses'];
const holdsTemper = (state) =>
  workpieceContent(state).content.recipes.some((recipe) => recipe.id === 'iw-r-temper');

test('each rest-bearing world is a rest state whose Ironworks holds the tempering recipe', () => {
  for (const state of REST_WORLDS) {
    assert.ok(isRestState(state), `${state} is a rest state`);
    assert.ok(holdsTemper(state), `${state} holds iw-r-temper`);
  }
  assert.ok(!isRestState('statuses') && !holdsTemper('statuses'), 'a rest-free world holds none');
});

test('restingStatuses carries the statuses library beside its rest', () => {
  const { system } = workpieceContent('restingStatuses');
  assert.deepEqual(
    system.iterative.statuses.map((entry) => entry.id),
    ['roaring', 'veneration', 'sealed']
  );
});
