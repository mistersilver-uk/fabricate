import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildShoppingRequirement } from '../src/systems/recipeDisplayStates.js';
import {
  createShoppingRows,
  shoppingIngredientKey,
} from '../src/systems/shoppingIngredientRows.js';
import { aggregateShoppingList } from '../src/ui/svelte/util/shoppingListAggregator.js';

const NAMES = { 'e-fire': 'Fire', 'e-air': 'Air' };

const essenceGroup = ([essenceId, amount], index) => ({
  id: `g-${index}`,
  options: [{ match: { type: 'essence', essenceId, amount } }],
});

const deps = {
  features: () => ({ enableEssences: true, enableTags: true }),
  affordCurrency: () => () => true,
  currencyIssue: () => '',
  currencyUnits: () => [],
  essenceOptionResolver: () => () => ({}),
  essenceDefinition: (_recipe, id) => ({ name: NAMES[id] }),
  essenceName: (_recipe, id) => NAMES[id],
  matchesItem: () => false,
  accumulateEssences: () => ({ 'e-fire': 2 }),
  toolStates: () => [],
};

const essenceState = (need, have) => ({
  isEssence: true,
  essenceId: 'e-fire',
  name: 'Fire essence',
  description: `${need}x Fire essence`,
  need,
  have,
});

describe('essences on the shopping list', () => {
  it('adds one essence up within a set and takes the larger set', () => {
    const recipe = {
      id: 'r',
      craftingSystemId: 's',
      ingredientSets: [
        {
          id: 'set-1',
          ingredientGroups: [
            ['e-fire', 4],
            ['e-air', 1],
            ['e-fire', 6],
          ].map(essenceGroup),
        },
        { id: 'set-2', ingredientGroups: [['e-fire', 7]].map(essenceGroup) },
      ],
    };
    const { ingredientStates } = buildShoppingRequirement(recipe, deps, { items: [] });
    assert.deepEqual(
      ingredientStates.map(({ essenceId, need }) => ({ essenceId, need })),
      [
        { essenceId: 'e-fire', need: 10 },
        { essenceId: 'e-air', need: 1 },
      ]
    );
    assert.ok(
      ingredientStates.every((state) => !/\d/.test(state.name)),
      'a row is named without an amount'
    );
  });

  const asked = (amount) => ({ ingredientGroups: [essenceGroup(['e-fire', amount], 0)] });
  const bySet = (amount) => ({ essences: { 'e-fire': amount } });
  for (const [name, ingredientSets, need] of [
    ['takes the larger of two alternatives, the group first', [asked(5), bySet(5)], 5],
    ['takes the larger of two alternatives, the set first', [bySet(3), asked(8)], 8],
    ['takes the larger when the later set asks for more', [asked(4), bySet(9)], 9],
    ['keeps the larger when the later set asks for less', [asked(9), bySet(4)], 9],
    ['keeps the larger when the later group asks for less', [bySet(9), asked(4)], 9],
    ['adds the two up inside one set', [{ ...asked(5), ...bySet(3) }], 8],
  ]) {
    it(`asked for by a group and by a set: ${name}`, () => {
      const manager = {
        getRecipe: (id) => ({ id, name: id, ingredientSets }),
        evaluateShoppingRequirement: (_actors, recipe) =>
          buildShoppingRequirement(recipe, deps, { items: [] }),
      };
      const queue = [{ recipeId: 'r', quantity: 1 }];
      const result = aggregateShoppingList(queue, manager, [{ id: 'a' }]);
      assert.deepEqual(
        [...result.ingredients, ...result.essences].map(({ totalNeed }) => totalNeed),
        [need]
      );
    });
  }

  it('keeps two essences that share a name as two rows with their own keys', () => {
    const twin = { ...essenceState(4, 0), essenceId: 'e-other-fire' };
    const manager = {
      getRecipe: (id) => ({ id, name: id }),
      evaluateShoppingRequirement: () => ({ ingredientStates: [essenceState(4, 0), twin] }),
    };
    const queue = [{ recipeId: 'r', quantity: 1 }];
    const { essences } = aggregateShoppingList(queue, manager, [{ id: 'a' }]);
    assert.equal(new Set(essences.map((row) => row.key)).size, 2);
  });

  it('keeps an essence with no id as its own row', () => {
    const loose = { isEssence: true, description: '2x Fire', need: 2 };
    assert.equal(shoppingIngredientKey(loose), 'essence:2x Fire');
    assert.equal(shoppingIngredientKey({ ...loose, essenceId: 'e-fire' }), 'essence:e-fire');
    const rows = createShoppingRows(String);
    rows.addSet([loose, { ...loose, description: '3x Fire' }], []);
    assert.equal(rows.ingredients().length, 2);
  });

  it('judges one essence once over the queue, however each recipe asks for it', () => {
    const evaluations = {
      r1: { ingredientStates: [essenceState(60, 46)] },
      r2: { ingredientStates: [essenceState(4, 46)] },
      r3: { essenceStates: [{ type: 'e-fire', name: 'Fire', need: 3, have: 46 }] },
    };
    const manager = {
      getRecipe: (id) => ({ id, name: id }),
      evaluateShoppingRequirement: (_actors, recipe) => evaluations[recipe.id],
    };
    const queue = [
      { recipeId: 'r1', quantity: 1 },
      { recipeId: 'r2', quantity: 2 },
      { recipeId: 'r3', quantity: 1 },
    ];
    const result = aggregateShoppingList(queue, manager, [{ id: 'a' }]);
    assert.equal(result.ingredients.length, 0);
    assert.deepEqual(
      result.essences.map(({ totalNeed, have, missing }) => ({ totalNeed, have, missing })),
      [{ totalNeed: 71, have: 46, missing: 25 }]
    );
  });
});
