/**
 * The details header's shortfall notice over the live reading `RecipeManager` really produces: how
 * it names a choice, a tag and a component, and which reading it believes when the two disagree.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

Reflect.set(globalThis, 'foundry', {
  utils: {
    randomID: () => `id-${Math.random()}`,
    getProperty: (object, path) => path.split('.').reduce((value, key) => value?.[key], object),
  },
});
Reflect.set(globalThis, 'game', { user: { isGM: true }, fabricate: null });

const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { shortfallNotice } = await import('../src/ui/svelte/apps/crafting/recipeShortfall.js');

const SHORTFALL = 'FABRICATE.App.Crafting.Shortfall';
const localize = (key, data) => `${key}${data ? JSON.stringify(data) : ''}`;
const COMPONENTS = ['Iron Ingot', 'Steel Ingot', 'Coal', '10x Arrows'].map((name) => ({
  id: name,
  name,
  registeredItemUuid: `Item.${name}`,
}));
const component = (componentId, quantity = 1) => ({
  match: { type: 'component', componentId },
  quantity,
});
const tag = (name, quantity) => ({ match: { type: 'tags', tags: [name] }, quantity });
let groups = 0;
const group = (options, name = '') => ({ id: `group-${(groups += 1)}`, name, options });

/** The live reading for an actor holding nothing. */
function reading(...groups) {
  const system = {
    id: 'sys-1',
    features: { itemTags: true, essences: false },
    components: COMPONENTS,
    managedItems: COMPONENTS,
    tools: [],
    essenceDefinitions: [],
  };
  globalThis.game.fabricate = {
    getCraftingSystemManager: () => ({ getSystem: () => system }),
    getResolutionModeService: () => null,
  };
  const set = IngredientSet.fromJSON({ ingredientGroups: groups, essences: {} });
  const recipe = new Recipe({
    name: 'Test',
    craftingSystemId: 'sys-1',
    ingredientSets: [set.toJSON()],
    resultGroups: [{ id: 'rg-1', results: [] }],
  });
  return new RecipeManager().evaluateCraftability([{ items: [] }], recipe);
}

const SEVERAL = { kind: 'components', count: 2, almost: false };
const item = (count, name, form = 'Item') => localize(`${SHORTFALL}.${form}`, { count, name });
const notice = (craftability, kind = 'short', gap = SEVERAL) =>
  shortfallNotice({ kind, gap, craftability, localize });

describe('the shortfall notice over a real reading', () => {
  afterEach(() => {
    globalThis.game.fabricate = null;
  });

  it('names a choice by its group and not by the option chosen for it', () => {
    const live = reading(
      group([component('Iron Ingot', 2), component('Steel Ingot', 2)], 'Any metal'),
      group([component('Coal')])
    );
    assert.equal(
      notice(live).detail.data.items,
      [item(2, 'Any metal'), item(1, 'Coal')].join(', ')
    );
  });

  it('lists nothing when a short choice has no name of its own', () => {
    const live = reading(
      group([component('Iron Ingot', 2), component('Steel Ingot', 2)]),
      group([component('Coal')])
    );
    assert.equal(notice(live).detail, null);
  });

  it('counts a tag once, and keeps a component name that starts like a quantity', () => {
    const live = reading(group([tag('runic', 1)]), group([component('10x Arrows', 3)]));
    assert.equal(
      notice(live).detail.data.items,
      [item(1, 'runic', 'TaggedItem'), item(3, '10x Arrows')].join(', ')
    );
    const metals = reading(group([tag('metal', 3)]), group([component('Coal')]));
    assert.ok(notice(metals).detail.data.items.startsWith(item(3, 'metal', 'TaggedItems')));
  });

  it('lists the parts still short of a requirement that needs all of them', () => {
    const live = reading(
      group([{ allOf: [component('Iron Ingot', 2), tag('runic', 1)] }]),
      group([component('Coal')])
    );
    assert.equal(
      notice(live).detail.data.items,
      [item(2, 'Iron Ingot'), item(1, 'runic', 'TaggedItem'), item(1, 'Coal')].join(', ')
    );
  });

  it('lists nothing beside a requirement with no name or no count', () => {
    for (const nameless of [
      group([{ itemUuid: 'Item.lost', quantity: 2 }]),
      group([{ match: { type: 'essence', essenceId: 'fire', amount: 4 }, quantity: 1 }]),
    ]) {
      assert.equal(notice(reading(nameless, group([component('Coal')]))).detail, null);
    }
  });

  it('states every shortage when the live reading finds more than the listing did', () => {
    const live = reading(group([component('Coal')]), group([component('Iron Ingot', 2)], 'Ingots'));
    const near = { kind: 'component', count: 1, name: 'Coal', quantity: 1, almost: true };
    const { title, detail } = notice(live, 'near', near);
    assert.deepEqual(title, { key: `${SHORTFALL}.Components`, data: { count: 2 } });
    assert.ok(detail.data.items.includes(item(2, 'Iron Ingot')));
  });
});
