/**
 * The Validation tab's report on an ingredient-side All-of Alternative: an empty part blocks
 * enabling, a repeated part and more than four parts are advice, and each issue addresses its
 * requirement and names the option. A recipe without an All-of draws no row for it, and every
 * issue the module raises is worded in the language file.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  CHECK_TO_ISSUES,
  evaluateRecipeReadiness,
  recipeValidationRowStates,
} from '../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { ALL_OF_ISSUES } from '../src/ui/svelte/apps/manager/recipe/recipeAllOfReadiness.js';

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const currency = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'gp', amount } });
const EMPTY = { quantity: 1, match: { type: 'component', componentId: null } };
const allOf = (...parts) => ({ allOf: parts });

/** The readiness of one set holding `groups`. */
const readinessOf = (groups, extra = {}) =>
  evaluateRecipeReadiness({
    name: 'Wrap',
    ingredientSets: [{ id: 's1', ingredientGroups: groups }],
    resultGroups: [{ id: 'r1', results: [component('axe')] }],
    ...extra,
  });
const allOfIssues = (readiness) =>
  readiness.issues.filter((issue) => ALL_OF_ISSUES.includes(issue.id));
const checkOf = (readiness) => readiness.checks.find((check) => check.id === 'allOfOptionsValid');

describe('an All-of Alternative’s readiness issues', () => {
  it('an empty part blocks enabling, naming the option and the requirement', () => {
    const readiness = readinessOf([
      { id: 'g1', name: 'Grip', options: [component('bone'), allOf(component('oak'), EMPTY)] },
    ]);
    assert.deepEqual(allOfIssues(readiness), [
      {
        id: 'allOfPartEmpty',
        severity: 'critical',
        blocks: 'enable',
        target: 'ingredients',
        params: { option: 2, name: 'Grip' },
        focusTarget: 'ingredient-group-g1',
      },
    ]);
    assert.equal(checkOf(readiness).satisfied, false);
  });

  it('a repeated part is advice, with no block', () => {
    const [issue] = allOfIssues(
      readinessOf([{ id: 'g1', options: [allOf(component('oak'), component('oak'))] }])
    );
    assert.equal(issue.id, 'allOfPartRepeated');
    assert.equal(issue.severity, 'warning');
    assert.ok(!('blocks' in issue), 'no blocks key');
    assert.deepEqual(issue.params, { option: 1, name: '1' });
  });

  it('one currency unit at two amounts is one subject listed twice', () => {
    const issues = allOfIssues(
      readinessOf([{ id: 'g1', options: [allOf(currency(2), currency(5))] }])
    );
    assert.deepEqual(
      issues.map((issue) => issue.id),
      ['allOfPartRepeated']
    );
  });

  it('more than four parts is advice, and four is not', () => {
    const parts = ['a', 'b', 'c', 'd', 'e'].map(component);
    const long = allOfIssues(readinessOf([{ id: 'g1', options: [allOf(...parts)] }]));
    assert.deepEqual(
      long.map(({ id, severity, blocks }) => ({ id, severity, blocks })),
      [{ id: 'allOfTooLong', severity: 'warning', blocks: undefined }]
    );
    const four = readinessOf([{ id: 'g1', options: [allOf(...parts.slice(0, 4))] }]);
    assert.deepEqual(allOfIssues(four), []);
    assert.equal(checkOf(four).satisfied, true);
  });

  it('numbers the requirement by its place in its set when it has no name', () => {
    const issues = allOfIssues(
      readinessOf([
        { id: 'g1', name: 'Grip', options: [component('bone')] },
        {
          id: 'g2',
          options: [component('hide'), component('bone'), allOf(EMPTY, component('oak'))],
        },
      ])
    );
    assert.deepEqual(issues[0].params, { option: 3, name: '2' });
    assert.equal(issues[0].focusTarget, 'ingredient-group-g2');
  });

  it('carries the step of a multi-step recipe', () => {
    const readiness = evaluateRecipeReadiness({
      name: 'Wrap',
      steps: [
        {
          id: 'st1',
          name: 'Bind',
          ingredientSets: [
            { id: 's1', ingredientGroups: [{ id: 'g1', options: [allOf(EMPTY, EMPTY)] }] },
          ],
          resultGroups: [{ id: 'r1' }],
        },
      ],
    });
    const [issue] = allOfIssues(readiness);
    assert.equal(issue.stepId, 'st1');
    assert.equal(issue.stepName, 'Bind');
  });

  it('a recipe without an All-of draws no row for it', () => {
    const readiness = readinessOf([{ id: 'g1', options: [component('oak'), component('bone')] }]);
    assert.equal(checkOf(readiness), undefined);
    assert.deepEqual(allOfIssues(readiness), []);
  });

  it('the check owns every issue, and an empty part makes its row block', () => {
    assert.deepEqual(CHECK_TO_ISSUES.allOfOptionsValid, ALL_OF_ISSUES);
    const rows = recipeValidationRowStates(
      readinessOf([{ id: 'g1', options: [allOf(component('oak'), EMPTY)] }])
    );
    const row = rows.find((entry) => entry.checkId === 'allOfOptionsValid');
    assert.equal(row.status, 'block');
    assert.equal(row.issue.id, 'allOfPartEmpty');
  });
});

describe('an All-of’s parts in either order', () => {
  it('[A,B] beside [B,A] still reads as duplicateAlternative', () => {
    const readiness = readinessOf([
      {
        id: 'g1',
        options: [
          allOf(component('oak'), component('hide')),
          allOf(component('hide'), component('oak')),
        ],
      },
    ]);
    const duplicates = readiness.issues.filter((issue) => issue.id === 'duplicateAlternative');
    assert.equal(duplicates.length, 1);
    assert.deepEqual(allOfIssues(readiness), []);
  });
});

describe('the All-of readiness copy', () => {
  const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
  const validation = lang.FABRICATE.Admin.Manager.Recipe.Validation;
  const pascal = (id) => id[0].toUpperCase() + id.slice(1);

  it('words every issue the module raises, with both of its slots', () => {
    for (const id of ALL_OF_ISSUES) {
      const sentence = validation[`Issue${pascal(id)}`];
      assert.equal(typeof sentence, 'string', `${id} has a lang key`);
      assert.match(sentence, /\{option\}/, `${id} names the option`);
      assert.match(sentence, /\{name\}/, `${id} names the requirement`);
    }
    assert.equal(typeof validation.CheckAllOfOptionsValid, 'string', 'the check has a lang key');
  });
});
