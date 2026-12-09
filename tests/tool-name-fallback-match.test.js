/** The name fallback that matches an owned item to a Tool or Component when no durable link holds. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

// RecipeManager reads its system manager through `game.fabricate` unless one is passed in.
Object.assign(globalThis, { game: { user: { isGM: true }, fabricate: null } });

const { matchNameKey } = await import('../src/utils/definitionIndex.js');
const { matchComponentByName, findComponentByNameSilently } =
  await import('../src/utils/componentNameMatch.js');
const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');

const STRAIGHT = "Smith's hammer";
const CURLY = 'Smith’s hammer';

describe('matchNameKey', () => {
  it('reads one name for every spelling of the same words', () => {
    const key = matchNameKey(STRAIGHT);
    for (const spelling of [
      CURLY,
      "SMITH'S HAMMER",
      "  Smith's   hammer ",
      "Smith's hammer",
      'Smithʼs hammer',
      'Smith`s hammer',
    ]) {
      assert.equal(matchNameKey(spelling), key, JSON.stringify(spelling));
    }
  });

  it('keeps different words apart', () => {
    assert.notEqual(matchNameKey(STRAIGHT), matchNameKey("Smith's tools"));
    assert.notEqual(matchNameKey('Iron-ingot'), matchNameKey('Iron ingot'));
    assert.equal(matchNameKey('Iron–ingot'), matchNameKey('Iron-ingot'));
    assert.equal(matchNameKey(null), '');
  });
});

describe('the name fallback', () => {
  it('folds typography only when the Tool fallback asks, still refusing a blank name', () => {
    const fold = { fold: true };
    assert.ok(matchComponentByName({ name: STRAIGHT }, { name: CURLY }, fold));
    assert.ok(!matchComponentByName({ name: '' }, { name: CURLY }, fold));
    assert.ok(!matchComponentByName({ name: STRAIGHT }, { name: "Smith's tools" }, fold));
    assert.ok(
      !matchComponentByName(
        { name: STRAIGHT },
        { name: CURLY },
        { caseSensitive: true, fold: true }
      ),
      'a case-sensitive caller still compares exactly'
    );
    assert.ok(
      !matchComponentByName({ name: STRAIGHT }, { name: CURLY }),
      'a Component or ingredient name compares by case alone'
    );
    assert.ok(matchComponentByName({ name: 'iron INGOT' }, { name: 'Iron ingot' }));
  });

  it('finds a component in a list by case alone, as ingredient matching always has', () => {
    const hammer = { id: 'hammer', name: CURLY };
    const list = [{ id: 'anvil', name: 'Anvil' }, hammer];
    assert.equal(findComponentByNameSilently({ name: STRAIGHT }, list), null);
    assert.equal(findComponentByNameSilently({ name: CURLY.toUpperCase() }, list), hammer);
  });
});

describe('a held Tool whose item name differs only by typography', () => {
  /** A system whose one Tool carries no source link, so only the name can match. */
  function fixture(toolName) {
    const system = {
      id: 'sys-1',
      components: [{ id: 'c-hammer', name: toolName }],
      tools: [{ id: 'hammer', componentId: 'c-hammer', name: toolName }],
      characterPrerequisites: [],
      resolutionMode: 'simple',
      features: {},
    };
    const manager = new RecipeManager({
      getCraftingSystem: () => system,
      getCraftingSystemManager: () => ({ getSystem: () => system }),
    });
    const recipe = new Recipe({
      id: 'r',
      craftingSystemId: system.id,
      toolIds: ['hammer'],
      ingredientSets: [new IngredientSet({ id: 's', ingredientGroups: [] })],
      resultGroups: [
        { id: 'rg', name: 'Out', results: [{ id: 'x', componentId: 'c', quantity: 1 }] },
      ],
    });
    const tools = manager.getToolsForSet(recipe, recipe.ingredientSets[0]);
    return { manager, recipe, tools };
  }
  const holding = (name) => ({
    id: 'krusk',
    getRollData: () => ({}),
    items: [
      {
        id: 'i',
        name,
        type: 'loot',
        uuid: 'Actor.krusk.Item.i',
        flags: {},
        getFlag: () => undefined,
      },
    ],
  });

  for (const [label, toolName, itemName] of [
    ['a straight apostrophe on the item', CURLY, STRAIGHT],
    ['a curly apostrophe on the item', STRAIGHT, CURLY],
    ['a doubled space on the item', STRAIGHT, "Smith's  hammer"],
    ['a different case on the item', STRAIGHT, "SMITH'S HAMMER"],
  ]) {
    it(`is available with ${label}`, () => {
      const { manager, recipe, tools } = fixture(toolName);
      const [state] = manager.resolveToolStates(recipe, tools, [holding(itemName)]);
      assert.equal(state.available, true);
    });
  }

  it('stays missing when the held item is a different tool', () => {
    const { manager, recipe, tools } = fixture(CURLY);
    const [state] = manager.resolveToolStates(recipe, tools, [holding("Smith's tools")]);
    assert.equal(state.available, false);
  });
});

