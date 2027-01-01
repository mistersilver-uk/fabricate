/**
 * The seam between the projection that writes a recipe detail's `itemDetails` and the Crafting view
 * that opens them: a recipe detail built by the real `CraftingListingBuilder` over a real `Recipe`
 * and a real `RecipeManager.evaluateCraftability`, mounted in the Crafting view. Every entry the
 * detail holds is opened by a row of the view, every row that claims to open an entry names a key the
 * detail holds, and no key is opened twice by one kind of row.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { fakeCraftingStore } from '../helpers/crafting-fixtures.js';
import { installFoundryUtilsEnv } from '../helpers/foundryEnv.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

installFoundryUtilsEnv();

const repoRoot = resolve(import.meta.dirname, '../..');
const PLAYER = { id: 'user-1', isGM: false };

const COMPONENT_NAMES = {
  'c-bar': 'Rune Bar',
  'c-chalk': 'Binding Chalk',
  'c-iron': 'Iron Ingot',
  'c-blade': 'Masterwork Blade',
  'c-nails': 'Farrier Nails',
  'c-steel': 'Steel Ingot',
  'c-hammer': 'Hammer',
  'c-tongs': 'Tongs',
  'c-vise': 'Vise',
};
const SYSTEM = {
  id: 'sys-1',
  name: 'Smithing',
  resolutionMode: 'simple',
  craftingCheck: { simple: {}, routed: {}, progressive: {} },
  recipeVisibility: { knowledge: { learn: { consumeOnLearn: true } } },
  components: Object.entries(COMPONENT_NAMES).map(([id, name]) => ({
    id,
    name,
    description: `About ${name}.`,
  })),
  tools: [
    { id: 't-hammer', componentId: 'c-hammer' },
    { id: 't-tongs', componentId: 'c-tongs' },
    { id: 't-vise', componentId: 'c-vise' },
  ],
  characterPrerequisites: [],
  features: {},
};

const component = (componentId, quantity = 1, disclosure = { description: 'component' }) => ({
  componentId,
  quantity,
  disclosure,
});
const SHOWN = { description: 'component' };
const HIDDEN = { hidden: true, hiddenName: 'Odd blade', hiddenHint: 'Cold to hold.' };

/** One step's authored content; `suffix` keeps its ids apart from the other step's. */
function stepContent(suffix) {
  return {
    ingredientSets: [
      {
        id: `set-${suffix}`,
        name: 'Stock',
        ingredientGroups: [
          {
            id: `g1-${suffix}`,
            name: 'Binding',
            options: [
              { allOf: [component('c-bar', 1, SHOWN), component('c-chalk', 2, SHOWN)] },
              component('c-iron', 1, SHOWN),
            ],
          },
          { id: `g2-${suffix}`, name: 'Fuel', options: [component('c-iron', 1, SHOWN)] },
        ],
      },
    ],
    toolIds: ['t-hammer'],
    toolAlternatives: [{ id: `alt-${suffix}`, toolIds: ['t-tongs', 't-vise'] }],
    resultGroups: [
      {
        id: `rg-${suffix}`,
        name: 'Out',
        results: [
          { id: `res-blade-${suffix}`, componentId: 'c-blade', quantity: 1, disclosure: HIDDEN },
          {
            id: `res-pick-${suffix}`,
            awardStrategy: 'upTo',
            awardCount: 1,
            alternatives: [
              {
                id: `pick-nails-${suffix}`,
                componentId: 'c-nails',
                quantity: 2,
                disclosure: SHOWN,
              },
              { id: `pick-steel-${suffix}`, componentId: 'c-steel', quantity: 1 },
            ],
          },
        ],
      },
    ],
  };
}

const TOOL_DISCLOSURES = {
  't-hammer': SHOWN,
  't-tongs': SHOWN,
  't-vise': { description: 'own', text: 'Bolted to the bench.' },
};

const item = (name, quantity = 1) => ({
  name,
  system: { quantity },
  getFlag: () => undefined,
});
const actor = {
  id: 'actor-1',
  items: [
    item('Rune Bar', 2),
    item('Binding Chalk', 4),
    item('Iron Ingot', 3),
    item('Hammer'),
    item('Tongs'),
  ],
  getRollData: () => ({}),
};

let recipes;
const details = {};

