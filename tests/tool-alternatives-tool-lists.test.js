/**
 * The surfaces that list or count a scope's Tools read its any-one-of groups beside its single
 * `toolIds`: a Tool's "Required for" index, the Journal's authored stage Tools, the recipe
 * editor's tab counts and the recipe browser row's Tool count.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();
Reflect.set(globalThis, 'game', globalThis.game ?? {});

const { Recipe } = await import('../src/models/Recipe.js');
const { InventoryListingBuilder } = await import('../src/ui/presenters/InventoryListingBuilder.js');
const { RunJournalBuilder } = await import('../src/ui/presenters/RunJournalBuilder.js');
const { recipeTabCounts } = await import('../src/ui/svelte/apps/manager/recipe/recipeTabCounts.js');
const { buildRecipeList } = await import('../src/ui/svelte/stores/adminRecipeRowProjection.js');

const TOOL_IDS = Object.freeze(['anvil', 'tongs', 'hammer', 'file', 'vise', 'saw']);
const SYSTEM = Object.freeze({
  id: 'sys',
  name: 'Forge',
  resolutionMode: 'routedByIngredients',
  tools: TOOL_IDS.map((id) => ({ id, name: id, componentId: `c-${id}` })),
});
const group = (id, ...toolIds) => ({ id, toolIds });

/** A recipe whose recipe, step and named set each hold one group beside nothing else. */
const STEPPED = Object.freeze({
  id: 'r-blade',
  name: 'Blade',
  craftingSystemId: 'sys',
  toolIds: [],
  toolAlternatives: [group('g-recipe', 'anvil', 'tongs')],
  steps: [
    {
      id: 's1',
      toolIds: [],
      toolAlternatives: [group('g-step', 'hammer', 'file')],
      ingredientSets: [
        { id: 'set', name: 'Forged', toolAlternatives: [group('g-set', 'vise', 'saw')] },
      ],
    },
  ],
});

describe('a Tool’s Required for index', () => {
  it('names the recipe for every alternative of a recipe, step or set group', () => {
    const builder = new InventoryListingBuilder();
    const { toolRequiredFor, componentRequiredFor } = builder._buildRecipeIndexes(SYSTEM, null, [
      STEPPED,
    ]);
    for (const id of TOOL_IDS) {
      assert.deepEqual(
        toolRequiredFor.get(id)?.map((entry) => entry.recipeId),
        [STEPPED.id],
        id
      );
      assert.ok(componentRequiredFor.has(`c-${id}`), `the linked component of ${id}`);
    }
  });
});

describe('the Journal’s authored stage Tools', () => {
  it('lists the single Tools and every alternative of the stage’s groups', () => {
    const builder = new RunJournalBuilder({
      getTool: (_systemId, id) => SYSTEM.tools.find((tool) => tool.id === id) ?? null,
    });
    const detail = builder._stepDetail({
      runStep: {},
      recipeStep: { toolIds: ['anvil'], toolAlternatives: [group('g', 'hammer', 'file')] },
      system: null,
      recipe: STEPPED,
    });
    assert.deepEqual(
      detail.tools.map((tool) => tool.id),
      ['anvil', 'hammer', 'file']
    );
  });
});

describe('the recipe editor’s Tools tab count', () => {
  it('counts each group as one requirement, in single-step and multi-step mode', () => {
    const single = { toolIds: ['anvil'], toolAlternatives: [group('g', 'hammer', 'file')] };
    assert.equal(recipeTabCounts(single, []).tools, 2);
    assert.equal(recipeTabCounts(STEPPED, STEPPED.steps).tools, 2, 'the recipe’s and the step’s');
  });
});

describe('the recipe browser row’s Tool count', () => {
  it('counts a single-step recipe’s group as one Tool beside its single Tool', () => {
    const recipe = new Recipe({
      id: 'r-ingot',
      name: 'Ingot',
      craftingSystemId: 'sys',
      toolIds: ['anvil'],
      toolAlternatives: [group('g', 'hammer', 'file')],
      ingredientSets: [{ id: 'set', ingredientGroups: [] }],
      resultGroups: [{ id: 'out', results: [] }],
    });
    const manager = { getRecipes: () => [recipe], canActivateRecipe: () => ({ valid: true }) };
    const system = { ...SYSTEM, resolutionMode: 'simple' };
    const [row] = buildRecipeList(null, manager, system, '').recipes;
    assert.equal(row.toolCount, 2);
  });

  it('counts a stepped recipe’s recipe-wide group once beside the step’s own Tools', () => {
    const recipe = new Recipe({
      ...STEPPED,
      toolIds: ['anvil'],
      steps: STEPPED.steps.map((step) => ({ ...step, ingredientSets: [] })),
    });
    const manager = { getRecipes: () => [recipe], canActivateRecipe: () => ({ valid: true }) };
    const [row] = buildRecipeList(null, manager, SYSTEM, '').recipes;
    assert.equal(row.toolCount, 3, 'the recipe’s Tool and group, and the step’s group');
  });
});
