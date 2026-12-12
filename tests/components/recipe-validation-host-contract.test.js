import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  iterativeIssueTarget,
  RESULTS_CODES,
} from '../../src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js';
import { describeValidationHostContract } from '../helpers/validationAddressContracts.js';

// The host half of the contract, registered for the recipe editor. The route write must precede
// the handover in the handler's source, which a deferral of `activeTab = route` placed after it
// breaks. The clauses are the same five, over this host's own facts.
describeValidationHostContract({
  title: 'RecipeEditView wires the row action in the order the mechanism needs',
  hostFile: 'RecipeEditView.svelte',
  tabComponent: 'RecipeValidationTab',
  routeCall: 'activeTab = route',
  regionMarker: 'data-recipe-issue-announcement',
  regionOutsideNoun: 'record guard and tab chain',
  mustPrecede: [
    {
      marker: '{#if recipe}',
      present: 'the record guard must exist',
      order: 'the region sits outside the record guard',
    },
    {
      marker: "{#if activeTab === 'overview'}",
      present: 'the tab chain must exist',
      order: 'and outside the tab chain',
    },
  ],
});

describe('iterativeIssueTarget', () => {
  const recipeIssue = (code, extra = {}) => ({ code, entityKind: 'recipe', ...extra });

  it('sends a results code to Results', () => {
    for (const code of RESULTS_CODES) {
      assert.equal(iterativeIssueTarget(recipeIssue(code)), 'results', code);
    }
  });

  it('sends the recipe’s own unknown prerequisite to Requirements, at any step', () => {
    const code = 'iterativeUnknownPrerequisite';
    assert.equal(iterativeIssueTarget(recipeIssue(code)), 'requirements');
    assert.equal(iterativeIssueTarget(recipeIssue(code, { stepIndex: 1 })), 'requirements');
  });

  it('sends the same code on a library entity, and any other code, to Overview', () => {
    const library = { code: 'iterativeUnknownPrerequisite', entityKind: 'actionAdjustment' };
    assert.equal(iterativeIssueTarget(library), 'overview');
    assert.equal(iterativeIssueTarget(recipeIssue('iterativeNoSuccessRule')), 'overview');
    assert.equal(iterativeIssueTarget({ code: 'iterativeNoCounters' }), 'overview');
  });
});