async function buildDetails() {
  Reflect.set(globalThis, 'game', { user: { isGM: false }, fabricate: null });
  const { Recipe } = await import('../../src/models/Recipe.js');
  const { RecipeManager } = await import('../../src/systems/RecipeManager.js');
  const { CraftingListingBuilder } =
    await import('../../src/ui/presenters/CraftingListingBuilder.js');
  const { ResolutionModeService } = await import('../../src/systems/ResolutionModeService.js');
  const craftingSystemManager = { getSystem: () => SYSTEM, getRecipeItemDefinition: () => null };
  globalThis.game.fabricate = { getCraftingSystemManager: () => craftingSystemManager };
  const single = new Recipe({
    id: 'r-single',
    name: 'Single',
    craftingSystemId: SYSTEM.id,
    toolDisclosures: TOOL_DISCLOSURES,
    ...stepContent('a'),
  });
  const multi = new Recipe({
    id: 'r-multi',
    name: 'Multi',
    craftingSystemId: SYSTEM.id,
    toolDisclosures: TOOL_DISCLOSURES,
    steps: [
      { id: 'step-1', name: 'Forge', ...stepContent('a') },
      { id: 'step-2', name: 'Temper', ...stepContent('b') },
    ],
  });
  recipes = [single, multi];
  const baseManager = new RecipeManager();
  baseManager.getRecipe = (id) => recipes.find((entry) => entry.id === id) ?? null;
  const builderOver = (optionOverrides) => {
    const recipeManager = Object.create(baseManager);
    recipeManager.evaluateCraftability = (sources, recipe, options = {}) =>
      baseManager.evaluateCraftability(sources, recipe, { ...options, optionOverrides });
    return recipeManager;
  };
  const makeBuilder = (recipeManager) =>
    new CraftingListingBuilder({
      recipeManager,
      recipeVisibility: {
        getVisibleRecipes: () => recipes.map((recipe) => ({ recipe, access: { visible: true } })),
        evaluateRecipeAccess: () => ({ visible: true }),
        isKnowledgeItemExhausted: () => false,
      },
      resolutionModeService: new ResolutionModeService(craftingSystemManager),
      craftingSystemManager,
      localize: (key) => key,
      nowWorldTime: () => 0,
    });
  const allOf = { 'g1-a': { optionIndex: 0 }, 'g1-b': { optionIndex: 0 } };
  for (const [variant, manager] of [
    ['iron', baseManager],
    ['all-of', builderOver(allOf)],
  ]) {
    const builder = makeBuilder(manager);
    for (const recipe of recipes) {
      details[`${recipe.id}/${variant}`] = builder.buildRecipeDetail({
        recipeId: recipe.id,
        craftingActor: actor,
        viewer: PLAYER,
      });
    }
  }
}

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-item-details-seam-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const services = (store) => ({ crafting: store, craftingSources: null, actorBar: null });
const sorted = (values) => [...values].toSorted((a, b) => a.localeCompare(b));

/** The details keys the mounted view's rows carry, by the region that draws them. */
function openedKeys(target) {
  const keys = (selector) =>
    [...target.querySelectorAll(`${selector} [data-details-key]`)].map((node) =>
      node.getAttribute('data-details-key')
    );
  return {
    plan: keys('[data-consumption-row]'),
    tools: keys('[data-io-group="tools"]'),
    outputs: keys('[data-io-group="outputs"]'),
    all: keys(''),
  };
}

/** The entries of a multi-step recipe's earlier steps' results, which the view draws no outputs for. */
const EARLIER_STEP_RESULTS = [
  'step:step-1:result:pick-nails-a',
  'step:step-1:result:pick-steel-a',
  'step:step-1:result:res-blade-a',
];

/**
 * What a mounted view leaves unopened, by recipe and chosen ingredient option: the options not
 * chosen, whose rows exist only once chosen, and (a recorded mismatch) the results of every step
 * but the last, which the inputs-only step cards never draw although the projection holds them.
 */
const UNOPENED = {
  'r-single/iron': ['ingredient:set-a:g1-a:0:0', 'ingredient:set-a:g1-a:0:1'],
  'r-single/all-of': ['ingredient:set-a:g1-a:1'],
  'r-multi/iron': [
    'step:step-1:ingredient:set-a:g1-a:0:0',
    'step:step-1:ingredient:set-a:g1-a:0:1',
    'step:step-2:ingredient:set-b:g1-b:0:0',
    'step:step-2:ingredient:set-b:g1-b:0:1',
    ...EARLIER_STEP_RESULTS,
  ],
  'r-multi/all-of': [
    'step:step-1:ingredient:set-a:g1-a:1',
    'step:step-2:ingredient:set-b:g1-b:1',
    ...EARLIER_STEP_RESULTS,
  ],
};

describe('item details seam: projection against the Crafting view', () => {
  before(async () => {
    await buildDetails();
    await harness.setup();
  });
  after(harness.teardown);

  for (const [id, unopened] of Object.entries(UNOPENED)) {
    it(`${id}: the detail holds every kind of row`, () => {
      const keys = Object.keys(details[id].itemDetails);
      const kinds = new Set(keys.map((key) => key.replace(/^step:[^:]+:/, '').split(':', 1)[0]));
      assert.deepEqual(sorted(kinds), ['ingredient', 'result', 'tool']);
    });

    it(`${id}: no row carries a key the detail lacks`, async () => {
      const store = fakeCraftingStore({ selectedIndex: 0, recipes: [details[id]] });
      const target = await harness.mount({ services: services(store) });
      flushSync();
      const held = new Set(Object.keys(details[id].itemDetails));
      const opened = openedKeys(target);
      assert.deepEqual(
        opened.all.filter((key) => !held.has(key)),
        []
      );
      assert.ok(opened.plan.length > 0, 'the consumption plan opens rows');
      assert.ok(opened.tools.length > 0, 'the tools table opens rows');
      assert.ok(opened.outputs.length > 0, 'the outputs open rows');
      assert.equal(new Set(opened.tools).size, opened.tools.length, 'a Tool opens once per step');
      harness.remount();
    });

    it(`${id}: each entry is opened by its rows, and the unopened ones are the known ones`, async () => {
      const store = fakeCraftingStore({ selectedIndex: 0, recipes: [details[id]] });
      const target = await harness.mount({ services: services(store) });
      flushSync();
      const opened = new Set(openedKeys(target).all);
      const unreached = sorted(
        Object.keys(details[id].itemDetails).filter((key) => !opened.has(key))
      );
      assert.deepEqual(unreached, sorted(unopened));
      harness.remount();
    });
  }
});
