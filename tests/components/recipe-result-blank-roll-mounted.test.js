/**
 * A Rolled amount or count left without a roll on `RecipeResultGroupCard` (#3886): the draft keeps
 * the blank, only its own row says it needs a roll, and Fixed takes it away.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { recipeText, withKeyedI18n } from '../helpers/recipeEditCopy.js';
import { mountResultCard, RESULT_CARD_HARNESS } from '../helpers/recipeResultCardHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...RESULT_CARD_HARNESS,
  tmpPrefix: 'fabricate-result-blank-roll-',
});

const COMPONENTS = Object.freeze([
  { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' },
  { id: 'cmp-water', name: 'Pure Water', img: 'icons/water.webp' },
]);
const ALL_KINDS = recipeResultKinds({ componentOptions: COMPONENTS });
const MISSING = () => recipeText('AmountRollMissing');

const settle = () => new Promise((done) => setTimeout(done, 0));
const mountCard = (results) =>
  mountResultCard(harness, results, { componentOptions: COMPONENTS, resultKinds: ALL_KINDS });
const rows = (target, hook = 'data-recipe-result-item') => [
  ...target.querySelectorAll(`[${hook}]`),
];
const radio = (row, mode) =>
  row.querySelector(`:scope [data-recipe-option-amount-mode="${mode}"] input`);
const said = (row) => row.querySelector(':scope [data-recipe-option-invalid]')?.textContent.trim();

async function choose(input) {
  input.checked = true;
  input.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
  await settle();
}

async function type(field, text) {
  field.value = text;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
  await settle();
}

withKeyedI18n(harness);
before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('RecipeResultGroupCard: a Rolled amount left without a roll', () => {
  it('keeps the blank on Rolled and says so; Fixed takes the key and the words away', async () => {
    // Break: clear only a typed roll on Fixed, and the blank stays in the draft, holding Save.
    const { target, groups } = await mountCard([
      { id: 'r1', componentId: 'cmp-herb', quantity: 3 },
    ]);
    await choose(radio(rows(target)[0], 'rolled'));
    assert.equal(groups.at(-1).results[0].quantityFormula, '');
    assert.equal(said(rows(target)[0]), MISSING());

    await choose(radio(rows(target)[0], 'fixed'));
    assert.equal(Object.hasOwn(groups.at(-1).results[0], 'quantityFormula'), false);
    assert.equal(radio(rows(target)[0], 'fixed').checked, true);
    assert.equal(said(rows(target)[0]), undefined, 'the words go with it');
  });

  it('restores a typed roll across Fixed, Rolled, Fixed, Rolled', async () => {
    const { target, groups } = await mountCard([
      { id: 'r1', componentId: 'cmp-herb', quantity: 3 },
    ]);
    await choose(radio(rows(target)[0], 'rolled'));
    await type(rows(target)[0].querySelector('[data-recipe-option-formula]'), '1d4+1');
    for (const mode of ['fixed', 'rolled', 'fixed', 'rolled']) {
      await choose(radio(rows(target)[0], mode));
    }
    assert.equal(groups.at(-1).results[0].quantityFormula, '1d4+1');
    assert.equal(said(rows(target)[0]), undefined);
  });

  it('keeps the blank and its words on the survivor of two rows sharing an id', async () => {
    const { target, groups } = await mountCard([
      { id: 'r1', componentId: 'cmp-herb', quantity: 1 },
      { id: 'r1', componentId: 'cmp-water', quantity: 2, quantityFormula: '' },
    ]);
    rows(target)[0].querySelector('[data-recipe-remove="result-item"]').click();
    await settle();
    const [survivor] = rows(target);
    assert.equal(groups.at(-1).results[0].quantityFormula, '');
    assert.equal(radio(survivor, 'rolled').checked, true, 'still Rolled');
    assert.equal(said(survivor), MISSING());
  });
});

describe('RecipeResultGroupCard: a choice group left without a roll', () => {
  const HERB = { id: 'a', componentId: 'cmp-herb', quantity: 2 };
  const WATER = { id: 'b', componentId: 'cmp-water', quantity: 1 };
  const group = (alternatives, extra = {}) => ({ id: 'g1', alternatives, ...extra });

  it('says so on the one alternative holding the blank, and no other', async () => {
    // Break: hand a member no value for its error, and the alternative's blank goes unsaid.
    const { target } = await mountCard([group([HERB, { ...WATER, quantityFormula: '' }])]);
    const members = rows(target, 'data-recipe-result-member');
    assert.deepEqual(
      members.map((row) => said(row) ?? ''),
      ['', MISSING()]
    );
  });

  it('keeps a Rolled up-to count left without a roll, saying it needs one', async () => {
    // Break: drop a blank count, and the up-to count turns Fixed unseen instead of holding Save.
    const { target, groups } = await mountCard([
      group([HERB, WATER], { awardStrategy: 'upTo', awardCount: 3 }),
    ]);
    const header = target.querySelector('[data-recipe-group-header]');
    await choose(radio(header, 'rolled'));
    assert.equal(groups.at(-1).results[0].awardCountFormula, '');
    const count = header.querySelector(
      ':scope [data-recipe-option-formula]:not([data-recipe-group-selection])'
    );
    const describedBy = count.getAttribute('aria-describedby');
    assert.equal(target.querySelector(`#${describedBy}`)?.textContent.trim(), MISSING());
  });
});
