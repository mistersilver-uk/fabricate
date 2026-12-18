/**
 * Duplicate-requirement detection over an All-of Alternative: its signature is composed from its
 * parts, so it never collides with a lone alternative.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluateRecipeReadiness } from '../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';

const comp = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const bundle = () => ({ allOf: [comp('oak'), comp('leather')] });

const duplicateRequirements = (groups) =>
  evaluateRecipeReadiness({
    name: 'All-of dupe',
    enabled: true,
    ingredientSets: [{ id: 's1', ingredientGroups: groups }],
    resultGroups: [{ id: 'r1' }],
  }).issues.filter((issue) => issue.id === 'duplicateRequirement');

describe('duplicate requirements over an All-of Alternative', () => {
  it('does not flag an All-of beside a lone alternative', () => {
    const issues = duplicateRequirements([
      { id: 'g1', options: [bundle(), comp('bone')] },
      { id: 'g2', options: [comp('bone')] },
    ]);
    assert.equal(issues.length, 0);
  });

  it('still flags two identical All-of requirements', () => {
    const issues = duplicateRequirements([
      { id: 'g1', options: [bundle()] },
      { id: 'g2', options: [bundle()] },
    ]);
    assert.equal(issues.length, 1);
  });
});
