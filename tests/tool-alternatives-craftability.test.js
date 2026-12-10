/** An any-one-of Tool group through `evaluateCraftability`: which alternatives the crafter holds. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { byCodePoint } from './helpers/codePointOrder.js';
import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();
Reflect.set(globalThis, 'game', { user: { isGM: true }, fabricate: null });
Reflect.set(globalThis, 'ui', { notifications: { info() {}, warn() {}, error() {} } });

const { Recipe } = await import('../src/models/Recipe.js');
const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');

const item = (name) => ({ name, getFlag: () => undefined });
const actor = (items) => ({ items, getRollData: () => ({}) });

function install() {
  const system = {
    id: 'sys-1',
    components: [
      { id: 'c-iron', name: 'Iron' },
      { id: 'c-axe', name: 'Axe' },
      { id: 'c-saw', name: 'Saw' },
      { id: 'c-vise', name: 'Vise' },
    ],
    tools: [
      { id: 'tool-axe', componentId: 'c-axe' },
      { id: 'tool-saw', componentId: 'c-saw' },
      { id: 'tool-vise', componentId: 'c-vise' },
    ],
    characterPrerequisites: [],
    resolutionMode: 'simple',
    features: {},
  };
  globalThis.game.fabricate = { getCraftingSystemManager: () => ({ getSystem: () => system }) };
}

const recipe = () =>
  new Recipe({
    craftingSystemId: 'sys-1',
    toolIds: ['tool-vise'],
    toolAlternatives: [{ id: 'cut', toolIds: ['tool-axe', 'tool-saw'] }],
    ingredientSets: [
      new IngredientSet({
        id: 'set-1',
        name: 'Route',
        ingredientGroups: [
          { id: 'g1', name: 'G1', options: [{ componentId: 'c-iron', quantity: 1 }] },
        ],
      }),
    ],
    resultGroups: [
      { id: 'rg', name: 'Out', results: [{ id: 'r', componentId: 'c-bar', quantity: 1 }] },
    ],
  });

const group = (result) => result.toolStates.find((state) => state.alternatives);
/** Whether `name` names each of the group's alternatives, the Axe and the Saw. */
const namesBoth = (name) => ['Axe', 'Saw'].every((alternative) => name.includes(alternative));

test('holding any one alternative satisfies the group, and the states say which', () => {
  install();
  const result = new RecipeManager().evaluateCraftability(
    [actor([item('Iron'), item('Vise'), item('Saw')])],
    recipe()
  );
  assert.equal(result.canCraft, true);
  assert.deepEqual(result.missing.tools, []);
  const states = group(result);
  assert.equal(states.available, true);
  assert.ok(namesBoth(states.name), states.name);
  assert.deepEqual(
    states.alternatives.map((alternative) => [alternative.name, alternative.available]),
    [
      ['Axe', false],
      ['Saw', true],
    ]
  );
});

test('holding none of the alternatives blocks the craft and names the group', () => {
  install();
  const result = new RecipeManager().evaluateCraftability(
    [actor([item('Iron'), item('Vise')])],
    recipe()
  );
  assert.equal(result.canCraft, false);
  assert.equal(group(result).available, false);
  assert.deepEqual(
    result.missing.tools.map((tool) => tool.name),
    [group(result).name]
  );
  assert.ok(namesBoth(group(result).name), group(result).name);
});

test('a single Tool beside the group is still required', () => {
  install();
  const result = new RecipeManager().evaluateCraftability(
    [actor([item('Iron'), item('Axe')])],
    recipe()
  );
  assert.equal(result.canCraft, false);
  assert.equal(group(result).available, true);
});

test('the shopping requirement lists every alternative of a group, as it lists every option', () => {
  install();
  const result = new RecipeManager().evaluateShoppingRequirement(
    [actor([item('Iron'), item('Vise'), item('Saw')])],
    recipe()
  );
  assert.deepEqual(
    result.toolStates
      .map((tool) => [tool.name, tool.available])
      .toSorted(([left], [right]) => byCodePoint(left, right)),
    [
      ['Axe', false],
      ['Saw', true],
      ['Vise', true],
    ]
  );
});
