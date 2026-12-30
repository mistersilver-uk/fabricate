import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { emptyCategoryTree } from '../../src/systems/categoryTree.js';
import { createCategoryTreeActions } from '../../src/ui/svelte/stores/adminCategoryTreeActions.js';
import { buildSelectedSystemViewData } from '../../src/ui/svelte/stores/adminSystemInspectorProjection.js';

/** A system, its recipes and a world category per component id, with every write recorded. */
function harness({
  kind = 'recipe',
  recipes = [],
  world = {},
  rejected = [],
  between,
  ...rest
} = {}) {
  const system = {
    id: 'sys1',
    categories: ['Potions', 'Elixirs'],
    categoryIcons: { potions: 'fas fa-flask' },
    categoryTree: emptyCategoryTree(),
    componentCategories: ['Reagent', 'Metal'],
    componentCategoryIcons: {},
    componentCategoryTree: emptyCategoryTree(),
    components: [],
    ...rest.system,
  };
  let failures = rest.failSystemWrites ?? 0;
  const calls = [];
  const manager = {
    getSystem: (id) => (id === system.id ? system : null),
    async applyBulkEditToRecipes(id, ids, edit) {
      calls.push(['recipes', ids, edit]);
      for (const recipe of recipes) {
        if (ids.includes(recipe.id) && !rejected.includes(recipe.id))
          recipe.category = edit.category;
      }
      between?.(system);
      return { rejectedRecipeIds: ids.filter((id) => rejected.includes(id)) };
    },
    async updateSystem(id, patch) {
      calls.push(['system', patch]);
      if (failures-- > 0) throw new Error('unavailable');
      Object.assign(system, patch);
    },
    resolveScopedComponents: (record) =>
      record.components.map((row) =>
        row.inherit?.category !== false && world[row.id] ? { ...row, category: world[row.id] } : row
      ),
  };
  const services = {
    getCraftingSystemManager: () => manager,
    getRecipeManager: () => ({ getRecipes: () => recipes }),
  };
  const refresh = async () => {
    calls.push(['refresh']);
  };
  const selectedSystemId = writable('sys1');
  const actions = createCategoryTreeActions({ services, selectedSystemId, refresh, kind });
  return { actions, system, calls, recipes };
}

const filed = (recipes) => recipes.map(({ category }) => category.toLowerCase());
const kinds = (calls) => calls.map(([kind]) => kind);
const potionRecipes = () => [
  { id: 'r1', category: 'Potions' },
  { id: 'r2', category: 'potions' },
  { id: 'r3', category: 'Elixirs' },
];

const CASCADES = [
  { act: 'rename', run: (actions) => actions.rename('potions', 'Tinctures'), to: 'Tinctures' },
  { act: 'remove', run: (actions) => actions.remove('potions', 'Elixirs'), to: 'Elixirs' },
];

describe('category tree cascades', () => {
  for (const { act, run, to } of CASCADES) {
    it(`${act} writes recipes once, rereads, then writes the system once`, async () => {
      const icon = 'fas fa-vial';
      const between = (system) => {
        system.categoryIcons = { ...system.categoryIcons, elixirs: icon };
      };
      const { actions, system, calls } = harness({ recipes: potionRecipes(), between });
      const result = await run(actions);
      assert.equal(result.ok, true);
      assert.deepEqual(kinds(calls), ['recipes', 'system', 'refresh']);
      assert.deepEqual(calls[0].slice(1), [['r1', 'r2'], { category: to }]);
      assert.ok(!system.categories.includes('Potions'));
      assert.equal(system.categoryIcons.elixirs, icon, 'a change made between the writes survives');
    });

    it(`${act} undoes the saved recipes and leaves the system when a recipe is rejected`, async () => {
      const { actions, calls, recipes } = harness({ recipes: potionRecipes(), rejected: ['r2'] });
      const result = await run(actions);
      assert.equal(result.code, 'category-records-unsaved');
      assert.deepEqual(result.details.recipeIds, ['r2']);
      assert.deepEqual(kinds(calls), ['recipes', 'recipes', 'refresh']);
      assert.deepEqual(filed(recipes), ['potions', 'potions', 'elixirs']);
    });

    it(`${act} undoes the recipes when the category is gone on the second read`, async () => {
      const between = (system) => {
        system.categories = ['Elixirs'];
      };
      const { actions, calls, recipes } = harness({ recipes: potionRecipes(), between });
      assert.equal((await run(actions)).code, 'category-unknown');
      assert.deepEqual(kinds(calls), ['recipes', 'recipes', 'refresh']);
      assert.deepEqual(filed(recipes), ['potions', 'potions', 'elixirs']);
    });

    it(`${act} overlapped by another rename leaves every recipe in a listed category`, async () => {
      const { actions, system, recipes } = harness({ recipes: potionRecipes() });
      const [first, second] = await Promise.all([
        run(actions),
        actions.rename('potions', 'Draughts'),
      ]);
      assert.deepEqual([first.ok, second.code], [true, 'category-unknown']);
      const listed = system.categories.map((name) => name.toLowerCase());
      assert.ok(filed(recipes).every((category) => listed.includes(category)));
    });

    it(`${act} answers a failed system write and converges on retry`, async () => {
      const { actions, system, calls } = harness({ recipes: potionRecipes(), failSystemWrites: 1 });
      assert.equal((await run(actions)).code, 'category-write-failed');
      assert.deepEqual(kinds(calls), ['recipes', 'system', 'refresh']);
      assert.equal((await run(actions)).ok, true);
      assert.deepEqual(kinds(calls.slice(3)), ['system', 'refresh'], 'no further recipe write');
      assert.ok(system.categories.includes(to) && !system.categories.includes('Potions'));
    });
  }

  it('rewrites overriding and inheriting component rows in the one system write', async () => {
    const components = [
      { id: 'c1', category: 'Reagent', inherit: { category: false } },
      { id: 'c2', category: 'reagent' },
      { id: 'c3', category: 'Metal' },
    ];
    const { actions, calls } = harness({ kind: 'component', system: { components } });
    assert.equal((await actions.remove('reagent', 'Metal')).ok, true);
    assert.deepEqual(kinds(calls), ['system', 'refresh']);
    const patch = calls[0][1];
    assert.deepEqual(
      Object.keys(patch).toSorted((a, b) => a.localeCompare(b)),
      ['componentCategories', 'componentCategoryIcons', 'componentCategoryTree', 'components']
    );
    assert.deepEqual(
      patch.components.map(({ id, category }) => [id, category]),
      [
        ['c1', 'Metal'],
        ['c2', 'Metal'],
        ['c3', 'Metal'],
      ]
    );
    assert.deepEqual(patch.components[0].inherit, components[0].inherit);
  });
});

