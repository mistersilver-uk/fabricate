/**
 * Structural readiness for an `iterative` system (`resolution-modes` § Iterative Validation).
 * Recipe issues block enabling and never the system or its visibility; library issues block
 * nothing. Every rule and entry is judged by the same fault helpers the normalizers use, and a
 * material reference only against a component or currency basis that is known.
 */
import {
  iterativeStepsOf,
  producedWhenLineFault,
  counterInstanceNumberFault,
  stepConfigFault,
} from '../../models/iterativeStepConfig.js';
import { buildRecipeActivationIssue } from '../../utils/recipeActivationMessages.js';
import { routedOutcomeTierOptions } from '../../utils/routedOutcomeKeywords.js';
import { arrayOrEmpty, trimString } from '../../utils/scalars.js';
import { difficultyFault, normalizeIterativeCheck } from '../normalize/iterativeCheck.js';
import {
  actionEnumFault,
  actionEntryFaults,
  actionListsHold,
  COUNTER_LIMITS,
  counterNumberFault,
  iterativeEntryFault,
  iterativeLibraryVersionUnsupported,
} from '../normalize/iterativeLibrary.js';
import { actionCounterRules } from '../normalize/iterativeRuleLists.js';
import { hasActiveCheck } from '../salvageCheckUsability.js';

import { difficultyIssueCodes } from './actionDifficulty.js';
import * as adjustments from './adjustmentReadiness.js';
import { iterativeLandingUnknown } from './checkLanding.js';
import { circumstanceRollAnalyses, circumstancesOn } from './circumstanceAdvance.js';
import * as circumstances from './circumstanceReadiness.js';
import {
  addressedEntry,
  bareEntries,
  libraryExpressionCodes,
  recipeExpressionCodes,
  ruleEntries,
  unknownEntries,
} from './expressionReadiness.js';
import { ITERATIVE_READINESS_MESSAGES as BASE_READINESS_MESSAGES } from './iterativeReadinessMessages.js';
import { idSetOf, isCurrencyOption, unknownMaterialOption } from './materialBasis.js';
import { supplyPolicyOf } from './sessionSupply.js';
import * as startRules from './startRuleReadiness.js';
import { effectiveBounds } from './stepTerms.js';
import * as statuses from './workpieceStatusReadiness.js';
import { componentCatalogue, worldMaterialBasisOf } from './worldMaterialBasis.js';

/** Headless English per code: the base set and each extension's; the manager localizes by `code`. */
export const ITERATIVE_READINESS_MESSAGES = Object.freeze({
  ...BASE_READINESS_MESSAGES,
  ...adjustments.ADJUSTMENT_READINESS_MESSAGES,
  ...startRules.START_RULE_READINESS_MESSAGES,
  ...statuses.STATUS_READINESS_MESSAGES,
  ...circumstances.CIRCUMSTANCE_READINESS_MESSAGES,
});

export const ITERATIVE_READINESS_CODES = Object.freeze(Object.keys(ITERATIVE_READINESS_MESSAGES));

const SETUP_CODES = new Set(['iterativeNoCounters', 'iterativeNoSuccessRule']);
const WARNING_CODES = new Set([
  'iterativeSuccessLineOnFailureGroup',
  'iterativeFinalStepProducesNothing',
  'iterativeCheckFactWithoutCheck',
  ...adjustments.ADJUSTMENT_WARNING_CODES,
  'iterativeStatusNameInvalid',
  ...circumstances.CIRCUMSTANCE_WARNING_CODES,
]);

const codeSeverity = (code) => (WARNING_CODES.has(code) ? 'warning' : 'critical');

/** The derived "Needs iterative setup" tier; nothing about it is persisted. */
export function needsIterativeSetup(issues) {
  return arrayOrEmpty(issues).some((issue) => SETUP_CODES.has(issue?.code));
}

/** `stepIngredientSetCountExact` for each step without exactly one set, waived while drafting. */
export function iterativeStepModeIssues(steps, { requireComplete = true } = {}) {
  if (!requireComplete) return [];
  return arrayOrEmpty(steps).flatMap((step, index) =>
    arrayOrEmpty(step?.ingredientSets).length === 1
      ? []
      : [
          buildRecipeActivationIssue('stepIngredientSetCountExact', {
            step: trimString(step?.name) || String(index + 1),
            mode: 'iterative',
          }),
        ]
  );
}

const isNumber = (value) => typeof value === 'number';
const boundsInverted = (min, max) => isNumber(min) && isNumber(max) && min > max;

