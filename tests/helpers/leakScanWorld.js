/**
 * The shared world of the hidden-result leak scans: one secret component carrying sentinel
 * values, builders for a system, a recipe, a character who has made results, and the Crafting
 * detail and Journal projections read for a viewer.
 */
import assert from 'node:assert/strict';

import { Recipe } from '../../src/models/Recipe.js';
import { ResolutionModeService } from '../../src/systems/ResolutionModeService.js';
import { CraftingListingBuilder } from '../../src/ui/presenters/CraftingListingBuilder.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';

export const SECRET = {
  id: 'cmp-sentinel-id',
  name: 'SentinelName',
  img: 'sentinel-img.webp',
  tags: ['sentineltag'],
  description: 'SentinelDescription',
  difficulty: 2,
  registeredItemUuid: 'Item.sentinel-uuid',
};
export const PLAIN = { id: 'cmp-plain', name: 'Plain Ingot', img: 'plain.webp', difficulty: 1 };
export const SENTINELS = [
  SECRET.id,
  SECRET.name,
  'sentinel-img',
  'sentineltag',
  SECRET.description,
  'SentinelAuthored',
  'sentinel-uuid',
];
export const HIDDEN_DISCLOSURE = {
  hidden: true,
  hiddenName: 'Mystery',
  description: 'own',
  text: 'SentinelAuthored',
  openSheet: true,
};
export const hiddenResult = (id = 'res-hidden', disclosure = HIDDEN_DISCLOSURE) => ({
  id,
  componentId: SECRET.id,
  quantity: 1,
  disclosure,
});
export const plainResult = { id: 'res-plain', componentId: PLAIN.id, quantity: 1 };

export const PLAYER = { id: 'user-1', isGM: false };
export const GM = { id: 'gm-1', isGM: true };
export const localize = (key) => key;

export const leaksIn = (value) => {
  const text = JSON.stringify(value);
  return SENTINELS.filter((sentinel) => text.includes(sentinel));
};
export const assertMasked = (value, seam) => assert.deepEqual(leaksIn(value), [], `${seam} masks`);
export const assertShown = (value, seam) =>
  assert.ok(JSON.stringify(value).includes(SECRET.name), `${seam} names the result`);

/** A character whose flag holds `discovered` (`{ [recipeId]: [componentId] }`). */
export function character(discovered = {}, id = 'actor-1') {
  const flag = Object.fromEntries(
    Object.entries(discovered).map(([recipeId, ids]) => [
      recipeId,
      Object.fromEntries(ids.map((componentId) => [componentId, { discoveredAt: 1 }])),
    ])
  );
  return {
    id,
    uuid: `Actor.${id}`,
    name: 'Akra',
    items: [{ name: SECRET.name, system: { quantity: 1 } }],
    getFlag: (scope, key) =>
      scope === 'fabricate' && key === 'fabricate.discoveredResults' ? flag : undefined,
  };
}

/** The character who made the secret component through `recipe-1`. */
export const maker = () => character({ 'recipe-1': [SECRET.id] });

export function system(resolutionMode, extra = {}) {
  return {
    id: 'sys-1',
    name: 'Smithing',
    resolutionMode,
    features: { multiStepRecipes: true },
    craftingCheck: { simple: {}, routed: {}, progressive: { awardMode: 'equal' } },
    components: [SECRET, PLAIN],
    tools: [],
    ...extra,
  };
}

/** A routed-by-check system whose one fixed success tier is `t1`. */
export const routedByCheckSystem = () =>
  system('routedByCheck', {
    craftingCheck: {
      simple: {},
      progressive: {},
      routed: {
        rollFormula: '1d20',
        type: 'fixed',
        fixedOutcomes: [
          { id: 't1', name: 'Success', success: true },
          { id: 't2', name: 'Failure', success: false },
        ],
      },
    },
  });

export const routedByIngredientsSystem = () =>
  system('routedByIngredients', { resultSelection: { provider: 'ingredientSet' } });

export function recipe(resultGroups, id = 'recipe-1', extra = {}) {
  return Recipe.fromJSON({
    id,
    name: 'Forge',
    craftingSystemId: 'sys-1',
    ingredientSets: [{ id: 'set-1', name: 'Set', ingredientGroups: [] }],
    resultGroups,
    metadata: { version: '1.0.0' },
    ...extra,
  });
}

export const OUTPUTS = [{ id: 'g1', name: 'Default', results: [hiddenResult(), plainResult] }];

