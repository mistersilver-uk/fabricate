/**
 * The item-details smoke's pure helpers: the recipe it seeds carries its two disclosures, and each
 * step's fault names the first thing the player's page got wrong.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { recipeData } from '../scripts/foundry-smoke/pageOps/iterativeForge.mjs';
import {
  INGREDIENT_DISCLOSURE,
  RESULT_DISCLOSURE,
  detailsFault,
  discoveryFault,
  veiledFault,
  withDisclosures,
} from '../scripts/foundry-smoke/scenarios/phase-e-item-details.mjs';

const recipe = () =>
  recipeData({
    name: 'r',
    description: 'd',
    systemId: 's',
    img: 'i',
    ingredientComponentId: 'c1',
    result: { name: 'Prize', componentId: 'c2' },
  });

const OPEN = {
  open: true,
  key: 'ingredient:s:g:0',
  description: INGREDIENT_DISCLOSURE.text,
  veiled: false,
  sheetOffered: false,
};
const VEILED = {
  row: true,
  veiledGlyph: true,
  name: RESULT_DISCLOSURE.hiddenName,
  discovered: null,
};
const MADE = {
  row: true,
  veiledGlyph: false,
  name: 'Prize',
  discovered: { c2: { discoveredAt: 1 } },
};
const CRAFT = { prizeName: 'Prize', componentId: 'c2' };

describe('the item-details smoke seed', () => {
  it('puts the own-text disclosure on the ingredient option and the hidden one on the result', () => {
    const data = withDisclosures(recipe());
    const [option] = data.ingredientSets[0].ingredientGroups[0].options;
    const [result] = data.resultGroups[0].results;
    assert.deepEqual(option.disclosure, INGREDIENT_DISCLOSURE);
    assert.deepEqual(result.disclosure, RESULT_DISCLOSURE);
    assert.equal(result.componentId, 'c2');
    assert.ok(result.id, 'the result has a stable id for its details key');
  });

  it('leaves the source recipe data unchanged', () => {
    const source = recipe();
    withDisclosures(source);
    assert.equal(source.resultGroups[0].results[0].disclosure, undefined);
  });
});

describe('the details step', () => {
  it('holds on the dialog the GM wrote', () => {
    assert.equal(detailsFault(OPEN), null);
  });

  for (const [name, patch] of [
    ['no dialog', { open: false }],
    ['another kind of key', { key: 'tool:t' }],
    ['other text', { description: 'x' }],
    ['a veiled ingredient', { veiled: true }],
    ['a sheet offered without permission', { sheetOffered: true }],
  ]) {
    it(`names ${name}`, () => assert.ok(detailsFault({ ...OPEN, ...patch })));
  }
});

describe('the discovery step', () => {
  it('holds on a veiled row before the craft and an unveiled one after', () => {
    assert.equal(veiledFault(VEILED), null);
    assert.equal(discoveryFault(MADE, CRAFT), null);
  });

  for (const [name, patch] of [
    ['a row that is not veiled', { veiledGlyph: false }],
    ['a discovery recorded early', { discovered: { c2: {} } }],
    ['a stand-in under the wrong name', { name: 'x' }],
  ]) {
    it(`refuses ${name} before the craft`, () => assert.ok(veiledFault({ ...VEILED, ...patch })));
  }

  for (const [name, patch] of [
    ['no flag entry', { discovered: null }],
    ['an entry for another component', { discovered: { other: {} } }],
    ['a row still veiled', { veiledGlyph: true }],
    ['an unveiled row with the wrong name', { name: 'x' }],
    ['no row', { row: false }],
  ]) {
    it(`refuses ${name} after the craft`, () =>
      assert.ok(discoveryFault({ ...MADE, ...patch }, CRAFT)));
  }
});
