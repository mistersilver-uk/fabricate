/**
 * The iterative part of a run's accepted terms: the library subset a recipe's steps can reach,
 * kept on `run.termsSnapshot.iterative` so a mid-run library edit changes no begun workpiece.
 */
import { iterativeStepsOf } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty, cloneJson, isPlainObject } from '../../utils/scalars.js';
import { resolveCharacterPrerequisiteLibrary } from '../characterLibraries.js';
import { actionAdjustmentFault, fromMatchesAction } from '../normalize/iterativeAdjustments.js';

import { circumstanceRollAnalyses } from './circumstanceAdvance.js';

/** Library keys the terms carry whole when present; the list is append-only (conventions 10, 13). */
export const ITERATIVE_TERMS_EXTENSION_KEYS = Object.freeze([
  'statuses',
  'everySession',
  'circumstances',
]);

const extensionTerms = (library) =>
  Object.fromEntries(
    ITERATIVE_TERMS_EXTENSION_KEYS.filter((key) => library[key] !== undefined).map((key) => [
      key,
      library[key],
    ])
  );

/** Every action under any step allowing them all, else the union each step names. */
function reachableActions(recipe, actions) {
  const configs = iterativeStepsOf(recipe).map((view) => view.iterative);
  if (configs.some((config) => config?.actions?.mode !== 'only')) return actions;
  const named = new Set(configs.flatMap((config) => arrayOrEmpty(config.actions.actionIds)));
  return actions.filter((action) => named.has(action?.id));
}

/** The counters an action's costs, effect targets and counter rules name. */
function actionCounterIds(action) {
  const effects = arrayOrEmpty(action?.effects);
  const rules = [
    ...arrayOrEmpty(action?.availability?.rules),
    ...effects.flatMap((entry) => arrayOrEmpty(entry?.when?.rules)),
  ];
  return [
    ...arrayOrEmpty(action?.costs).map((entry) => entry?.counterId),
    ...effects.map((entry) => entry?.target?.counterId),
    ...rules.filter((rule) => rule?.source === 'counter').map((rule) => rule.counterId),
  ];
}

/** The counters the circumstance roll and its rolled followers' rolls read, while circumstances are on. */
const rollCounterIds = (library) =>
  circumstanceRollAnalyses(library).flatMap(({ roots }) => [
    ...roots.counter,
    ...roots.min,
    ...roots.max,
    ...roots.target,
  ]);

/**
 * The library actions `recipe` can reach, and the counters its instances, those actions or the
 * circumstance rolls name.
 */
export function iterativeTermsSubset(recipe, library) {
  const actions = reachableActions(recipe, arrayOrEmpty(library?.actions));
  const named = new Set([
    ...arrayOrEmpty(recipe?.iterative?.counters).map((entry) => entry?.counterId),
    ...actions.flatMap(actionCounterIds),
    ...rollCounterIds(library),
  ]);
  const counters = arrayOrEmpty(library?.counters).filter((entry) => named.has(entry?.id));
  return { counters, actions };
}

/** Whether an adjustment's `from` can match one of `actions`. */
const fromMatches = (from, actions) => actions.some((action) => fromMatchesAction(from, action));

const withAlternatives = (option) => [
  option,
  ...arrayOrEmpty(option?.alternatives).flatMap(withAlternatives),
];

/**
 * Every component-match option of the recipe or its steps, alternatives at any depth too, as
 * `{ componentId, override }`: `override` is the option's own Starting Counter Rules as read, and
 * `null` for an alternative or an option holding none.
 */
export function recipeComponentOptions(recipe) {
  const sets = [
    ...arrayOrEmpty(recipe?.ingredientSets),
    ...arrayOrEmpty(recipe?.steps).flatMap((step) => arrayOrEmpty(step?.ingredientSets)),
  ];
  return sets
    .flatMap((set) => arrayOrEmpty(set?.ingredientGroups))
    .flatMap((group) => arrayOrEmpty(group?.options))
    .flatMap((option) => [
      { option, override: option?.startingCounterRules ?? null },
      ...arrayOrEmpty(option?.alternatives)
        .flatMap(withAlternatives)
        .map((alternative) => ({ option: alternative, override: null })),
    ])
    .filter(({ option }) => option?.match?.type === 'component')
    .map(({ option, override }) => ({ componentId: option.match.componentId, override }));
}

/** The resolved definition of every Character Prerequisite one of `actions` names. */
function actionPrerequisites(actions, system, seam) {
  const ids = new Set(actions.flatMap((action) => arrayOrEmpty(action?.prerequisiteIds)));
  if (ids.size === 0) return [];
  return resolveCharacterPrerequisiteLibrary(system, seam).filter((entry) => ids.has(entry?.id));
}

/**
 * The adjustments that can match a reachable action, plus every one kept as authored; every
 * recipe value; the rules of each component the recipe's options name; and the prerequisite
 * definitions its actions name. Each key is emitted only when it holds an entry.
 */
function modifierTerms(recipe, system, actions, seam) {
  const library = system.iterative;
  const componentIds = new Set(recipeComponentOptions(recipe).map((entry) => entry.componentId));
  const lists = {
    actionAdjustments: arrayOrEmpty(library.actionAdjustments).filter(
      (entry) => actionAdjustmentFault(entry) !== null || fromMatches(entry.from, actions)
    ),
    recipeValues: arrayOrEmpty(library.recipeValues),
    componentRules: arrayOrEmpty(library.componentRules).filter((entry) =>
      componentIds.has(entry?.componentId)
    ),
    prerequisites: actionPrerequisites(actions, system, seam),
  };
  return Object.fromEntries(Object.entries(lists).filter(([, list]) => list.length > 0));
}

/**
 * `{ iterative: { version, counters, actions, ..., check?, statuses?, everySession?, circumstances? } }`
 * for an iterative system with a library, else `{}`. `seam` reaches the world Character
 * Prerequisite library, as the resolver reads it. The check switch, statuses, every-session effects
 * and the circumstances, on or off, are accepted with the terms, so a begun workpiece keeps them.
 */
export function iterativeTermsEntry(recipe, system, seam = null) {
  const library = system?.iterative;
  if (system?.resolutionMode !== 'iterative' || !isPlainObject(library)) return {};
  const { counters, actions } = iterativeTermsSubset(recipe, library);
  const { check } = library;
  return {
    iterative: cloneJson({
      version: library.version,
      counters,
      actions,
      ...modifierTerms(recipe, system, actions, seam),
      ...(check && { check }),
      ...extensionTerms(library),
    }),
  };
}