function counterCodes(counter) {
  return [
    ...(COUNTER_LIMITS.includes(counter.limit) ? [] : ['iterativeInvalidEntry']),
    ...(counterNumberFault(counter) ? ['iterativeInvalidNumber'] : []),
    ...(counter.limit !== 'none' && boundsInverted(counter.min, counter.max)
      ? ['iterativeBoundsInverted']
      : []),
  ];
}

/** The codes `rules` raise against the library's counters, actions and statuses. */
const libraryRuleCodes = (rules, context) =>
  ruleEntries(rules, {
    counterIds: context.libraryCounterIds,
    actionIds: context.libraryActionIds,
    statusIds: context.libraryStatusIds,
  }).map((entry) => entry.code);

function actionCodes(action, context) {
  const { libraryCounterIds, libraryOutcomeIds } = context;
  const effects = arrayOrEmpty(action.effects);
  const targets = [
    ...arrayOrEmpty(action.costs).map((cost) => cost?.counterId),
    ...effects.map((effect) => effect?.target?.counterId),
  ];
  const namedOutcomeIds = effects.flatMap((effect) => arrayOrEmpty(effect?.when?.checkOutcomeIds));
  const rules = actionCounterRules(action);
  return [
    ...(actionEnumFault(action) === null &&
    actionListsHold(action) &&
    actionEntryFaults(action).length === 0
      ? []
      : ['iterativeInvalidEntry']),
    ...(targets.some((id) => typeof id === 'string' && !libraryCounterIds.has(id))
      ? ['iterativeUnknownCounter']
      : []),
    ...(namedOutcomeIds.some((id) => !libraryOutcomeIds.has(id))
      ? ['iterativeUnknownCheckOutcome']
      : []),
    ...libraryRuleCodes(rules, context),
    ...libraryExpressionCodes(action, context),
    ...(action.check === 'roll'
      ? difficultyIssueCodes(action.difficulty, context.routed, context.difficultyTierIds)
      : []),
    ...adjustments.prerequisiteCodes(action.prerequisiteIds, context),
    ...statuses.statusActionCodes(action, context),
    ...circumstances.circumstanceRuleCodes(rules, context),
    ...(action.check === 'roll' && context.check.enabled && !context.routedCheckActive
      ? ['iterativeActionCheckUnavailable']
      : []),
  ];
}

/** Each material's options that parse; a material or option that does not is `iterativeInvalidEntry`'s. */
function parsedMaterialOptions(action) {
  if (!Array.isArray(action.materials)) return [];
  return action.materials
    .filter((material) => iterativeEntryFault('material', material) === null)
    .map((material) =>
      material.options.filter((option) => iterativeEntryFault('materialOption', option) === null)
    )
    .filter((options) => options.length > 0);
}

/**
 * The action's material rows, `{ record, code, entityKind, severity }`: `iterativeUnknownMaterial`,
 * and `iterativeMaterialCurrencyOff`, critical only when every option of one material is currency.
 */
function materialRows(action, { materialBasis }) {
  const materials = parsedMaterialOptions(action);
  if (materials.length === 0) return [];
  const row = (code, severity) => ({ record: action, code, entityKind: 'action', severity });
  const rows = [];
  if (materials.flat().some((option) => unknownMaterialOption(option, materialBasis))) {
    rows.push(row('iterativeUnknownMaterial', 'critical'));
  }
  if (!materialBasis.currencyEnabled && materials.flat().some(isCurrencyOption)) {
    const blocking = materials.some((options) => options.every(isCurrencyOption));
    rows.push(row('iterativeMaterialCurrencyOff', blocking ? 'critical' : 'warning'));
  }
  return rows;
}

/** One issue per code, in first-raised order. */
const uniqueCodes = (codes) => [...new Set(codes)];

/**
 * The first entry per code and step index, in first-raised order; an entry marked `perAction`
 * is kept once per action it names.
 */
function uniqueEntries(entries) {
  const seen = new Map();
  for (const entry of entries) {
    const key = `${entry.code}@${entry.stepIndex}${entry.perAction ? `@${entry.actionId}` : ''}`;
    if (!seen.has(key)) seen.set(key, entry);
  }
  return [...seen.values()];
}

/**
 * `entityKind` is `'counter'`, `'action'`, `'status'`, `'everySession'`, `'circumstance'`, or
 * `'system'` for the library as a whole.
 */
