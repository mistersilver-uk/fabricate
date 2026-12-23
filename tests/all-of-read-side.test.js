/**
 * The read side of an All-of Alternative: the display states, option choices, missing report,
 * pick-for-me coverage and the shared label, over a real resolved selection.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from './helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
  game: { user: { isGM: true }, fabricate: null },
});

const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { buildIngredientChoices, buildIngredientStates, buildShoppingRequirement } =
  await import('../src/systems/recipeDisplayStates.js');
const { missingIngredientEntry } = await import('../src/systems/recipeAllOfDisplay.js');
const { allOfName, allOfSpokenName } = await import('../src/ui/presenters/allOfLabel.js');
const { buildConsumptionPlan, buildRequirementSlots, suggestChoiceOverrides } =
  await import('../src/ui/svelte/util/requirementSlots.js');

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n?.());

const NAMES = { oak: 'Oak Haft', leather: 'Leather Strip', bone: 'Bone Grip' };
const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const stack = (componentId, quantity = 1) => ({
  uuid: `${componentId}-stack`,
  id: `${componentId}-stack`,
  componentId,
  name: NAMES[componentId],
  system: { quantity },
});

const matchesItem = (_recipe, option, item) => option.match?.componentId === item.componentId;
const deps = {
  matchesItem,
  componentName: (_recipe, id) => NAMES[id] ?? id,
  componentImg: () => null,
  essenceDefinition: () => null,
  essenceName: () => '',
  currencyUnits: () => [],
};

const set = (extraOptions = []) =>
  IngredientSet.fromJSON({
    ingredientGroups: [
      {
        id: 'g1',
        options: [
          { allOf: [component('oak'), component('leather')] },
          component('bone'),
          ...extraOptions,
        ],
      },
    ],
  });

/** Everything the rail reads for `items`, resolved the way the manager resolves a set. */
function evaluate(items, optionOverrides = {}, extraOptions = []) {
  const ingredientSet = set(extraOptions);
  const selection = ingredientSet.resolveIngredientSelection(
    items,
    (option, item) => matchesItem(null, option, item),
    { optionOverrides }
  );
  const [state] = buildIngredientStates(null, deps, ingredientSet, selection, items);
  const choices = buildIngredientChoices(
    null,
    deps,
    ingredientSet,
    selection,
    items,
    optionOverrides
  );
  return {
    ingredientSet,
    selection,
    state,
    choices,
    craftability: { ingredientStates: [state], ingredientChoices: choices },
  };
}

const joined = (...names) =>
  names.reduce((left, right) => localized('FABRICATE.Labels.AllOfJoin', { left, right }));

describe('the All-of label', () => {
  it('joins part names through the join key, and speaks them through the "and" key', () => {
    assert.equal(allOfName(['A', 'B', 'C']), joined('A', 'B', 'C'));
    assert.equal(allOfName([]), '');
    assert.equal(allOfName(['Solo']), 'Solo');
    assert.equal(
      allOfSpokenName(['A', 'B']),
      localized('FABRICATE.Labels.AllOfJoinSpoken', { left: 'A', right: 'B' })
    );
  });
});

describe('an All-of option in the display states', () => {
  it('reads a held bundle as one met tile counting its parts', () => {
    const { state, selection } = evaluate([stack('oak'), stack('leather')]);

    assert.equal(selection.success, true);
    assert.equal(state.isAllOf, true);
    assert.equal(state.satisfied, true);
    assert.deepEqual([state.have, state.need], [2, 2]);
    assert.deepEqual(
      state.parts.map((part) => [part.name, part.satisfied]),
      [
        [NAMES.oak, true],
        [NAMES.leather, true],
      ]
    );
    assert.equal(state.name, joined(NAMES.oak, NAMES.leather));
  });

  it('reads a bundle short a part as short, counting the parts met', () => {
    const { state, selection } = evaluate([stack('oak')], { g1: { optionIndex: 0 } });

    assert.equal(selection.success, false);
    assert.equal(state.satisfied, false);
    assert.deepEqual([state.have, state.need], [1, 2]);
    assert.deepEqual(
      state.parts.map((part) => part.satisfied),
      [true, false]
    );
  });

  it('gives the option choice its parts and keeps a short override selected by its index', () => {
    const { choices } = evaluate([stack('oak'), stack('bone')], { g1: { optionIndex: 0 } });
    const [choice] = choices;
    const [bundle, bone] = choice.options;

    assert.equal(choice.selectedOptionIndex, 0);
    assert.equal(bundle.isAllOf, true);
    assert.equal(bundle.satisfied, false);
    assert.equal(bundle.parts.length, 2);
    assert.equal(bone.satisfied, true);
    assert.equal(
      choices.some((entry) => entry.kind === 'stack'),
      false
    );
  });
});