describe('category tree reads', () => {
  it('the inspector projection carries both trees, an absent one read as empty', () => {
    const categoryTree = { parents: {}, disabled: ['potions'], order: {} };
    const view = buildSelectedSystemViewData({ id: 'sys1', categoryTree }, [], [], [], [], []);
    assert.deepEqual(view.categoryTree, categoryTree);
    assert.deepEqual(view.componentCategoryTree, emptyCategoryTree());
  });

  it('impactOf splits moving records from components an authored world category keeps', () => {
    const components = [
      { id: 'c1', category: 'Reagent', inherit: { category: false } },
      { id: 'c2', category: 'Reagent' },
      { id: 'c3', category: 'Metal' },
      { id: 'c4', category: 'reagent' },
    ];
    const world = { c2: 'Reagent', c3: 'reagent' };
    const component = harness({ kind: 'component', system: { components }, world });
    assert.deepEqual(component.actions.impactOf('reagent'), { moving: 2, keepWorld: 2 });
    const recipe = harness({ recipes: potionRecipes() });
    assert.deepEqual(recipe.actions.impactOf('potions'), { moving: 2, keepWorld: 0 });
    assert.deepEqual([...component.calls, ...recipe.calls], []);
  });

  const REFUSALS = [
    ['add', '', '  ', 'category-name-empty'],
    ['add', '', 'General', 'category-name-reserved'],
    ['add', '', 'potions', 'category-name-taken'],
    ['add', 'potions', 'Tinctures', ''],
    ['rename', 'potions', 'Elixirs', 'category-name-taken'],
    ['rename', 'potions', 'POTIONS', ''],
    ['rename', 'general', 'Anything', 'category-locked'],
  ];
  for (const [action, key, name, code] of REFUSALS) {
    it(`refusalFor ${action} ${JSON.stringify(name)} answers ${code || 'none'} unwritten`, () => {
      const { actions, calls } = harness();
      assert.equal(actions.refusalFor(action, key, name), code);
      assert.deepEqual(calls, []);
    });
  }
});

describe('category tree simple writes', () => {
  const ordered = { categories: ['A', 'B', 'C'], categoryTree: { order: { a: 0, b: 1, c: 2 } } };
  const PLACES = [
    {
      label: 'a present beforeKey wins over index',
      args: ['c', '', 0, 'b'],
      order: ['a', 'c', 'b'],
    },
    {
      label: 'a vanished beforeKey falls back to index',
      args: ['c', '', 0, 'gone'],
      order: ['c', 'a', 'b'],
    },
    { label: 'no beforeKey uses index', args: ['c', '', 1], order: ['a', 'c', 'b'] },
  ];
  for (const { label, args, order } of PLACES) {
    it(`place: ${label}`, async () => {
      const { actions, system, calls } = harness({ system: ordered });
      assert.equal((await actions.place(...args)).ok, true);
      assert.deepEqual(kinds(calls), ['system', 'refresh']);
      const placed = Object.entries(system.categoryTree.order).sort(([, a], [, b]) => a - b);
      assert.deepEqual(
        placed.map(([key]) => key),
        order
      );
    });
  }

  const WRITES = [
    {
      act: (a) => a.add({ name: 'Tinctures', parentKey: 'potions' }),
      check: (s) => s.categoryTree.parents.tinctures === 'potions',
    },
    {
      act: (a) => a.setEnabled('potions', false),
      check: (s) => s.categoryTree.disabled[0] === 'potions',
    },
    {
      act: (a) => a.setIcon('general', 'fas fa-star'),
      check: (s) => s.categoryIcons.general === 'fas fa-star',
    },
  ];
  for (const [at, { act, check }] of WRITES.entries()) {
    it(`write ${at} persists once and refreshes`, async () => {
      const { actions, system, calls } = harness();
      assert.equal((await act(actions)).ok, true);
      assert.deepEqual(kinds(calls), ['system', 'refresh']);
      assert.ok(check(system));
    });
  }

  it('a refused write neither writes nor refreshes', async () => {
    const { actions, calls } = harness();
    assert.equal((await actions.setEnabled('general', false)).code, 'category-locked');
    assert.deepEqual(calls, []);
  });
});
