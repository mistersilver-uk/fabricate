/**
 * All-of Tool alternatives (`allOf` on a Tool group): normalization and persistence, resolution
 * against the library, craft-time presence, usage and breakage, resume pairing and step views.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();
// A list formatter that names its list type, so a test reads which join a name took.
Reflect.set(globalThis, 'game', {
  user: { isGM: true, name: 'GM' },
  i18n: { getListFormatter: ({ type }) => ({ format: (names) => names.join(` ${type} `) }) },
});

const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { Recipe } = await import('../src/models/Recipe.js');
const {
  allToolIdsOf,
  normalizeToolAlternatives,
  toolAlternativeStandIn,
  toolStatesWithAlternatives,
} = await import('../src/models/toolAlternatives.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { CraftingEngine } = await import('../src/systems/CraftingEngine.js');
const { pairPlannedTools } = await import('../src/systems/plannedToolPairs.js');
const { buildStepRecipeView } = await import('../src/systems/stepRecipeView.js');

const LIBRARY = [
  { id: 'forge', name: 'Forge' },
  { id: 'anvil', name: 'Field Anvil' },
  { id: 'bellows', name: 'Hand Bellows' },
  { id: 'tongs', name: 'Tongs' },
];
const PAIR_GROUP = Object.freeze({
  id: 'heat',
  toolIds: ['forge'],
  allOf: [{ id: 'field', toolIds: ['anvil', 'bellows'] }],
});
const station = (...toolIds) => ({ systemId: 's1', toolIds, componentIds: [] });

describe('normalizeToolAlternatives with all-of entries', () => {
  it('keeps a plain group byte-identical and omits an empty allOf', () => {
    assert.deepEqual(normalizeToolAlternatives([{ id: 'g', toolIds: ['forge'], allOf: [] }]), [
      { id: 'g', toolIds: ['forge'] },
    ]);
  });

  it('folds a one-Tool entry into the group, drops a repeat, and mints unique ids', () => {
    const [group] = normalizeToolAlternatives([
      {
        id: 'g',
        toolIds: ['forge'],
        allOf: [
          { id: 'a', toolIds: [' anvil ', 'bellows', 'anvil'] },
          { id: 'b', toolIds: ['bellows', 'anvil'] },
          { id: 'a', toolIds: ['tongs', 'anvil'] },
          { id: 'c', toolIds: ['tongs'] },
          { id: 'd', toolIds: ['forge'] },
          { toolIds: [] },
        ],
      },
    ]);
    assert.deepEqual(group, {
      id: 'g',
      toolIds: ['forge', 'tongs'],
      allOf: [
        { id: 'a', toolIds: ['anvil', 'bellows'] },
        { id: 'tool-all-of-2', toolIds: ['tongs', 'anvil'] },
      ],
    });
  });

  it('keeps a group holding only all-of entries, and drops one holding nothing', () => {
    const groups = normalizeToolAlternatives([
      { id: 'g', allOf: [{ id: 'p', toolIds: ['anvil', 'bellows'] }] },
      { id: 'h', allOf: [{ id: 'p', toolIds: [] }] },
    ]);
    assert.deepEqual(groups, [
      { id: 'g', toolIds: [], allOf: [{ id: 'p', toolIds: ['anvil', 'bellows'] }] },
    ]);
  });

  it('round-trips through a recipe, a step and an ingredient set, sharing no array', () => {
    const recipe = new Recipe({
      id: 'r',
      name: 'R',
      toolAlternatives: [PAIR_GROUP],
      steps: [{ id: 's', toolAlternatives: [PAIR_GROUP] }],
      ingredientSets: [{ id: 'i', name: 'Set', toolAlternatives: [PAIR_GROUP] }],
    });
    const json = recipe.toJSON();
    for (const scope of [json, json.steps[0], json.ingredientSets[0]]) {
      assert.deepEqual(scope.toolAlternatives, [PAIR_GROUP]);
    }
    json.toolAlternatives[0].allOf[0].toolIds.push('tongs');
    assert.deepEqual(recipe.toolAlternatives[0].allOf[0].toolIds, ['anvil', 'bellows']);
    const reread = Recipe.fromJSON(JSON.parse(JSON.stringify(recipe.toJSON())));
    assert.deepEqual(reread.toJSON(), recipe.toJSON());
    const set = new IngredientSet({ id: 'i', toolAlternatives: [PAIR_GROUP] });
    assert.deepEqual(IngredientSet.fromJSON(set.toJSON()).toJSON(), set.toJSON());
  });

  it('names every Tool of an all-of entry among the scope’s Tools', () => {
    assert.deepEqual(allToolIdsOf({ toolIds: ['tongs'], toolAlternatives: [PAIR_GROUP] }), [
      'tongs',
      'forge',
      'anvil',
      'bellows',
    ]);
  });
});

describe('resolving an all-of alternative against the library', () => {
  it('names the pair with "and" inside the group’s "or"', () => {
    const stand = toolAlternativeStandIn(PAIR_GROUP, LIBRARY);
    assert.equal(stand.name, 'Forge disjunction Field Anvil conjunction Hand Bellows');
    assert.deepEqual(stand.alternatives[1].allOf, [LIBRARY[1], LIBRARY[2]]);
  });

  it('drops a pair missing one Tool, never narrowing it to the other', () => {
    const library = LIBRARY.filter((tool) => tool.id !== 'bellows');
    assert.equal(toolAlternativeStandIn(PAIR_GROUP, library), LIBRARY[0]);
    const onlyPair = { id: 'g', toolIds: [], allOf: PAIR_GROUP.allOf };
    assert.equal(toolAlternativeStandIn(onlyPair, library), null);
    const three = {
      id: 'g',
      toolIds: [],
      allOf: [{ id: 't', toolIds: ['anvil', 'tongs', 'bellows'] }],
    };
    assert.equal(toolAlternativeStandIn(three, library), null);
  });

  it('requires each Tool of a group’s lone pair alone', () => {
    const manager = new RecipeManager({ getCraftingSystem: () => ({ id: 's1', tools: LIBRARY }) });
    const recipe = {
      craftingSystemId: 's1',
      toolAlternatives: [{ id: 'g', toolIds: ['ghost'], allOf: PAIR_GROUP.allOf }],
    };
    assert.deepEqual(
      manager.getToolsForSet(recipe, null).map((tool) => tool.id),
      ['anvil', 'bellows']
    );
  });
});

describe('craft-time presence, usage and breakage', () => {
  const manager = new RecipeManager({ getCraftingSystem: () => ({ id: 's1', tools: LIBRARY }) });
  const recipe = { craftingSystemId: 's1', toolIds: ['tongs'], toolAlternatives: [PAIR_GROUP] };
  const tools = manager.getToolsForSet(recipe, null);
  const validate = (present) =>
    CraftingEngine.prototype._validateTools.call(
      { recipeManager: manager },
      [{ items: [] }],
      recipe,
      tools,
      station(...present)
    );

  it('holds the pair only when both of its Tools are present', async () => {
    assert.equal((await validate(['tongs', 'anvil'])).valid, false);
    const [, group] = manager.resolveToolStates(recipe, tools, [{ items: [] }], {
      presentTools: station('tongs', 'anvil'),
    });
    assert.deepEqual(
      group.alternatives.map((state) => state.available),
      [false, false]
    );
    assert.equal((await validate(['tongs', 'anvil', 'bellows'])).valid, true);
  });

  it('uses and breaks every Tool of the chosen pair, and none of the alternative not chosen', async () => {
    const result = await validate(['tongs', 'anvil', 'bellows']);
    assert.deepEqual(
      result.tools.map((entry) => entry.tool.id),
      ['tongs', 'anvil', 'bellows']
    );
    const forged = await validate(['tongs', 'forge', 'anvil', 'bellows']);
    assert.deepEqual(
      forged.tools.map((entry) => entry.tool.id),
      ['tongs', 'forge'],
      'the first held alternative in stored order serves alone'
    );
  });

  it('reads a pair needing repair only when every Tool it lacks does', () => {
    const [, group] = manager.resolveToolStates(recipe, tools, [{ items: [] }], {
      presentTools: station('tongs'),
    });
    const [, pair] = group.alternatives;
    assert.equal(pair.name, 'Field Anvil conjunction Hand Bellows');
    assert.deepEqual([pair.available, pair.needsRepair, pair.members.length], [false, false, 2]);
  });

  it('asks for repair only when repair alone would give the pair back', () => {
    const stand = toolAlternativeStandIn(PAIR_GROUP, LIBRARY);
    const build = (damaged, missing) => (concrete) =>
      concrete.map((tool) => ({
        toolId: tool.id,
        available: !damaged.includes(tool.id) && !missing.includes(tool.id),
        needsRepair: damaged.includes(tool.id),
      }));
    const pairOf = (damaged, missing = ['forge']) =>
      toolStatesWithAlternatives([stand], build(damaged, missing))[0].alternatives[1];
    assert.equal(pairOf(['anvil'], ['forge', 'bellows']).needsRepair, false, 'bellows is missing');
    assert.equal(pairOf(['anvil', 'bellows']).needsRepair, true);
    assert.equal(pairOf(['anvil']).needsRepair, true, 'the one Tool it lacks is damaged');
  });
});

describe('resume pairing', () => {
  const tool = (id) => ({ id });
  const bundle = { id: 'all-of:heat:field', allOf: [tool('anvil'), tool('bellows')] };
  const group = { id: 'alternatives:heat', alternatives: [tool('forge'), bundle] };
  const rm = {
    getToolsForSet: () => [group],
    toolMatchesItemByIdentity: (_recipe, candidate, owned) => owned.toolId === candidate.id,
  };
  const pair = (items) =>
    pairPlannedTools(rm, {}, {}, { items, applied: false }).map((entry) => [
      entry.tool.id,
      entry.item?.uuid ?? null,
    ]);

  it('pairs each planned Tool of a chosen pair with its own item', () => {
    const items = [
      { uuid: 'Item.b', toolId: 'bellows' },
      { uuid: 'Item.a', toolId: 'anvil' },
    ];
    assert.deepEqual(pair(items), [
      ['anvil', 'Item.a'],
      ['bellows', 'Item.b'],
    ]);
  });

  it('reads a pair Tool with no planned item as station-supplied', () => {
    assert.deepEqual(pair([{ uuid: 'Item.a', toolId: 'anvil' }]), [
      ['anvil', 'Item.a'],
      ['bellows', null],
    ]);
    assert.deepEqual(pair([{ uuid: 'Item.f', toolId: 'forge' }]), [['forge', 'Item.f']]);
  });

  it('reads a first-listed pair with neither Tool planned as station-supplied, both Tools', () => {
    const first = { id: 'alternatives:heat', alternatives: [bundle, tool('forge')] };
    const shape = pairPlannedTools({ ...rm, getToolsForSet: () => [first] }, {}, {}, { items: [] });
    assert.deepEqual(
      shape.map((entry) => [entry.tool.id, entry.virtual === true]),
      [
        ['anvil', true],
        ['bellows', true],
      ]
    );
  });

  it('gives a planned item to the requirement it served, not a pair it also fits', () => {
    const heat = {
      id: 'alternatives:g1',
      alternatives: [tool('anvil'), { id: 'b', allOf: [tool('forge'), tool('bellows')] }],
    };
    const manager = { ...rm, getToolsForSet: () => [heat, tool('forge')] };
    const pairs = pairPlannedTools(manager, {}, {}, { items: [{ uuid: 'fo', toolId: 'forge' }] });
    assert.deepEqual(
      pairs.map((entry) => [entry.tool.id, entry.item?.uuid ?? null]),
      [
        ['anvil', null],
        ['forge', 'fo'],
      ]
    );
  });
});

describe('the step view', () => {
  it('keeps a step group that differs from the recipe’s only in its all-of entries', () => {
    const plain = { id: 'tool-group-1', toolIds: ['forge'] };
    const view = buildStepRecipeView(
      { toolAlternatives: [plain] },
      { toolAlternatives: [plain, PAIR_GROUP, { ...PAIR_GROUP, id: 'tool-group-1' }] }
    );
    assert.equal(view.toolAlternatives.length, 3);
  });
});
