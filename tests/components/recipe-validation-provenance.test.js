/**
 * The iterative recipe Validation tab's provenance rows, mounted (issue 3205): the Requirements
 * pass, one Results row per result set, the issue row that replaces the pass, and a never-produced
 * set as a warning the tiles count.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { iterativeReadinessInput } from '../../src/ui/model/iterativeRecipeIssues.js';
import {
  countRecipeReadiness,
  evaluateRecipeReadiness,
} from '../../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { RECIPE_VALIDATION_TAB_HARNESS } from '../helpers/recipeValidationTabHarness.js';
import { repoRoot } from '../helpers/sourceScan.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { railCounts, tallyMatchingRail } from '../helpers/validationSurfaceReadings.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-recipe-validation-provenance-',
  ...RECIPE_VALIDATION_TAB_HARNESS,
});

const success = { end: 'success', rules: [] };
const failure = { end: 'failure' };
const set = (id, name, producedWhen, extra = {}) => ({
  id,
  name,
  results: [],
  producedWhen,
  ...extra,
});

/** The parity seed's shape: two steps, the second holding two routed sets. */
const SEED = {
  name: 'Longsword',
  enabled: false,
  steps: [
    {
      id: 'heat',
      name: 'Heat',
      ingredientSets: [{ id: 'i1' }],
      resultGroups: [set('scrap', 'Steel scrap', [success])],
    },
    {
      id: 'forge',
      name: 'Forge',
      ingredientSets: [{ id: 'i2' }],
      resultGroups: [
        set('bent', 'Bent blade', [failure, failure], { role: 'failure' }),
        set('sword', 'Longsword', [success]),
      ],
    },
  ],
};

const UNKNOWN_PREREQUISITE = {
  code: 'iterativeUnknownPrerequisite',
  severity: 'critical',
  entityKind: 'recipe',
  entityId: 'seed',
};

async function mountWith(recipe, { issues = [], prerequisiteNames } = {}) {
  const iterativeReadiness = iterativeReadinessInput(issues, recipe, { prerequisiteNames });
  const target = await harness.mount({ recipe, iterativeReadiness });
  const groupOf = (id) =>
    target.querySelector(`[data-check="${id}"]`)?.closest('[data-validation-group]');
  const titleOf = (id) =>
    target.querySelector(`[data-check="${id}"] .manager-recipe-val-title`)?.textContent.trim();
  return {
    target,
    groupOf,
    titleOf,
    readiness: evaluateRecipeReadiness(recipe, { iterative: iterativeReadiness }),
  };
}

describe('RecipeValidationTab iterative provenance (mounted)', () => {
  before(async () => {
    await harness.setup();
  });

  after(() => {
    harness.teardown();
  });

  it('passes Requirements with the names, and lists each set by step and route under Results', async () => {
    const { groupOf, titleOf } = await mountWith(SEED, {
      prerequisiteNames: ['Proficient with Smith’s Tools'],
    });
    assert.equal(titleOf('iterativeRequirements'), 'Requires Proficient with Smith’s Tools');
    assert.equal(groupOf('iterativeRequirements').dataset.validationGroup, 'requirements');
    assert.equal(titleOf('iterativeResultSet:0:0'), 'Steel scrap: produced by step 1 route 1');
    assert.equal(titleOf('iterativeResultSet:1:1'), 'Longsword: produced by step 2 route 3');
    for (const id of [
      'iterativeResultSet:0:0',
      'iterativeResultSet:1:0',
      'iterativeResultSet:1:1',
    ]) {
      assert.equal(groupOf(id).dataset.validationGroup, 'results', `${id} sits under Results`);
      assert.ok(groupOf(id).querySelector(`[data-check="${id}"].is-pass`), `${id} passes`);
    }
    harness.remount();
  });

  it('says any character can attempt a recipe without prerequisites', async () => {
    const { titleOf } = await mountWith(SEED, { prerequisiteNames: [] });
    assert.equal(titleOf('iterativeRequirements'), 'Any character can attempt it');
    harness.remount();
  });

  it('draws the unknown-prerequisite issue row in place of the pass, and the tiles agree', async () => {
    const { target, readiness } = await mountWith(SEED, {
      issues: [UNKNOWN_PREREQUISITE],
      prerequisiteNames: null,
    });
    assert.ok(!target.querySelector('[data-check="iterativeRequirements"]'), 'no pass row');
    const issueRow = target.querySelector('[data-issue="iterativeUnknownPrerequisite:recipe"]');
    assert.ok(Boolean(issueRow), 'the issue row is drawn');
    assert.equal(
      issueRow.closest('[data-validation-group]').dataset.validationGroup,
      'requirements'
    );
    assert.deepEqual(railCounts(target), tallyMatchingRail(target));
    assert.deepEqual(railCounts(target), countRecipeReadiness(readiness));
    harness.remount();
  });

  it('warns that a routeless set is never produced, and the warnings tile counts it', async () => {
    const recipe = structuredClone(SEED);
    recipe.steps[1].resultGroups[1].producedWhen = [{ end: 'maybe' }];
    const before = countRecipeReadiness(
      evaluateRecipeReadiness(SEED, { iterative: iterativeReadinessInput([], SEED) })
    );
    const { target, groupOf, titleOf, readiness } = await mountWith(recipe);
    assert.equal(titleOf('iterativeResultSet:1:1'), 'Longsword is never produced');
    assert.ok(
      groupOf('iterativeResultSet:1:1').querySelector(
        '[data-check="iterativeResultSet:1:1"].is-warn'
      )
    );
    assert.equal(groupOf('iterativeResultSet:1:1').dataset.validationGroup, 'results');
    assert.equal(railCounts(target).warnings, before.warnings + 1);
    assert.deepEqual(railCounts(target), countRecipeReadiness(readiness));
    assert.ok(
      !target.querySelector(
        ':scope [data-check="iterativeResultSet:1:1"] .manager-recipe-val-view'
      ),
      'no View'
    );
    harness.remount();
  });
});