function libraryIssue(system, record, code, entityKind, severity = codeSeverity(code)) {
  return {
    kind: 'system',
    entityKind,
    entityId: record?.id ?? null,
    entityName: trimString(record?.label) || record?.id || trimString(system?.name) || 'system',
    severity,
    blocks: undefined,
    code,
    message: ITERATIVE_READINESS_MESSAGES[code],
    nav: { view: 'system-overview' },
  };
}

/** The name of each known component by id, for a row that would otherwise show the raw id. */
const componentNames = (system, references) => {
  const given = references?.components; // ratchet-exempt(world-scope): not-a-system
  return new Map(
    arrayOrEmpty(componentCatalogue(system, given)).map((component) => [
      component?.id,
      trimString(component?.name),
    ])
  );
};

/** Every library issue, each row `{ record, code, entityKind, severity? }` built alike. */
function libraryIssues(system, context, references) {
  const { library } = context;
  const issueOf = ({ record, code, entityKind, severity }) =>
    libraryIssue(system, record, code, entityKind, severity);
  return [
    ...(supplyPolicyOf(library).readable
      ? []
      : [libraryIssue(system, null, 'iterativeSessionSupplyInvalid', 'system')]),
    ...(iterativeLandingUnknown({
      check: context.check,
      actions: library.actions,
      routed: context.routed,
    })
      ? [libraryIssue(system, null, 'iterativeCheckLandingUnknown', 'system')]
      : []),
    ...arrayOrEmpty(library.counters).flatMap((counter) =>
      uniqueCodes(counterCodes(counter)).map((code) =>
        libraryIssue(system, counter, code, 'counter')
      )
    ),
    ...arrayOrEmpty(library.actions).flatMap((action) => [
      ...uniqueCodes(actionCodes(action, context)).map((code) =>
        libraryIssue(system, action, code, 'action')
      ),
      ...materialRows(action, context).map(issueOf),
    ]),
    ...[
      ...adjustments.adjustmentLibraryRows(context),
      ...startRules.startRuleLibraryRows(library, () => componentNames(system, references)),
      ...statuses.statusLibraryRows(context, (rules) => [
        ...libraryRuleCodes(rules, context),
        ...circumstances.circumstanceRuleCodes(rules, context),
      ]),
      ...circumstances.circumstanceLibraryRows(library),
    ].map(issueOf),
  ];
}

/** A fixed `start` outside the bounds the runtime clamp holds it to; inverted bounds are judged apart. */
function startOutOfBounds(instance, context) {
  const { start, startFormula } = instance;
  if (startFormula !== undefined || typeof start !== 'number' || !Number.isFinite(start)) {
    return false;
  }
  const { min, max } = effectiveBounds(
    arrayOrEmpty(context.library.counters).find((entry) => entry?.id === instance.counterId),
    instance
  );
  if (min !== null && max !== null && min > max) return false;
  return (min !== null && start < min) || (max !== null && start > max);
}

function instanceEntries(instance, context) {
  const counter = context.countersById.get(instance.counterId);
  const perRecipe = counter?.limit === 'perRecipe';
  const min = instance.min ?? counter?.min;
  const max = instance.max ?? counter?.max;
  const codes = [
    ...(counter ? [] : ['iterativeUnknownCounter']),
    ...(counterInstanceNumberFault(instance) ? ['iterativeInvalidNumber'] : []),
    ...(perRecipe && boundsInverted(min, max) ? ['iterativeBoundsInverted'] : []),
    ...(startOutOfBounds(instance, context) ? ['iterativeStartOutOfBounds'] : []),
  ];
  return codes.map((code) => addressedEntry(code, 'counterId', instance.counterId));
}

/** The library actions a step allows: every one under `all`, else the ones it names. */
function allowedActions(config, context) {
  const mode = config?.actions?.mode ?? 'all';
  if (mode === 'all') return arrayOrEmpty(context.library.actions);
  const ids = new Set(arrayOrEmpty(config?.actions?.actionIds));
  return arrayOrEmpty(context.library.actions).filter((action) => ids.has(action.id));
}

/** A step's action-list entries: the first id naming no library action, and an Only list naming none. */
function stepActionEntries(actions, references) {
  const ids = actions?.actionIds;
  const none = actions?.mode === 'only' && Array.isArray(ids) && ids.length === 0;
  return [
    ...unknownEntries(
      'iterativeUnknownAction',
      'actionId',
      arrayOrEmpty(ids),
      references.actionIds
    ),
    ...bareEntries(none ? ['iterativeNoAllowedActions'] : []),
  ];
}

