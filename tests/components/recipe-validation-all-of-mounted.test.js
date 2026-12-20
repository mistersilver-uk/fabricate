/**
 * The recipe Validation tab's All-of rows, mounted: an empty part's issue is worded with its
 * option and its requirement filled in, by name or by place, under its check row, which blocks
 * enabling; and a rolled result group's All-of, which takes its own range and counts as one
 * alternative.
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

describe('RecipeValidationTab: a rolled result group holding an All-of (mounted)', () => {
  before(async () => {
    await harness.setup();
  });
  after(() => {
    harness.teardown();
  });

  const result = (id) => ({ id, componentId: 'axe', quantity: 1 });
  const kit = (extra = {}) => ({ id: 'kit', allOf: [result('k1'), result('k2')], ...extra });
  /** A recipe whose one result set holds a rolled group of `alternatives`. */
  const rolledOf = (alternatives) => ({
    ...recipeOf([{ id: 'g0', options: [component('bone')] }]),
    resultGroups: [
      {
        id: 'r1',
        results: [{ id: 'loot', chooser: 'rolled', selectionFormula: '1d6', alternatives }],
      },
    ],
  });
  const issue = (target, code) => target.querySelector(`[data-issue="${code}"]`);

  it('raises the ranges issue for an All-of without a range, and none once it has one', async () => {
    const sibling = { ...result('a'), selectionRange: { from: 4, to: 6 } };
    const target = await harness.mount({ recipe: rolledOf([kit(), sibling]) });
    assert.ok(issue(target, 'choiceGroupRanges'), 'the unranged All-of is reported');
    harness.remount();
    const ranged = await harness.mount({
      recipe: rolledOf([kit({ selectionRange: { from: 1, to: 3 } }), sibling]),
    });
    assert.ok(!issue(ranged, 'choiceGroupRanges'), 'its own range satisfies the ladder');
    harness.remount();
  });

  it('counts a lone All-of as one alternative, too few for a group', async () => {
    const target = await harness.mount({
      recipe: rolledOf([kit({ selectionRange: { from: 1, to: 6 } })]),
    });
    assert.ok(issue(target, 'choiceGroupTooFew'), 'one All-of is one alternative');
    harness.remount();
  });
});

describe('RecipeValidationTab: a result All-of with an empty row (mounted)', () => {
  before(async () => {
    await harness.setup();
  });
  after(() => {
    harness.teardown();
  });

  const result = (id, componentId = 'axe') => ({ id, componentId, quantity: 1 });
  /** A recipe whose one result set, named `name` or not, holds a player-chooses group. */
  const offerOf = (alternatives, name = '') => ({
    ...recipeOf([{ id: 'g0', options: [component('bone')] }]),
    resultGroups: [{ id: 'r1', ...(name && { name }), results: [{ id: 'loot', alternatives }] }],
  });

  it('titles an unnamed set’s empty row by its place, under the choice check, and blocks', async () => {
    const kit = { id: 'kit', allOf: [result('k1'), result('k2', null)] };
    const target = await harness.mount({ recipe: offerOf([result('a'), kit]) });
    const row = target.querySelector('[data-issue="resultAllOfPartEmpty"]');
    assert.ok(row, 'the issue has a row');
    assert.equal(row.dataset.check, 'choiceGroupsValid', 'merged into its owning check');
    assert.ok(row.classList.contains('is-block'), 'it blocks enable');
    assert.equal(
      detailOf(row),
      recipeText('Validation.IssueResultAllOfPartEmptyAt', { option: 2, set: 1 })
    );
    harness.remount();
  });

  it('titles a named set’s by its name, and raises nothing for a complete All-of', async () => {
    const kit = { id: 'kit', allOf: [result('k1', null), result('k2')] };
    const target = await harness.mount({ recipe: offerOf([kit, result('a')], 'Spoils') });
    assert.equal(
      detailOf(target.querySelector('[data-issue="resultAllOfPartEmpty"]')),
      recipeText('Validation.IssueResultAllOfPartEmpty', { option: 1, name: 'Spoils' })
    );
    harness.remount();
    const coin = { id: 'k3', kind: 'currency', unit: 'gp', quantity: 2 };
    const whole = await harness.mount({
      recipe: offerOf([{ id: 'kit', allOf: [result('k1'), coin] }, result('a')]),
    });
    assert.ok(
      whole.querySelector('[data-issue="resultAllOfPartEmpty"]') === null,
      'a chosen currency row names its subject'
    );
    harness.remount();
  });

  it('says a one-row All-of needs two or more results, by place and by name', async () => {
    const lone = { id: 'kit', allOf: [result('k1')] };
    const target = await harness.mount({ recipe: offerOf([lone, result('a')]) });
    const row = target.querySelector('[data-issue="resultAllOfTooFew"]');
    assert.ok(row?.classList.contains('is-block'), 'it blocks enable');
    assert.equal(row.dataset.check, 'choiceGroupsValid');
    assert.equal(
      detailOf(row),
      recipeText('Validation.IssueResultAllOfTooFewAt', { option: 1, set: 1 })
    );
    harness.remount();
    const named = await harness.mount({ recipe: offerOf([lone, result('a')], 'Spoils') });
    assert.equal(
      detailOf(named.querySelector('[data-issue="resultAllOfTooFew"]')),
      recipeText('Validation.IssueResultAllOfTooFew', { option: 1, name: 'Spoils' })
    );
    harness.remount();
  });
});
