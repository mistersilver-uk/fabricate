/**
 * Readiness of the library's Action Adjustments and Recipe Values, and of the Character
 * Prerequisite and Recipe Value references actions, recipes and steps make (`resolution-modes`
 * § Iterative Validation). Producers return codes, `{ code }` entries or library rows;
 * `iterativeReadiness.js` turns them into issues.
 */
import { arrayOrEmpty, trimString } from '../../utils/scalars.js';
import {
  resolveCharacterLibrariesStore,
  resolveCharacterPrerequisiteLibrary,
} from '../characterLibraries.js';
import { actionAdjustmentFault, fromMatchesAction } from '../normalize/iterativeAdjustments.js';

import { circumstanceRuleCodes } from './circumstanceReadiness.js';
import { counterRuleFault, isIterativeId } from './counterRule.js';
import { analyzeIterativeExpression } from './expression.js';
import {
  bareEntries,
  circumstanceRootCodes,
  idsRead,
  readsUnknownStatus,
  readsUnknownValue,
} from './expressionReadiness.js';

/** Headless English per code; the manager localizes by `code`. */
export const ADJUSTMENT_READINESS_MESSAGES = Object.freeze({
  iterativeUnknownPrerequisite:
    'An action or recipe needs a character prerequisite that no longer exists.',
  iterativeInvalidAdjustment: 'A modifier can’t be read, so no new workpiece can start.',
  iterativeAdjustmentMatchesNothing:
    'A modifier names a counter, action or category that no action has.',
  iterativeInvalidRecipeValue: 'A recipe value’s name or default can’t be read.',
  iterativeUnknownRecipeValue: 'An amount reads a recipe value that doesn’t exist.',
  iterativeStepValueUnused: 'A step sets a recipe value that doesn’t exist.',
});

export const ADJUSTMENT_WARNING_CODES = Object.freeze([
  'iterativeAdjustmentMatchesNothing',
  'iterativeStepValueUnused',
]);

/** The codes here that refuse every new start, whatever the recipe. */
export const ADJUSTMENT_START_BLOCKERS = Object.freeze([
  'iterativeInvalidAdjustment',
  'iterativeInvalidRecipeValue',
]);

const holdsIds = (holder) =>
  Array.isArray(holder?.prerequisiteIds) && holder.prerequisiteIds.length > 0;

/**
 * The ids of the live Character Prerequisite union the terms snapshot and the start refusal read,
 * or `null`, so nothing is judged, when no action or recipe names one or no library store
 * resolves. `references.characterLibraries` may seam the store, as the resolver takes it, and
 * `references.characterPrerequisites` may give the union itself, for a caller holding a projected
 * system that lacks the legacy copy the resolver would add.
 */
export function prerequisiteBasis(system, recipes, references = {}) {
  const holders = [
    ...arrayOrEmpty(system?.iterative?.actions),
    ...arrayOrEmpty(recipes).map((recipe) => recipe?.iterative),
  ];
  if (!holders.some(holdsIds)) return null;
  if (Array.isArray(references.characterPrerequisites)) {
    return new Set(references.characterPrerequisites.map((entry) => entry?.id));
  }
  const store = resolveCharacterLibrariesStore(references.characterLibraries);
  if (!store) return null;
  return new Set(resolveCharacterPrerequisiteLibrary(system, store).map((entry) => entry?.id));
}

/**
 * The codes a Character Prerequisite id list raises: `iterativeInvalidEntry` when it is present
 * and not a list, and `iterativeUnknownPrerequisite` when it names an id `basis` lacks.
 */
export function prerequisiteCodes(ids, { characterPrerequisiteIds: basis }) {
  if (ids != null && !Array.isArray(ids)) return ['iterativeInvalidEntry'];
  const unknown = basis !== null && arrayOrEmpty(ids).some((id) => !basis.has(id));
  return unknown ? ['iterativeUnknownPrerequisite'] : [];
}

/** The ids of the library's adjustments whose `from` matches one of `actions`. */
export const carriedAdjustmentIds = (library, actions) =>
  new Set(
    arrayOrEmpty(library?.actionAdjustments)
      .filter((entry) => actions.some((action) => fromMatchesAction(entry?.from, action)))
      .map((entry) => entry?.id)
  );

const EFFECT_OPS = Object.freeze({ increase: 'add', reduction: 'subtract' });

/** The counters `action` prices (`cost`), or moves with the op an increase or reduction adjusts. */
function targetedCounters(action, target) {
  if (target === 'cost') return arrayOrEmpty(action?.costs).map((cost) => cost?.counterId);
  return arrayOrEmpty(action?.effects)
    .filter((effect) => effect?.op === EFFECT_OPS[target])
    .map((effect) => effect?.target?.counterId);
}