function stepConfigEntries(config, references, context) {
  if (!config) return bareEntries(['iterativeNoSuccessRule']);
  const named = [
    ...arrayOrEmpty(config.hiddenCounterIds),
    ...arrayOrEmpty(config.lockedCounterIds),
  ];
  const roller = allowedActions(config, context).find((action) => action.check === 'roll');
  return [
    ...bareEntries([
      ...(arrayOrEmpty(config.success).length === 0 ? ['iterativeNoSuccessRule'] : []),
      ...(stepConfigFault(config) ? ['iterativeInvalidEntry'] : []),
    ]),
    ...stepActionEntries(config.actions, references),
    ...unknownEntries('iterativeUnknownCounter', 'counterId', named, references.counterIds),
    ...ruleEntries([...arrayOrEmpty(config.success), ...arrayOrEmpty(config.failure)], references),
    ...(roller && context.check.enabled && !context.routedCheckActive
      ? [addressedEntry('iterativeCheckUnavailable', 'actionId', roller.id)]
      : []),
  ];
}

function producedWhenEntries(group, references) {
  return arrayOrEmpty(group.producedWhen).flatMap((line) => {
    if (producedWhenLineFault(line)) return bareEntries(['iterativeInvalidEntry']);
    const misplaced = group.role === 'failure' && line.end === 'success';
    return [
      ...ruleEntries(line.rules, references),
      ...bareEntries(misplaced ? ['iterativeSuccessLineOnFailureGroup'] : []),
    ];
  });
}

const producesOnSuccess = (groups) =>
  groups.some((group) => arrayOrEmpty(group.producedWhen).some((line) => line?.end === 'success'));

/**
 * The recipe's Action Difficulty overrides: a list or an entry difficulty that does not parse, an
 * override naming no library action, and each override's difficulty codes, addressed to its action.
 */
function overrideEntries(recipe, context) {
  const overrides = recipe?.iterative?.actionDifficulty;
  if (overrides == null) return [];
  if (!Array.isArray(overrides)) return bareEntries(['iterativeInvalidEntry']);
  return overrides.flatMap((entry) => {
    if (difficultyFault(entry?.difficulty)) return bareEntries(['iterativeInvalidEntry']);
    const codes = difficultyIssueCodes(
      entry?.difficulty,
      context.routed,
      context.difficultyTierIds
    );
    return [
      ...(context.libraryActionIds.has(entry?.actionId)
        ? []
        : [
            {
              ...addressedEntry('iterativeUnknownAction', 'actionId', entry?.actionId),
              perAction: true,
            },
          ]),
      ...codes.map((code) => addressedEntry(code, 'actionId', entry?.actionId)),
    ];
  });
}

/** Whether the recipe authors explicit steps, which an iterative start needs Multi-step on to run. */
export const hasExplicitSteps = (recipe) => Array.isArray(recipe?.steps) && recipe.steps.length > 0;

/**
 * The `{ code, stepIndex, counterId?, actionId? }` entries a recipe raises: a step's own faults
 * carry its position in `recipe.steps`, and recipe-wide ones, or any on a recipe with no explicit
 * steps, carry `null`.
 */
function recipeEntries(recipe, system, context) {
  const instances = arrayOrEmpty(recipe?.iterative?.counters);
  const references = {
    counterIds: new Set(instances.map((instance) => instance.counterId)),
    actionIds: context.libraryActionIds,
    statusIds: context.libraryStatusIds,
  };
  const views = iterativeStepsOf(recipe);
  const multiStep = hasExplicitSteps(recipe);
  const entries = (list, stepIndex = null) => list.map((entry) => ({ ...entry, stepIndex }));
  const addressOf = (view) => (multiStep ? view.stepIndex : null);
  const finalView = views.at(-1);
  return [
    ...entries(bareEntries(instances.length === 0 ? ['iterativeNoCounters'] : [])),
    ...instances.flatMap((instance) => entries(instanceEntries(instance, context))),
    ...views.flatMap((view) =>
      stepConfigEntries(view.iterative, references, context).map((entry) => ({
        ...entry,
        stepIndex: entry.code === 'iterativeCheckUnavailable' ? null : addressOf(view),
      }))
    ),
    ...views.flatMap((view) =>
      entries(
        view.resultGroups.flatMap((g) => producedWhenEntries(g, references)),
        addressOf(view)
      )
    ),
    ...entries(
      bareEntries(
        multiStep && system?.features?.multiStepRecipes !== true ? ['iterativeMultiStepOff'] : []
      )
    ),
    ...entries(
      bareEntries(
        producesOnSuccess(finalView.resultGroups) ? [] : ['iterativeFinalStepProducesNothing']
      ),
      addressOf(finalView)
    ),
    ...entries(
      recipeExpressionCodes({
        library: context.library,
        instances,
        actions: views.flatMap((view) => allowedActions(view.iterative, context)),
        recipeValueIds: context.recipeValueIds,
        rollAnalyses: circumstanceRollAnalyses(context.library),
      })
    ),
    ...entries(overrideEntries(recipe, context)),
    ...adjustments.recipeReferenceEntries({ recipe, views, addressOf }, context),
    ...entries(startRules.startRuleEntries(recipe, context)),
    ...circumstances.recipeCircumstanceEntries({ views, addressOf }, context),
  ];
}

