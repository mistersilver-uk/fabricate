/** The `checkPassFail` lab state (issue 3210) must survive the normalizer the world loads it through. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeRoutedCraftingCheck } from '../src/systems/normalize/craftingCheck.js';
import { routedCheckStripModel } from '../src/ui/svelte/apps/manager/iterative/routedCheckStripModel.js';

import { LAB_CHECK_STATES } from './view-lab/world/labIterativeCheck.js';

const factOf = (routed, key) =>
  routedCheckStripModel(normalizeRoutedCraftingCheck(routed), (_key, fallback) => fallback).find(
    (fact) => fact.key === key
  );

test('the checkPassFail state keeps two relative tiers once normalized, and reads Pass or fail', () => {
  const routed = normalizeRoutedCraftingCheck(LAB_CHECK_STATES.checkPassFail.routed);
  assert.equal(routed.type, 'relative');
  assert.deepEqual(
    routed.relativeOutcomes.map((tier) => tier.name),
    ['Failure', 'Success']
  );
  const outcomes = factOf(LAB_CHECK_STATES.checkPassFail.routed, 'outcomes');
  assert.equal(outcomes.value, 'Pass or fail');
  assert.equal(outcomes.passFail, true);
});

test('the checkAdjust state, which the character-value case names, reads Character value', () => {
  assert.equal(factOf(LAB_CHECK_STATES.checkAdjust.routed, 'against').value, 'Character value');
});