/** Whether a While rule names a counter, action or status the library lacks. */
const ruleNamesUnknown = (rule, { libraryCounterIds, libraryActionIds, libraryStatusIds }) => {
  if (rule.source === 'counter') return !libraryCounterIds.has(rule.counterId);
  if (rule.source === 'status') return rule.statusIds.some((id) => !libraryStatusIds.has(id));
  return (
    rule.source === 'previousAction' &&
    arrayOrEmpty(rule.actionIds).some((id) => !libraryActionIds.has(id))
  );
};

/**
 * Whether its counter is gone, no library action can meet the adjustment, or its While names what
 * the library lacks.
 */
function matchesNothing({ target, counterId, from, when }, context) {
  const reaches = arrayOrEmpty(context.library.actions).some(
    (action) =>
      fromMatchesAction(from, action) &&
      targetedCounters(action, target).some((id) => counterId == null || id === counterId)
  );
  return (
    (counterId != null && !context.libraryCounterIds.has(counterId)) ||
    !reaches ||
    arrayOrEmpty(when?.rules).some((rule) => ruleNamesUnknown(rule, context))
  );
}

/**
 * One adjustment's codes: `iterativeInvalidAdjustment` alone when it or a While rule does not
 * parse, else its amount judged under `cost` or `actionAdjustment` (counters, Recipe Values,
 * statuses and circumstances it reads), whether it matches nothing, and the codes its circumstance
 * While rules raise.
 */
function adjustmentCodes(adjustment, context) {
  const rules = arrayOrEmpty(adjustment?.when?.rules);
  if (actionAdjustmentFault(adjustment) || rules.some((rule) => counterRuleFault(rule))) {
    return ['iterativeInvalidAdjustment'];
  }
  const profile = adjustment.target === 'cost' ? 'cost' : 'actionAdjustment';
  const analysis = analyzeIterativeExpression(adjustment.amount, profile);
  return [
    ...(analysis.ok ? [] : ['iterativeInvalidExpression']),
    ...(idsRead(analysis).some((id) => !context.libraryCounterIds.has(id))
      ? ['iterativeUnknownCounter']
      : []),
    ...(readsUnknownValue(analysis, context.recipeValueIds) ? ['iterativeUnknownRecipeValue'] : []),
    ...(readsUnknownStatus(analysis, context.libraryStatusIds) ? ['iterativeUnknownStatus'] : []),
    ...(matchesNothing(adjustment, context) ? ['iterativeAdjustmentMatchesNothing'] : []),
    ...circumstanceRootCodes([analysis], context),
    ...circumstanceRuleCodes(rules, context),
  ];
}

const recipeValueUnreadable = (entry) =>
  !isIterativeId(entry?.id) ||
  trimString(entry?.label) === '' ||
  typeof entry?.defaultValue !== 'number' ||
  !Number.isFinite(entry.defaultValue);

/**
 * The library rows, `{ record, code, entityKind }`: each Action Adjustment's codes, and
 * `iterativeInvalidRecipeValue` for a Recipe Value whose id, name or default cannot be read.
 */
export function adjustmentLibraryRows(context) {
  const { library } = context;
  return [
    ...arrayOrEmpty(library.actionAdjustments).flatMap((entry) =>
      [...new Set(adjustmentCodes(entry, context))].map((code) => ({
        record: { id: entry?.id, label: entry?.name },
        code,
        entityKind: 'actionAdjustment',
      }))
    ),
    ...arrayOrEmpty(library.recipeValues)
      .filter(recipeValueUnreadable)
      .map((entry) => ({
        record: entry,
        code: 'iterativeInvalidRecipeValue',
        entityKind: 'recipeValue',
      })),
  ];
}

/**
 * A recipe's reference entries: its Character Prerequisite codes, and per step a value that cannot
 * be read or that names no Recipe Value, carrying `addressOf(view)` as its step index.
 */
export function recipeReferenceEntries({ recipe, views, addressOf }, context) {
  const prerequisites = prerequisiteCodes(recipe?.iterative?.prerequisiteIds, context);
  return [
    ...bareEntries(prerequisites).map((entry) => ({ ...entry, stepIndex: null })),
    ...views.flatMap((view) => {
      const values = arrayOrEmpty(view.iterative?.values);
      const codes = [
        ...(values.some((entry) => !Number.isFinite(entry?.value))
          ? ['iterativeInvalidNumber']
          : []),
        ...(values.some((entry) => !context.recipeValueIds.has(entry?.recipeValueId))
          ? ['iterativeStepValueUnused']
          : []),
      ];
      return bareEntries(codes).map((entry) => ({ ...entry, stepIndex: addressOf(view) }));
    }),
  ];
}
