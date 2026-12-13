import test from 'node:test';
import assert from 'node:assert/strict';
import { RecipeManager } from '../src/systems/RecipeManager.js';

function makeRecipeManager(system) {
  globalThis.game = {
    user: { isGM: true },
    fabricate: {
      getCraftingSystemManager: () => ({
        getSystem: (id) => id === system.id ? system : null
      }),
      getResolutionModeService: () => null
    }
  };
  return new RecipeManager();
}

function makeRecipe(tag) {
  return {
    id: 'recipe-tags',
    craftingSystemId: 'sys-tags',
    ingredientSets: [
      {
        id: 'set-1',
        ingredientGroups: [
          {
            id: 'group-1',
            options: [
              {
                match: {
                  type: 'tags',
                  tags: [tag],
                  tagMatch: 'any'
                }
              }
            ]
          }
        ]
      }
    ]
  };
}

test('tag placeholders validate when legacy itemTags feature is disabled', () => {
  const manager = makeRecipeManager({
    id: 'sys-tags',
    features: { itemTags: false },
    itemTags: ['herb']
  });

  const result = manager._validateTagPlaceholders(makeRecipe('herb'));

  assert.deepEqual(result, { valid: true, errors: [], issues: [] });
});

test('tag placeholders still reject unknown tag ids', () => {
  const manager = makeRecipeManager({
    id: 'sys-tags',
    features: { itemTags: false },
    itemTags: ['herb']
  });

  const result = manager._validateTagPlaceholders(makeRecipe('ore'));

  assert.equal(result.valid, false);
  // The group is named by 1-based position, never its internal id.
  assert.deepEqual(
    result.issues.map(({ code, params }) => ({ code, params })),
    [{ code: 'ingredientGroupUnknownTag', params: { group: '1', tag: 'ore' } }]
  );
  assert.equal(result.errors.length, 1);
});