describe('a held Tool matched by the identity stamped on the item before any name', () => {
  const COMPONENT_ID = 'VQtgq0FMSMZ9mTfQ';

  /** A Tool linked to a library Component, carrying no source reference of its own. */
  function fixture() {
    const system = {
      id: 'sys-1',
      components: [{ id: COMPONENT_ID, name: 'Smith’s hammer' }],
      tools: [{ id: 'hammer', componentId: COMPONENT_ID, name: 'Smith’s hammer' }],
      characterPrerequisites: [],
      resolutionMode: 'simple',
      features: {},
    };
    const manager = new RecipeManager({
      getCraftingSystem: () => system,
      getCraftingSystemManager: () => ({ getSystem: () => system }),
    });
    const recipe = new Recipe({
      id: 'r',
      craftingSystemId: system.id,
      toolIds: ['hammer'],
      ingredientSets: [new IngredientSet({ id: 's', ingredientGroups: [] })],
      resultGroups: [
        { id: 'rg', name: 'Out', results: [{ id: 'x', componentId: 'c', quantity: 1 }] },
      ],
    });
    return { manager, recipe, tools: manager.getToolsForSet(recipe, recipe.ingredientSets[0]) };
  }

  /** An owned item read as Foundry reads flags: `flags.fabricate.fabricate.roles.<system>`. */
  const stamped = (name, roles) => ({
    id: 'i',
    name,
    type: 'loot',
    uuid: 'Actor.krusk.Item.i',
    flags: { fabricate: { fabricate: { roles } } },
    getFlag: (scope, key) =>
      scope === 'fabricate' ? { 'fabricate.roles': roles }[key] : undefined,
  });
  const held = (item) => ({ id: 'krusk', getRollData: () => ({}), items: [item] });
  const available = ({ manager, recipe, tools }, item) =>
    manager.resolveToolStates(recipe, tools, [held(item)])[0].available;

  it('is available by the stamped Component, whatever the item is called', () => {
    const item = stamped('Hammer (Krusk)', { 'sys-1': { componentId: COMPONENT_ID } });
    assert.equal(available(fixture(), item), true);
  });

  it('is available by the linked Component’s source link, whatever the item is called', () => {
    const { manager, recipe, tools } = fixture();
    manager.getCraftingSystem('sys-1').components[0].registeredItemUuid = 'Item.world1';
    const item = { ...stamped('Hammer (Krusk)', {}), _stats: { duplicateSource: 'Item.world1' } };
    assert.equal(available({ manager, recipe, tools }, item), true);
  });

  it('ignores a stamp made for another crafting system', () => {
    const item = stamped('Hammer (Krusk)', { 'sys-2': { componentId: COMPONENT_ID } });
    assert.equal(available(fixture(), item), false);
  });
});

