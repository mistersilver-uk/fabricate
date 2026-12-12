/** The `checkPassFail` lab state must survive the normalizer the world loads it through. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeRoutedCraftingCheck } from '../src/systems/normalize/craftingCheck.js';
import { routedCheckStripModel } from '../src/ui/svelte/apps/manager/iterative/routedCheckStripModel.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';
import { LAB_CHECK_STATES } from './view-lab/world/labIterativeCheck.js';

const keyed = createKeyedI18n();
const factOf = (routed, key) =>
  routedCheckStripModel(normalizeRoutedCraftingCheck(routed), (copyKey) =>
    keyed.localize(copyKey)
  ).find((fact) => fact.key === key);

test('the checkPassFail state keeps two relative tiers once normalized, and reads as pass or fail', () => {
  const routed = normalizeRoutedCraftingCheck(LAB_CHECK_STATES.checkPassFail.routed);
  assert.equal(routed.type, 'relative');
  assert.deepEqual(
    routed.relativeOutcomes.map((tier) => tier.name),
    ['Failure', 'Success']
  );
  const outcomes = factOf(LAB_CHECK_STATES.checkPassFail.routed, 'outcomes');
  assert.equal(outcomes.value, localized('FABRICATE.Admin.Manager.Checks.Mode.OutcomesPassFail'));
  assert.equal(outcomes.passFail, true);
});

test('the checkAdjust state, which the character-value case names, reads as the character value', () => {
  assert.equal(
    factOf(LAB_CHECK_STATES.checkAdjust.routed, 'against').value,
    localized('FABRICATE.Admin.Manager.Checks.Evaluation.SourceAttribute')
  );
});
