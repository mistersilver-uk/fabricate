/** `RecipeResultGroupCard` over a choice group holding a result All-of Alternative. */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { mountResultCard, RESULT_CARD_HARNESS } from '../helpers/recipeResultCardHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...RESULT_CARD_HARNESS,
  tmpPrefix: 'fabricate-result-card-all-of-',
});

const COMPONENTS = Object.freeze([
  { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' },
  { id: 'cmp-water', name: 'Pure Water', img: 'icons/water.webp' },
]);
const row = (id, componentId, quantity = 1) => ({ id, componentId, quantity });
const settle = () => new Promise((done) => setTimeout(done, 0));

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('RecipeResultGroupCard: a group unwrapped to its lone All-of', () => {
  it('splices the All-of rows into the set in its place, never an All-of or a range', async () => {
    const plain = row('plain', 'cmp-water', 3);
    const bundle = {
      id: 'kit',
      allOf: [row('k1', 'cmp-herb', 2), row('k2', 'cmp-water')],
      selectionRange: { from: 1, to: 3 },
    };
    const sibling = { ...row('g', 'cmp-herb'), selectionRange: { from: 4, to: 6 } };
    const group = { id: 'loot', chooser: 'rolled', selectionFormula: '1d6' };
    const { target, groups } = await mountResultCard(
      harness,
      [plain, { ...group, alternatives: [bundle, sibling] }],
      {
        componentOptions: COMPONENTS,
        resultKinds: recipeResultKinds({ componentOptions: COMPONENTS, currencyEnabled: false }),
      }
    );
    const members = [...target.querySelectorAll('[data-recipe-result-member]')];
    members[1].querySelector(':scope [data-recipe-remove="result-alternative"]').click();
    await settle();

    const { results } = groups.at(-1);
    assert.deepEqual(results, [plain, ...bundle.allOf]);
    assert.ok(
      results.every((result) => !Array.isArray(result) && !('allOf' in result)),
      'each spliced row is a result of its own'
    );
    assert.ok(results.every((result) => !('selectionRange' in result)));
  });
});
