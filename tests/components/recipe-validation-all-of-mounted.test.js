/**
 * The recipe Validation tab's All-of rows, mounted: an empty part's issue is worded with its
 * option and its requirement filled in, by name or by place, under its check row, which blocks
 * enabling.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { recipeText, withKeyedI18n } from '../helpers/recipeEditCopy.js';
import { RECIPE_VALIDATION_TAB_HARNESS } from '../helpers/recipeValidationTabHarness.js';
import { repoRoot } from '../helpers/sourceScan.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-validation-all-of-',
  ...RECIPE_VALIDATION_TAB_HARNESS,
});
withKeyedI18n(harness);

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const EMPTY = component(null);

/** A recipe whose one set holds `groups`, with a result so only the All-of rows fail. */
const recipeOf = (groups) => ({
  name: 'Wrap',
  enabled: false,
  ingredientSets: [{ id: 's1', ingredientGroups: groups }],
  resultGroups: [{ id: 'r1', results: [component('axe')] }],
});

const titleOf = (row) => row?.querySelector('.manager-recipe-val-title')?.textContent.trim();
const detailOf = (row) => row?.querySelector('.manager-recipe-val-detail')?.textContent.trim();

describe('RecipeValidationTab: an All-of’s rows (mounted)', () => {
  before(async () => {
    await harness.setup();
  });
  after(() => {
    harness.teardown();
  });

  it('titles an unnamed requirement’s empty part by its place, and the check row blocks', async () => {
    const target = await harness.mount({
      recipe: recipeOf([
        { id: 'g0', options: [component('bone')] },
        { id: 'g1', options: [component('bone'), { allOf: [component('oak'), EMPTY] }] },
      ]),
    });
    const row = target.querySelector('[data-issue="allOfPartEmpty"]');
    assert.ok(row, 'the issue has a row');
    assert.equal(row.dataset.check, 'allOfOptionsValid', 'merged into its owning check');
    assert.ok(row.classList.contains('is-block'), 'it blocks enable');
    assert.equal(
      titleOf(row),
      recipeText('Validation.CheckAllOfOptionsValid'),
      'the check’s label'
    );
    assert.equal(
      detailOf(row),
      recipeText('Validation.IssueAllOfPartEmptyAt', { option: 2, requirement: 2 }),
      'the issue’s words, its slots filled'
    );
    harness.remount();
  });

  it('titles a named requirement’s empty part by its name', async () => {
    const target = await harness.mount({
      recipe: recipeOf([
        {
          id: 'g1',
          name: 'Grip',
          options: [{ allOf: [EMPTY, component('oak')] }, component('bone')],
        },
      ]),
    });
    const row = target.querySelector('[data-issue="allOfPartEmpty"]');
    assert.equal(
      detailOf(row),
      recipeText('Validation.IssueAllOfPartEmpty', { option: 1, name: 'Grip' })
    );
    harness.remount();
  });

  it('draws the check row, satisfied and worded, for a complete All-of', async () => {
    const target = await harness.mount({
      recipe: recipeOf([
        {
          id: 'g1',
          options: [{ allOf: [component('oak'), component('hide')] }, component('bone')],
        },
      ]),
    });
    const row = target.querySelector('[data-check="allOfOptionsValid"]');
    assert.ok(row, 'the check row is drawn');
    assert.equal(row.dataset.satisfied, 'true');
    assert.ok(!row.classList.contains('is-block'));
    assert.equal(titleOf(row), recipeText('Validation.CheckAllOfOptionsValid'));
    harness.remount();
  });
});
