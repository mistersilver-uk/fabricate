/** Any-one-of Tool groups: normalization, the stand-in a group resolves to, and which alternative serves. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();
Reflect.set(globalThis, 'game', { user: { isGM: true, name: 'GM' } });

const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { Recipe } = await import('../src/models/Recipe.js');
const {
  allToolIdsOf,
  normalizeToolAlternatives,
  toolAlternativeStandIn,
  toolStatesWithAlternatives,
} = await import('../src/models/toolAlternatives.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { buildStepRecipeView } = await import('../src/systems/stepRecipeView.js');

const LIBRARY = [
  { id: 'hammer', name: 'Smith’s hammer' },
  { id: 'tongs', name: 'Tongs' },
  { id: 'bellows', name: 'Bellows' },
];

describe('normalizeToolAlternatives', () => {
  it('trims and dedupes each group, drops an empty one, and mints unique ids', () => {
    const groups = normalizeToolAlternatives([
      { id: 'a', toolIds: [' hammer ', 'hammer', '', 'tongs'] },
      { id: 'a', toolIds: ['bellows'] },
      { toolIds: [] },
      { toolIds: ['tongs'] },
      'nope',
    ]);
    assert.deepEqual(groups, [
      { id: 'a', toolIds: ['hammer', 'tongs'] },
      { id: 'tool-group-2', toolIds: ['bellows'] },
      { id: 'tool-group-3', toolIds: ['tongs'] },
    ]);
    assert.deepEqual(normalizeToolAlternatives(undefined), []);
  });

  it('round-trips through a recipe, a step and an ingredient set, and is omitted while empty', () => {
    const group = { id: 'g', toolIds: ['hammer', 'tongs'] };
    const recipe = new Recipe({
      id: 'r',
      name: 'R',
      toolAlternatives: [group],
      steps: [{ id: 's', toolAlternatives: [group] }],
      ingredientSets: [{ id: 'i', name: 'Set', toolAlternatives: [group] }],
    });
    const json = recipe.toJSON();
    assert.deepEqual(json.toolAlternatives, [group]);
    assert.deepEqual(json.steps[0].toolAlternatives, [group]);
    assert.deepEqual(json.ingredientSets[0].toolAlternatives, [group]);
    assert.ok(!('toolAlternatives' in new Recipe({ id: 'p', name: 'P' }).toJSON()));
    assert.ok(!('toolAlternatives' in new IngredientSet({ id: 'i' }).toJSON()));
    assert.deepEqual(allToolIdsOf({ toolIds: ['bellows'], toolAlternatives: [group] }), [
      'bellows',
      'hammer',
      'tongs',
    ]);
  });
});

describe('toolAlternativeStandIn', () => {
  it('is the lone Tool for one resolved alternative, nothing for none, else a named stand-in', () => {
    assert.equal(
      toolAlternativeStandIn({ id: 'g', toolIds: ['hammer', 'ghost'] }, LIBRARY),
      LIBRARY[0]
    );
    assert.equal(toolAlternativeStandIn({ id: 'g', toolIds: ['ghost'] }, LIBRARY), null);
    const stand = toolAlternativeStandIn({ id: 'g', toolIds: ['hammer', 'tongs'] }, LIBRARY);
    assert.equal(stand.name, 'Smith’s hammer or Tongs');
    assert.deepEqual(stand.alternatives, [LIBRARY[0], LIBRARY[1]]);
  });

  it('joins the names through the world’s disjunction list formatter, not a fixed word', () => {
    const calls = [];
    const world = globalThis.game;
    Reflect.set(globalThis, 'game', {
      ...world,
      i18n: {
        getListFormatter: (options) => {
          calls.push(options);
          return { format: (names) => names.join(' / ') };
        },
      },
    });
    try {
      const stand = toolAlternativeStandIn(
        { id: 'g', toolIds: ['hammer', 'tongs', 'bellows'] },
        LIBRARY
      );
      assert.equal(stand.name, 'Smith’s hammer / Tongs / Bellows');
      assert.equal(stand.label, stand.name);
      assert.deepEqual(calls, [{ style: 'long', type: 'disjunction' }]);
    } finally {
      Reflect.set(globalThis, 'game', world);
    }
  });

  it('takes a caller’s joiner in place of the locale’s', () => {
    const stand = toolAlternativeStandIn({ id: 'g', toolIds: ['hammer', 'tongs'] }, LIBRARY, {
      joinNames: (names) => names.join(' | '),
    });
    assert.equal(stand.name, 'Smith’s hammer | Tongs');
  });
});

describe('toolStatesWithAlternatives', () => {
  const stand = toolAlternativeStandIn({ id: 'g', toolIds: ['hammer', 'tongs'] }, LIBRARY);
  const build = (available) => (concrete) =>
    concrete.map((tool) => ({ name: tool.name, available: available.includes(tool.id) }));

  it('serves a group by its first available alternative, else its first', () => {
    const [held] = toolStatesWithAlternatives([stand], build(['tongs']));
    assert.deepEqual([held.available, held.alternatives.length], [true, 2]);
    assert.equal(held.name, stand.name);
    const [none] = toolStatesWithAlternatives([stand], build([]));
    assert.equal(none.available, false);
  });

  it('keeps single Tools positional beside a group', () => {
    const states = toolStatesWithAlternatives([LIBRARY[2], stand], build(['bellows', 'hammer']));
    assert.deepEqual(
      states.map((state) => [state.name, state.available]),
      [
        ['Bellows', true],
        [stand.name, true],
      ]
    );
  });
});

describe('RecipeManager', () => {
  const system = { id: 's1', tools: LIBRARY };
  const manager = new RecipeManager({ getCraftingSystem: () => system });
  const recipe = {
    craftingSystemId: 's1',
    toolIds: ['bellows'],
    toolAlternatives: [{ id: 'g', toolIds: ['hammer', 'tongs'] }],
  };

  it('lists each single Tool, then a stand-in for each group', () => {
    const tools = manager.getToolsForSet(recipe, null);
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ['Bellows', 'Smith’s hammer or Tongs']
    );
  });

  it('unions a step’s groups with the recipe’s in the step view', () => {
    const view = buildStepRecipeView(recipe, {
      toolAlternatives: [{ id: 'h', toolIds: ['tongs', 'bellows'] }],
    });
    assert.deepEqual(
      view.toolAlternatives.map((group) => group.id),
      ['g', 'h']
    );
  });

  it('requires a single-step recipe’s group once, though its implicit step carries it too', () => {
    const model = new Recipe({
      id: 'r',
      name: 'R',
      craftingSystemId: 's1',
      toolAlternatives: [{ id: 'tool-group-1', toolIds: ['hammer', 'tongs'] }],
    });
    const view = buildStepRecipeView(model, model.getExecutionSteps()[0]);
    assert.deepEqual(view.toolAlternatives, [{ id: 'tool-group-1', toolIds: ['hammer', 'tongs'] }]);
    const tools = manager.getToolsForSet(view, null);
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ['Smith’s hammer or Tongs'],
      'one stand-in'
    );
    const states = manager.resolveToolStates(view, tools, [{ items: [] }], {
      presentTools: { systemId: 's1', toolIds: ['tongs'], componentIds: [] },
    });
    assert.equal(states.length, 1, 'so usage and breakage reach the held Tool once');
  });

  it('keeps a step’s group that shares a minted id with the recipe’s but names other Tools', () => {
    const view = buildStepRecipeView(
      { toolAlternatives: [{ id: 'tool-group-1', toolIds: ['hammer', 'tongs'] }] },
      { toolAlternatives: [{ id: 'tool-group-1', toolIds: ['bellows', 'tongs'] }] }
    );
    assert.equal(view.toolAlternatives.length, 2);
  });

  it('is satisfied by any one alternative the station supplies, and breaks that one', () => {
    const tools = manager.getToolsForSet(recipe, null);
    const present = { systemId: 's1', toolIds: ['tongs', 'bellows'], componentIds: [] };
    const states = manager.resolveToolStates(recipe, tools, [{ items: [] }], {
      presentTools: present,
    });
    assert.deepEqual(
      states.map((state) => state.available),
      [true, true]
    );
    assert.equal(states[1].contributionInput.tool.id, 'tongs', 'the alternative that served');
    const absent = manager.resolveToolStates(recipe, tools, [{ items: [] }], {
      presentTools: { systemId: 's1', toolIds: ['bellows'], componentIds: [] },
    });
    assert.deepEqual(
      absent.map((state) => state.available),
      [true, false]
    );
  });
});
