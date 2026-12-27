/**
 * The opt-in "Reached at" of `ProgressiveStageList` is the gathering Award steps tab's alone: a
 * recipe's Progressive result set draws its stages with no threshold, under both of the recipe
 * card's surfaces. The salvage stages hold the same in `component-salvage-stages-mounted.test.js`.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { mountResultCard, RESULT_CARD_HARNESS } from '../helpers/recipeResultCardHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...RESULT_CARD_HARNESS,
  tmpPrefix: 'fabricate-stage-threshold-callers-',
});

const COMPONENTS = Object.freeze([
  { id: 'cmp-herb', name: 'Mountain Herb', difficulty: 12 },
  { id: 'cmp-dust', name: 'Dust' },
]);
const STAGES = Object.freeze([
  { id: 's1', componentId: 'cmp-herb' },
  { id: 's2', componentId: 'cmp-dust' },
]);

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('a recipe’s Progressive result set', () => {
  for (const surface of ['recipe', 'gathering']) {
    it(`draws its stages with no threshold on the ${surface} card`, async () => {
      const { target } = await mountResultCard(harness, STAGES, {
        componentOptions: COMPONENTS,
        progressive: true,
        surface,
      });
      assert.equal(target.querySelectorAll('[data-recipe-result-row]').length, 2);
      assert.equal(target.querySelectorAll('[data-progressive-stage-threshold]').length, 0);
      harness.remount();
    });
  }
});