describe('a name that must not override what the item is stamped as', () => {
  /** Two Tools (one linked to a Component) and a second Component, all in one system. */
  function fixture() {
    const system = {
      id: 'sys-1',
      components: [
        { id: 'c-hammer', name: 'Smith’s hammer' },
        { id: 'c-other', name: 'Sledge' },
      ],
      tools: [
        { id: 'hammer', componentId: 'c-hammer', name: 'Smith’s hammer' },
        { id: 'anvil', componentId: null, name: 'Anvil' },
        { id: 'plain', componentId: null, name: 'Mallet' },
      ],
      characterPrerequisites: [],
      resolutionMode: 'simple',
      features: {},
    };
    const manager = new RecipeManager({
      getCraftingSystem: () => system,
      getCraftingSystemManager: () => ({ getSystem: () => system }),
    });
    const recipe = (toolId) =>
      new Recipe({
        id: 'r',
        craftingSystemId: system.id,
        toolIds: [toolId],
        ingredientSets: [new IngredientSet({ id: 's', ingredientGroups: [] })],
        resultGroups: [
          { id: 'rg', name: 'Out', results: [{ id: 'x', componentId: 'c', quantity: 1 }] },
        ],
      });
    return { manager, recipe };
  }
  const stamped = (name, roles) => ({
    id: 'i',
    name,
    type: 'loot',
    uuid: 'Actor.krusk.Item.i',
    flags: { fabricate: { fabricate: { roles } } },
    getFlag: (scope, key) =>
      scope === 'fabricate' ? { 'fabricate.roles': roles }[key] : undefined,
  });
  function available(toolId, item) {
    const { manager, recipe } = fixture();
    const built = recipe(toolId);
    const tools = manager.getToolsForSet(built, built.ingredientSets[0]);
    const actor = { id: 'krusk', getRollData: () => ({}), items: [item] };
    return manager.resolveToolStates(built, tools, [actor])[0].available;
  }

  it('refuses a name match for an item stamped as a different live Component', () => {
    const item = stamped('Smith’s hammer', { 'sys-1': { componentId: 'c-other' } });
    assert.equal(available('hammer', item), false);
  });

  it('refuses a name match for an item stamped as a different live Tool', () => {
    const item = stamped('Mallet', { 'sys-1': { toolId: 'anvil' } });
    assert.equal(available('plain', item), false);
  });

  it('refuses a Component-stamped item for a Tool with no Component link, whatever its name', () => {
    const item = stamped('Mallet', { 'sys-1': { componentId: 'c-other' } });
    assert.equal(available('plain', item), false);
  });

  it('still accepts the name when the stamp resolves to nothing', () => {
    const item = stamped('Smith’s hammer', { 'sys-1': { componentId: 'deleted-component' } });
    assert.equal(available('hammer', item), true);
    const tool = stamped('Mallet', { 'sys-1': { toolId: 'deleted-tool' } });
    assert.equal(available('plain', tool), true);
  });

  it('still accepts the name when the stamp belongs to another crafting system', () => {
    const item = stamped('Smith’s hammer', { 'sys-2': { componentId: 'c-other' } });
    assert.equal(available('hammer', item), true);
  });

  it('still accepts the Tool’s own stamp over a name that differs', () => {
    const item = stamped('Renamed', { 'sys-1': { toolId: 'plain' } });
    assert.equal(available('plain', item), true);
  });

  it('still accepts a Tool registered on the item the stamp names another Tool for', () => {
    const { manager, recipe } = fixture();
    const system = manager.getCraftingSystem();
    system.tools[1].originItemUuid = 'Item.shared';
    system.tools[2].originItemUuid = 'Item.shared';
    const item = {
      ...stamped('Mallet', { 'sys-1': { toolId: 'anvil' } }),
      _stats: { compendiumSource: 'Item.shared' },
    };
    const built = recipe('plain');
    const tools = manager.getToolsForSet(built, built.ingredientSets[0]);
    const actor = { id: 'krusk', getRollData: () => ({}), items: [item] };
    assert.equal(manager.resolveToolStates(built, tools, [actor])[0].available, true);
  });
});
