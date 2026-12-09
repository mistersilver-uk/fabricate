/** The readiness suite's world: the library, the recipe, the system and the module-scope helpers its split files share. */
import assert from 'node:assert/strict';

import { installFoundryEnv } from './foundryEnv.js';
import { clone, createReadinessWorld } from './iterativeReadinessWorld.js';
import { KINDLED, kindledOwned } from './kindledAdjustments.js';

export { clone } from './iterativeReadinessWorld.js';

// ratchet-exempt(lint): the fixtures install the globals the models read at import
installFoundryEnv();

const { Recipe } = await import('../../src/models/Recipe.js');
const { normalizeIterativeLibrary } =
  await import('../../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../../src/systems/iterative/iterativeReadiness.js');

export const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };

/** A library that raises nothing: one bounded counter, one checked action and one status. */
export const READINESS_LIBRARY = {
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  statuses: [KINDLED],
  actions: [
    {
      id: 'stoke',
      label: 'Stoke',
      check: 'roll',
      availability: { rules: [{ source: 'sessionCount', op: '<', value: 5 }] },
      costs: [{ id: 'fuel', counterId: 'heat', amount: '1' }],
      effects: [
        {
          id: 'warm',
          when: { checkOutcomeIds: ['hit'], rules: [HEAT_AT_TEN] },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'add',
          amount: '1d4',
        },
      ],
    },
  ],
};

/** A single-step recipe that raises nothing against `READINESS_LIBRARY`. */
export const READINESS_RECIPE = {
  id: 'r-blade',
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: {
      actions: { mode: 'only', actionIds: ['stoke'] },
      hiddenCounterIds: ['heat'],
      success: [HEAT_AT_TEN],
      failure: [{ source: 'counter', counterId: 'heat', op: '<=', value: 0 }],
    },
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: [
    { id: 'g-blade', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] },
    {
      id: 'g-slag',
      name: 'Slag',
      role: 'failure',
      results: [],
      producedWhen: [{ end: 'failure' }],
    },
  ],
};

export function readinessSystem({
  library = READINESS_LIBRARY,
  multiStep = true,
  routed = true,
} = {}) {
  return {
    id: 'sys-it',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: { multiStepRecipes: multiStep },
    craftingCheck: {
      routed: routed
        ? {
            type: 'fixed',
            rollFormula: '1d20',
            fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true }],
          }
        : {},
    },
    iterative: normalizeIterativeLibrary(library),
  };
}

/** The system, recipe and references a world holds, after `edit` mutates a copy of the library and the recipe. */
export function worldAfter(edit = () => {}, options = {}) {
  const world = createReadinessWorld({
    library: READINESS_LIBRARY,
    recipe: READINESS_RECIPE,
    system: (library) => readinessSystem({ library, ...options }),
    acceptsOverrides: true,
  })(edit);
  return { sys: world.system, recipe: new Recipe(world.recipe), references: world.references };
}

/** The issues a world raises, after `edit` mutates a copy of the library and the recipe. */
export function issuesAfter(edit = () => {}, options = {}) {
  const { sys, recipe, references } = worldAfter(edit, options);
  return evaluateIterativeReadiness(sys, [recipe], references);
}

export function codesAfter(edit = () => {}, options = {}) {
  return issuesAfter(edit, options).map((issue) => issue.code);
}

/** The scope of an issue on the recipe, or on the library counter or action `entityId`. */
export const ON_RECIPE = { kind: 'recipe', entityKind: 'recipe', entityId: 'r-blade' };
export const onLibrary = (entityKind, entityId) => ({ kind: 'system', entityKind, entityId });
export const ON_HEAT = onLibrary('counter', 'heat');
export const ON_STOKE = onLibrary('action', 'stoke');

/** Asserts `edit` raises `code` on exactly the record `scope` names. */
export function assertRaisedOn(edit, code, scope) {
  const issues = issuesAfter(edit);
  const scoped = (issue) =>
    issue.code === code && Object.entries(scope).every(([key, value]) => issue[key] === value);
  const raised = issues.map((issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`);
  assert.ok(issues.some(scoped), raised.join(', ') || 'no issue');
}

export const step = (recipe) => recipe.iterative.step;
export const componentOption = (componentId, id = 'part') => ({
  id,
  quantity: 1,
  match: { type: 'component', componentId },
});
export const currencyOption = (unit, id = 'coin') => ({
  id,
  quantity: 1,
  match: { type: 'currency', unit, amount: 5 },
});
export const material = (...options) => ({ id: 'fuel', options });
export const cost = (library) => library.actions[0].costs[0];

/** A relative routed check with one difficulty tier, `hard`, and the outcome `hit`. */
export const relativeRouted = (evaluation = null) => ({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  tiers: [{ id: 'hard', name: 'Hard', dc: 5, adjustment: 2, successes: null }],
  relativeOutcomes: [{ id: 'hit', name: 'Hit', success: true, dc: 0 }],
  ...(evaluation && { evaluation }),
});
export const MULTIPLY = {
  product: 'sum',
  target: { source: 'attribute', adjustmentKind: 'multiply' },
};

/** A seeded world Character Prerequisite library holding `ids`, as the readiness seam takes it. */
export const prerequisiteStore = (...ids) => ({
  characterLibraries: {
    isSeeded: () => true,
    listCharacterPrerequisites: () => ids.map((id) => ({ id, name: id })),
  },
});
/** A well-formed Action Adjustment on stoke's heat cost, owned by Kindled; `READINESS_LIBRARY` holds both. */
export const adjustment = (extra = {}) =>
  kindledOwned({
    id: 'thrift',
    name: 'Thrift',
    op: 'subtract',
    target: 'cost',
    counterId: 'heat',
    from: { kind: 'action', actionId: 'stoke' },
    amount: '1',
    ...extra,
  });
export const startRule = (extra = {}) => ({
  id: 'warm',
  counterId: 'heat',
  op: 'add',
  amount: '1',
  ...extra,
});
/** Puts one component option on `ore`, holding `extra`, in the recipe's ingredient set. */
export const useOre = (recipe, extra = {}) => {
  recipe.ingredientSets[0].ingredientGroups = [
    { id: 'g-ore', options: [{ ...componentOption('ore'), ...extra }] },
  ];
};

/** Each recipe-scoped issue as `code@stepIndex`, with `:stepId` when the step has one. */
export const addressOf = (issue) =>
  `${issue.code}@${issue.stepIndex}${issue.stepId === null ? '' : `:${issue.stepId}`}`;

/** `READINESS_RECIPE` with its one step made two explicit steps; `edit` may adjust them. */
export function multiStepRecipe(edit = () => {}) {
  const recipe = clone(READINESS_RECIPE);
  const stepOf = (id, name) => ({
    id,
    name,
    iterative: clone(step(recipe)),
    ingredientSets: clone(recipe.ingredientSets),
    resultGroups: clone(recipe.resultGroups),
  });
  recipe.steps = [stepOf('s-1', 'Heat'), stepOf('s-2', 'Quench')];
  delete recipe.iterative.step;
  delete recipe.resultGroups;
  delete recipe.ingredientSets;
  edit(recipe);
  return recipe;
}

export const addressesOf = (recipe, sys = readinessSystem()) =>
  evaluateIterativeReadiness(sys, [new Recipe(recipe)])
    .filter((issue) => issue.kind === 'recipe')
    .map(addressOf);