/** The label of the record `id` in `byId`, else the id itself. */
const nameOf = (byId, id) => trimString(byId.get(id)?.label) || id;

function recipeIssue(recipe, { code, stepIndex, counterId, actionId, severity: own }, context) {
  const severity = own ?? codeSeverity(code);
  return {
    stepId: stepIndex === null ? null : (recipe?.steps?.[stepIndex]?.id ?? null),
    stepIndex,
    kind: 'recipe',
    entityKind: 'recipe',
    entityId: recipe?.id ?? null,
    entityName: trimString(recipe?.name) || recipe?.id || 'recipe',
    severity,
    blocks: severity === 'critical' ? 'enable' : undefined,
    code,
    message: ITERATIVE_READINESS_MESSAGES[code],
    nav: { view: 'recipe-edit', tab: 'overview' },
    ...(counterId !== undefined && {
      counterId,
      counterName: nameOf(context.countersById, counterId),
    }),
    ...(actionId !== undefined && { actionId, actionName: nameOf(context.actionsById, actionId) }),
  };
}

function readinessContext(system, references, recipes) {
  const library = system?.iterative ?? {};
  const counters = arrayOrEmpty(library.counters);
  const routed = system?.craftingCheck?.routed;
  return {
    library,
    materialBasis: arrayOrEmpty(library.actions).some((action) => Array.isArray(action?.materials))
      ? worldMaterialBasisOf(system, references)
      : null,
    countersById: new Map(counters.map((counter) => [counter.id, counter])),
    actionsById: new Map(arrayOrEmpty(library.actions).map((action) => [action.id, action])),
    libraryCounterIds: new Set(counters.map((counter) => counter.id)),
    libraryActionIds: new Set(arrayOrEmpty(library.actions).map((action) => action.id)),
    libraryOutcomeIds: new Set(routedOutcomeTierOptions(routed).map((outcome) => outcome.id)),
    routedCheckActive: hasActiveCheck(routed),
    routed,
    check: normalizeIterativeCheck(library.check),
    difficultyTierIds: new Set(arrayOrEmpty(routed?.tiers).map((tier) => tier?.id)),
    characterPrerequisiteIds: adjustments.prerequisiteBasis(system, recipes, references),
    recipeValueIds: idSetOf(library.recipeValues),
    libraryStatusIds: idSetOf(library.statuses),
    libraryCircumstanceIds: circumstances.circumstanceIdsOf(library),
    circumstancesOn: circumstancesOn(library),
  };
}

/**
 * Every structural readiness issue of an `iterative` system, as `SystemValidationIssue`s, and
 * none for any other mode. A library newer than this build reports only that it is unsupported.
 * `references` may hold the `components` and `currencyUnits` materials are judged against, and
 * the `characterPrerequisites` union a Character Prerequisite id is judged against.
 */
export function evaluateIterativeReadiness(system, recipes, references = {}) {
  if (system?.resolutionMode !== 'iterative') return [];
  if (iterativeLibraryVersionUnsupported(system.iterative)) {
    return [libraryIssue(system, null, 'iterativeVersionUnsupported', 'system')];
  }
  const context = readinessContext(system, references, recipes);
  return [
    ...libraryIssues(system, context, references),
    ...arrayOrEmpty(recipes).flatMap((recipe) =>
      uniqueEntries(recipeEntries(recipe, system, context)).map((entry) =>
        recipeIssue(recipe, entry, context)
      )
    ),
  ];
}
