/** The recipe Check tier labels follow the active check's evaluation. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildCheckTierOptions,
  bulkCheckTierCopy,
  checkTierUnit,
} from '../../src/ui/svelte/apps/manager/recipe/recipeOverviewSelectOptions.js';
import { createKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const RECIPE = 'FABRICATE.Admin.Manager.Recipe';
const i18n = createKeyedI18n({ fillSlots: true });
const text = (key) => i18n.localize(key);
const UNNAMED = localized(`${RECIPE}.CheckTierUnnamed`);
const successesOf = (name, count) => rendered(`${RECIPE}.Count.CheckTier`, { name, count });
const oneSuccessOf = (name) => rendered(`${RECIPE}.Count.CheckTierOne`, { name });
const dcOf = (dc) => rendered(`${RECIPE}.CheckTierDc`, { dc });
const targetOf = (dc) => rendered(`${RECIPE}.CheckTierTarget`, { dc });
const labels = (options) => options.map((option) => option.label);
const TIERS = [
  { id: 'easy', name: 'Easy', dc: 8, adjustment: 2 },
  { id: 'hard', name: 'Hard', dc: 20, adjustment: -2 },
  { id: 'half', name: '', dc: 18, adjustment: 0.5 },
  { id: 'unset', name: 'Unset', dc: 12, adjustment: null },
];
const evaluation = (direction, source = 'fixed', adjustmentKind = 'add') => ({
  product: 'sum',
  direction,
  target: { source, expression: '@skills.smith.value', adjustmentKind },
});

describe('the recipe Check tier options', () => {
  const [easy, hard, half, unset] = TIERS;
  const [fixedEasy, fixedHard, fixedHalf, fixedUnset] = TIERS.map(
    (tier) => `${tier.name || UNNAMED} (${dcOf(String(tier.dc))})`
  );

  it('keep the roll-high fixed labels: the default key, then the name and DC of each tier', () => {
    for (const roll of [null, evaluation('over')]) {
      assert.deepEqual(labels(buildCheckTierOptions(TIERS, text, roll)), [
        localized(`${RECIPE}.CheckTierDefault`),
        fixedEasy,
        fixedHard,
        fixedHalf,
        fixedUnset,
      ]);
    }
  });

  it('name a roll-under fixed tier by the Target key, never a DC', () => {
    assert.deepEqual(labels(buildCheckTierOptions(TIERS, text, evaluation('under'))), [
      localized(`${RECIPE}.CheckTierDefaultTarget`),
      `${easy.name} (${targetOf(String(easy.dc))})`,
      `${hard.name} (${targetOf(String(hard.dc))})`,
      `${UNNAMED} (${targetOf(String(half.dc))})`,
      `${unset.name} (${targetOf(String(unset.dc))})`,
    ]);
  });

  it('name a character-value tier by its adjustment in either direction, with the true minus', () => {
    for (const direction of ['over', 'under']) {
      const add = labels(buildCheckTierOptions(TIERS, text, evaluation(direction, 'attribute')));
      assert.deepEqual(add, [
        localized(`${RECIPE}.CheckTierDefaultAdjustment`),
        `${easy.name} (+2)`,
        `${hard.name} (−2)`,
        `${UNNAMED} (+0.5)`,
        `${unset.name} (—)`,
      ]);
      const multiply = buildCheckTierOptions(
        TIERS,
        text,
        evaluation(direction, 'attribute', 'multiply')
      );
      assert.deepEqual(labels(multiply), [
        localized(`${RECIPE}.CheckTierDefaultAdjustment`),
        `${easy.name} (×2)`,
        `${hard.name} (×−2)`,
        `${UNNAMED} (×½)`,
        `${unset.name} (—)`,
      ]);
    }
  });

  it('name a count tier by its successes needed, never its DC', () => {
    const tiers = [
      { id: 'easy', name: 'Easy', dc: 8, successes: 2 },
      { id: 'one', name: 'One', dc: 10, successes: 1 },
      { id: 'unset', name: '', dc: 12, successes: null },
    ];
    const defaultName = localized(`${RECIPE}.Count.CheckTierDefault`);
    for (const direction of ['over', 'under']) {
      const counting = { product: 'count', direction, pool: { required: 3 } };
      assert.equal(checkTierUnit(counting), 'successes');
      assert.deepEqual(labels(buildCheckTierOptions(tiers, text, counting)), [
        successesOf(defaultName, String(counting.pool.required)),
        successesOf(tiers[0].name, String(tiers[0].successes)),
        oneSuccessOf(tiers[1].name),
        successesOf(UNNAMED, '—'),
      ]);
    }
    const one = { product: 'count', pool: { required: 1 } };
    assert.equal(buildCheckTierOptions([], text, one)[0].label, oneSuccessOf(defaultName));
  });

  it('word the bulk axis by what a tier names, a count by its successes needed', () => {
    const copy = (roll) => bulkCheckTierCopy(roll, text);
    const bulk = `${RECIPE}.BulkEdit`;
    assert.equal(copy(null).hint(), localized(`${bulk}.CheckTierHint`));
    assert.equal(copy(null).defaultHint(), localized(`${bulk}.CheckTierDefaultHint`));
    const under = copy(evaluation('under'));
    assert.equal(under.hint(), localized(`${bulk}.CheckTierHintTarget`));
    assert.equal(under.defaultHint(), localized(`${bulk}.CheckTierDefaultHintTarget`));
    assert.equal(under.dynamic(), localized(`${bulk}.CheckTierDynamicTarget`));
    assert.equal(under.noTiers(), localized(`${bulk}.CheckTierNoTiersTarget`));
    const adjusting = copy(evaluation('over', 'attribute'));
    assert.equal(adjusting.hint(), localized(`${bulk}.CheckTierHintAdjustment`));
    assert.equal(adjusting.defaultHint(), localized(`${bulk}.CheckTierDefaultHintAdjustment`));
    assert.equal(adjusting.dynamic(), localized(`${bulk}.CheckTierDynamicTarget`));
    assert.equal(adjusting.noTiers(), localized(`${bulk}.CheckTierNoTiersAdjustment`));
    const counting = copy({ product: 'count', direction: 'under' });
    assert.equal(counting.hint(), localized(`${bulk}.Count.CheckTierHint`));
    assert.equal(counting.defaultHint(), localized(`${bulk}.Count.CheckTierDefaultHint`));
    assert.equal(counting.dynamic(), localized(`${bulk}.Count.CheckTierDynamic`));
    assert.equal(counting.noTiers(), localized(`${bulk}.Count.CheckTierNoTiers`));
  });
});