/** A two-step simple recipe whose `first` and `second` results sit on steps one and two. */
export function twoStepRecipe(first, second) {
  const step = (id, results) => ({
    id,
    name: id,
    ingredientSets: [{ id: `${id}-set`, name: 'Set', ingredientGroups: [] }],
    resultGroups: [{ id: `${id}-group`, name: 'Output', results }],
  });
  return recipe([], 'recipe-1', {
    ingredientSets: [],
    steps: [step('step-1', first), step('step-2', second)],
  });
}

/** A recipe routing its one ingredient set to a group holding `results`. */
export const routedByIngredientsRecipe = (results) =>
  recipe([{ id: 'g1', name: 'Default', results }], 'recipe-1', {
    resultSelection: { provider: 'ingredientSet' },
    ingredientSets: [{ id: 'set-1', name: 'Set', resultGroupId: 'g1', ingredientGroups: [] }],
  });

/** A recipe routing tier `t1` to a group holding `results`. */
export const routedByCheckRecipe = (results) =>
  recipe([{ id: 'g1', name: 'Default', checkOutcomeIds: ['t1'], results }]);

export const choiceGroupOf = (members) => ({
  id: 'carrier',
  chooser: 'playerChooses',
  awardStrategy: 'anyOne',
  awardCount: 1,
  alternatives: members,
});
export const allOfOf = (parts) => ({ id: 'bundle', allOf: parts });

/** The Crafting recipe detail for `viewer` reading `actor`'s discoveries. */
export function craftingDetail({
  mode = 'simple',
  viewer = PLAYER,
  actor = character(),
  access,
  target = recipe(OUTPUTS),
  sys = system(mode),
}) {
  const craftingSystemManager = { getSystem: () => sys, getRecipeItemDefinition: () => null };
  const builder = new CraftingListingBuilder({
    recipeManager: {
      getRecipe: () => target,
      evaluateCraftability: () => ({
        canCraft: true,
        satisfiableSet: { id: 'set-1' },
        ingredientStates: [],
        essenceStates: [],
        toolStates: [],
        missing: { ingredients: [], essences: [], tools: [] },
      }),
    },
    recipeVisibility: {
      getVisibleRecipes: () => [{ recipe: target, access: access ?? { reason: 'ok' } }],
      evaluateRecipeAccess: () => access ?? { reason: 'ok', visible: true },
      isKnowledgeItemExhausted: () => false,
    },
    resolutionModeService: new ResolutionModeService(craftingSystemManager),
    craftingSystemManager,
    localize,
    nowWorldTime: () => 0,
  });
  return builder.buildRecipeDetail({ recipeId: target.id, craftingActor: actor, viewer });
}

/**
 * The Journal listing for `viewer`: an active run of `terms` (every step of it, the first
 * current) and a settled run owing a pick. `live` is the recipe the Journal reads now.
 */
export function journalListing({
  mode = 'simple',
  viewer = PLAYER,
  actor = character(),
  pickHidden,
  terms = recipe(OUTPUTS),
  sys = system(mode),
  live = recipe([
    { id: 'g1', name: 'Default', results: [hiddenResult('res-hidden', null), plainResult] },
  ]),
}) {
  const active = {
    id: 'run-1',
    craftingSystemId: 'sys-1',
    recipeId: 'recipe-1',
    status: 'inProgress',
    currentStepIndex: 0,
    termsSnapshot: { recipe: terms.toJSON() },
    steps: terms.getExecutionSteps().map((step, index) => ({
      stepId: step.id,
      index,
      status: index === 0 ? 'inProgress' : 'pending',
    })),
  };
  const owed = {
    id: 'run-2',
    craftingSystemId: 'sys-1',
    recipeId: 'recipe-1',
    status: 'succeeded',
    currentStepIndex: null,
    termsSnapshot: { recipe: recipe(OUTPUTS).toJSON() },
    steps: [
      {
        index: 0,
        status: 'succeeded',
        pendingAwardChoices: [
          {
            choiceId: 'choice-1',
            count: 1,
            alternatives: [pickHidden ?? hiddenResult('alt-hidden'), plainResult],
          },
        ],
      },
    ],
  };
  const builder = new RunJournalBuilder({
    craftingRunManager: { getActiveRuns: () => [active], getRunHistory: () => [owed] },
    recipeManager: { getRecipe: () => live },
    resolutionModeService: new ResolutionModeService({ getSystem: () => sys }),
    recipeVisibility: { evaluateRecipeAccess: () => ({ visible: true }) },
    getSystem: () => sys,
    getComponent: (_systemId, id) => sys.components.find((entry) => entry.id === id) ?? null,
    localize,
  });
  return builder.buildListing({ actor, viewer });
}