describe('the missing report of an All-of option', () => {
  it('names the first short part with its own have and need', () => {
    const { selection } = evaluate([stack('oak')], { g1: { optionIndex: 0 } });
    const entry = missingIngredientEntry(selection.missingGroups[0]);

    assert.equal(entry.ingredient.match.componentId, 'leather');
    assert.deepEqual([entry.have, entry.need], [0, 1]);
  });

  it('passes a plain option through unchanged', () => {
    const missing = { ingredient: component('bone'), have: 0, need: 2 };
    assert.deepEqual(missingIngredientEntry(missing), {
      ingredient: missing.ingredient,
      have: 0,
      need: 2,
    });
  });
});

describe('Pick for me over an All-of option', () => {
  // A tag option keeps the group off the Choose one band, whose pick Pick for me leaves alone.
  const tagOption = { quantity: 1, match: { type: 'tags', tags: ['unheld'] } };
  const suggested = (items) =>
    suggestChoiceOverrides(evaluate(items, {}, [tagOption]).craftability).g1.optionIndex;

  it('prefers the option that is satisfied, then the one with most parts met', () => {
    assert.equal(suggested([stack('oak'), stack('leather')]), 0);
    assert.equal(suggested([stack('bone')]), 1);
    assert.equal(suggested([stack('oak')]), 0);
  });

  it('leaves a group drawn as a band on its current pick', () => {
    const { craftability } = evaluate([stack('bone')]);
    assert.equal(craftability.ingredientChoices[0].band, true);
    assert.equal(suggestChoiceOverrides(craftability).g1, undefined);
  });
});

describe('the requirement slot of an All-of option', () => {
  it('carries the parts, their count and a short state while any part is short', () => {
    const { craftability } = evaluate([stack('oak')], { g1: { optionIndex: 0 } });
    const [slot] = buildRequirementSlots(craftability, { chosenGroupIds: ['g1'] });

    assert.equal(slot.isAllOf, true);
    assert.equal(slot.state, 'short');
    assert.deepEqual([slot.have, slot.need, slot.parts.length], [1, 2, 2]);
    assert.equal(slot.name, joined(NAMES.oak, NAMES.leather));
  });
});

describe('the consumption plan of an All-of option', () => {
  it('states one row per part, each with its own need, holding and verdict', () => {
    const { craftability } = evaluate([stack('oak')], { g1: { optionIndex: 0 } });
    const { rows } = buildConsumptionPlan(craftability, { chosenGroupIds: ['g1'] });

    assert.deepEqual(
      rows.map((row) => [row.name, row.quantity, row.owned, row.sufficient]),
      [
        [NAMES.oak, 1, 1, true],
        [NAMES.leather, 1, 0, false],
      ]
    );
    assert.equal(new Set(rows.map((row) => row.key)).size, rows.length, 'each row keys apart');
  });
});

describe('the shopping list of an All-of option', () => {
  it('buys the chosen All-of as its parts, each keyed by its own component', () => {
    const shoppingDeps = {
      ...deps,
      features: () => ({}),
      affordCurrency: () => () => true,
      currencyIssue: () => '',
      essenceOptionResolver: () => null,
      toolStates: () => [],
    };
    const ingredientSets = [set()];
    const actor = { items: [stack('oak'), stack('leather')] };
    const { ingredientStates } = buildShoppingRequirement({ ingredientSets }, shoppingDeps, [
      actor,
    ]);

    assert.deepEqual(
      ingredientStates.map((state) => [state.componentId, state.need, state.satisfied]),
      [
        ['oak', 1, true],
        ['leather', 1, true],
      ]
    );
    assert.ok(
      ingredientStates.every((state) => !state.isAllOf),
      'no joined bundle row is bought'
    );
  });
});

describe('the RecipeManager refusal of a short All-of override', () => {
  it("names the short part, with that part's own have and need", () => {
    const itemOption = (itemUuid) => ({ itemUuid, quantity: 1 });
    const recipe = new Recipe({
      name: 'Wrap a Hafted Axe',
      ingredientSets: [
        {
          ingredientGroups: [
            {
              id: 'g1',
              options: [
                { allOf: [itemOption('Item.oak'), itemOption('Item.leather')] },
                itemOption('Item.bone'),
              ],
            },
          ],
        },
      ],
      resultGroups: [{ id: 'rg-1', results: [] }],
    });
    const oak = { uuid: 'Item.oak', id: 'Item.oak', system: { quantity: 1 }, getFlag: () => null };
    const result = new RecipeManager().evaluateCraftability([{ items: [oak] }], recipe, {
      optionOverrides: { g1: { optionIndex: 0 } },
    });
    const [missing] = result.missing.ingredients;

    assert.equal(result.canCraft, false);
    assert.equal(missing.ingredient.itemUuid, 'Item.leather');
    assert.deepEqual([missing.have, missing.need], [0, 1]);
  });
});
