/**
 * Structural readiness for an `iterative` system (`resolution-modes` § Iterative Validation).
 * Recipe issues block enabling and never the system or its visibility; library issues block
 * nothing. Every rule and entry is judged by the same fault helpers the normalizers use, and a
 * material reference only against a component or currency basis that is known.
 */
import {
  iterativeStepsOf,
  producedWhenLineFault,
  STEP_ACTION_MODES,
  stepIdListFault,
} from '../../models/iterativeStepConfig.js';
import { buildRecipeActivationIssue } from '../../utils/recipeActivationMessages.js';
import { routedOutcomeTierOptions } from '../../utils/routedOutcomeKeywords.js';
import { arrayOrEmpty, isPlainObject, trimString } from '../../utils/scalars.js';
import { difficultyFault, normalizeIterativeCheck } from '../normalize/iterativeCheck.js';
import {
  ACTION_CHECKS,
  actionEntryFaults,
  actionListsHold,
  COUNTER_LIMITS,
  iterativeEntryFault,
  iterativeLibraryVersionUnsupported,
  RULE_COMBINES,
} from '../normalize/iterativeLibrary.js';
import { hasActiveCheck } from '../salvageCheckUsability.js';
import { resolvedComponentsFor } from '../scopedEntityReads.js';

import { difficultyIssueCodes } from './actionDifficulty.js';
import * as adjustments from './adjustmentReadiness.js';
import { effectiveBounds } from './attemptLibrary.js';
import { landedCheckSummary } from './checkLanding.js';
import * as circumstances from './circumstanceReadiness.js';
import {
  addressedEntry,
  bareEntries,
  libraryExpressionCodes,
  recipeExpressionCodes,
  ruleEntries,
  unknownEntries,
} from './expressionReadiness.js';
import { iterativeTermsSubset } from './iterativeTerms.js';
import { supplyPolicyOf } from './sessionSupply.js';
import * as startRules from './startRuleReadiness.js';
import * as statuses from './workpieceStatusReadiness.js';

/** Headless English per code; the manager localizes by `code`. */
export const ITERATIVE_READINESS_MESSAGES = Object.freeze({
  iterativeNoCounters: 'The recipe has no counters yet, so it needs iterative setup.',
  iterativeNoSuccessRule: 'A step has no success rule yet, so it needs iterative setup.',
  iterativeUnknownCounter: 'A counter reference names a counter that does not exist.',
  iterativeUnknownAction: 'An action reference names a crafting action that does not exist.',
  iterativeNoAllowedActions: "A step allows no actions, so it can't be worked.",
  iterativeInvalidNumber:
    'A counter start, start formula, bound or target, or a step’s recipe value, cannot be read.',
  iterativeBoundsInverted: 'A counter minimum is above its maximum.',
  iterativeStartOutOfBounds: 'A counter starts outside its minimum or maximum.',
  iterativeInvalidRule: 'A counter rule cannot be read.',
  iterativeInvalidEntry: 'An iterative setting cannot be read.',
  iterativeCheckUnavailable:
    'An allowed action rolls a check, but the routed crafting check has no roll formula.',
  iterativeMultiStepOff: 'The recipe has steps while multi-step recipes are turned off.',
  iterativeSuccessLineOnFailureGroup: 'The failure result set is produced when a step succeeds.',
  iterativeFinalStepProducesNothing: 'Nothing is produced when the final step succeeds.',
  iterativeUnknownCheckOutcome: 'An effect names a crafting-check outcome that does not exist.',
  iterativeVersionUnsupported: 'The iterative settings were made by a newer version of Fabricate.',
  iterativeInvalidExpression: 'An amount or start formula cannot be read as an expression here.',
  iterativeExplodeUnbounded: 'An exploding die in an expression can never stop.',
  iterativeExpressionBoundUnset:
    'An expression reads a counter minimum, maximum or target that is not set.',
  iterativeCheckFactWithoutCheck: 'An action with no check reads a check result in an effect.',
  iterativeUnknownMaterial: 'A material names a component or currency unit that does not exist.',
  iterativeMaterialCurrencyOff:
    "A material can be paid in currency while this system's currency is turned off.",
  iterativeSessionSupplyInvalid: 'This system’s session supply settings can’t be read.',
  iterativeCheckLandingUnknown:
    'The crafting check is turned off, but the outcome a rolling action lands on can’t be found.',
  iterativeUnknownDifficultyTier:
    'An action difficulty names a difficulty tier that does not exist.',
  iterativeDifficultyInvalidForKind:
    'An action difficulty’s custom adjustment isn’t valid for how the check adjusts its target.',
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
const hasNull = (record, keys) => keys.some((key) => record?.[key] === null);

function counterCodes(counter) {
  return [
    ...(COUNTER_LIMITS.includes(counter.limit) ? [] : ['iterativeInvalidEntry']),
    ...(hasNull(counter, ['min', 'max']) ? ['iterativeInvalidNumber'] : []),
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
  const { libraryCounterIds, tierIds } = context;
  const enumsHold =
    ACTION_CHECKS.includes(action.check) && RULE_COMBINES.includes(action.availability?.combine);
  const effects = arrayOrEmpty(action.effects);
  const targets = [
    ...arrayOrEmpty(action.costs).map((cost) => cost?.counterId),
    ...effects.map((effect) => effect?.target?.counterId),
  ];
  const outcomeIds = effects.flatMap((effect) => arrayOrEmpty(effect?.when?.checkOutcomeIds));
  const rules = [
    ...arrayOrEmpty(action.availability?.rules),
    ...effects.flatMap((effect) => arrayOrEmpty(effect?.when?.rules)),
  ];
  return [
    ...(enumsHold && actionListsHold(action) && actionEntryFaults(action).length === 0
      ? []
      : ['iterativeInvalidEntry']),
    ...(targets.some((id) => typeof id === 'string' && !libraryCounterIds.has(id))
      ? ['iterativeUnknownCounter']
      : []),
    ...(outcomeIds.some((id) => !tierIds.has(id)) ? ['iterativeUnknownCheckOutcome'] : []),
    ...libraryRuleCodes(rules, context),
    ...libraryExpressionCodes(action, context),
    ...difficultyIssueCodes(action.difficulty, context.routed, context.difficultyTierIds),
    ...adjustments.prerequisiteCodes(action.prerequisiteIds, context),
    ...statuses.statusActionCodes(action, context),
    ...circumstances.circumstanceRuleCodes(rules, context),
  ];
}

const isCurrency = (option) => option.match.type === 'currency';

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

/** A component the basis lacks, or a unit the world ladder lacks; an unknown basis vouches for none. */
export function unknownMaterialOption(option, { componentIds, unitIds }) {
  if (isCurrency(option)) return unitIds !== null && !unitIds.has(option.match.unit);
  return componentIds !== null && !componentIds.has(option.match.componentId);
}

/** Whether an option names what `basis` holds: a known component, or a unit with currency on. */
export const materialAvailable = (basis) => (option) =>
  !unknownMaterialOption(option, basis) && (!isCurrency(option) || basis.currencyEnabled);

/**
 * The action's material issues as `{ code, severity }`: `iterativeUnknownMaterial`, and
 * `iterativeMaterialCurrencyOff`, critical only when every option of one material is currency.
 */
function materialIssues(action, { materialBasis }) {
  const materials = parsedMaterialOptions(action);
  if (materials.length === 0) return [];
  const issues = [];
  if (materials.flat().some((option) => unknownMaterialOption(option, materialBasis))) {
    issues.push({ code: 'iterativeUnknownMaterial', severity: 'critical' });
  }
  if (!materialBasis.currencyEnabled && materials.flat().some(isCurrency)) {
    const blocking = materials.some((options) => options.every(isCurrency));
    issues.push({
      code: 'iterativeMaterialCurrencyOff',
      severity: blocking ? 'critical' : 'warning',
    });
  }
  return issues;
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

/** While the live check is off and an action rolls it, whether no Landing Outcome resolves. */
function landingUnknown({ library, check, routed }) {
  if (check.enabled) return false;
  const rolls = arrayOrEmpty(library.actions).some((action) => action?.check === 'roll');
  return rolls && landedCheckSummary(check, routed) === null;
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

function libraryIssues(system, context, references) {
  const { library } = context;
  return [
    ...(supplyPolicyOf(library).readable
      ? []
      : [libraryIssue(system, null, 'iterativeSessionSupplyInvalid', 'system')]),
    ...(landingUnknown(context)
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
      ...materialIssues(action, context).map(({ code, severity }) =>
        libraryIssue(system, action, code, 'action', severity)
      ),
    ]),
    ...[
      ...adjustments.adjustmentLibraryRows(context),
      ...startRules.startRuleLibraryRows(library, () => componentNames(system, references)),
    ].map(({ record, code, entityKind }) => libraryIssue(system, record, code, entityKind)),
    ...statuses.statusLibraryIssues(system, context, libraryIssue, (rules) => [
      ...libraryRuleCodes(rules, context),
      ...circumstances.circumstanceRuleCodes(rules, context),
    ]),
    ...circumstances
      .circumstanceLibraryRows(library)
      .map(({ record, code, severity }) =>
        libraryIssue(system, record, code, 'circumstance', severity)
      ),
  ];
}

/** A fixed `start` outside the bounds the runtime clamp holds it to; inverted bounds are judged apart. */
function startOutOfBounds(instance, context) {
  const { start, startFormula } = instance;
  if (startFormula !== undefined || typeof start !== 'number' || !Number.isFinite(start)) {
    return false;
  }
  const { min, max } = effectiveBounds(instance.counterId, {
    counters: context.library.counters,
    instances: [instance],
  });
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
    ...(hasNull(instance, ['start', 'startFormula', 'min', 'max', 'target'])
      ? ['iterativeInvalidNumber']
      : []),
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

/** `true` when the step's `actions` object, its mode and its three id lists all parse. */
function stepEntriesHold(config) {
  const lists = [config.actions?.actionIds, config.hiddenCounterIds, config.lockedCounterIds];
  return (
    isPlainObject(config.actions) &&
    STEP_ACTION_MODES.includes(config.actions.mode) &&
    !lists.some(stepIdListFault)
  );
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
      ...(stepEntriesHold(config) ? [] : ['iterativeInvalidEntry']),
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

/** The world currency ladder's units, or `null` when no currency store answers. */
function worldCurrencyUnits() {
  const units = globalThis.game?.fabricate?.getCurrencyConfigStore?.()?.get()?.units;
  return Array.isArray(units) ? units : null;
}

const idSetOf = (records) => new Set(arrayOrEmpty(records).map((record) => record?.id));

/** The given component records, else the system's read seam, else `null` when none vouches. */
function componentCatalogue(system, components) {
  const systemHolds = Array.isArray(system?.components); // ratchet-exempt(world-scope): guard
  return components ?? (systemHolds ? resolvedComponentsFor(system) : null);
}

/**
 * What a material may name: the given `components` and `currencyUnits`, else the system's read
 * seam and the world ladder; a set is `null` when nothing vouches for it.
 */
export function materialBasisOf(system, { components, currencyUnits } = {}) {
  const catalogue = componentCatalogue(system, components);
  const units = currencyUnits ?? worldCurrencyUnits();
  return {
    componentIds: catalogue ? idSetOf(catalogue) : null,
    unitIds: units ? idSetOf(units) : null,
    currencyEnabled: system?.requirements?.currency?.enabled === true,
  };
}

function readinessContext(system, references, recipes) {
  const library = system?.iterative ?? {};
  const counters = arrayOrEmpty(library.counters);
  const routed = system?.craftingCheck?.routed;
  return {
    library,
    materialBasis: arrayOrEmpty(library.actions).some((action) => Array.isArray(action?.materials))
      ? materialBasisOf(system, references)
      : null,
    countersById: new Map(counters.map((counter) => [counter.id, counter])),
    actionsById: new Map(arrayOrEmpty(library.actions).map((action) => [action.id, action])),
    libraryCounterIds: new Set(counters.map((counter) => counter.id)),
    libraryActionIds: new Set(arrayOrEmpty(library.actions).map((action) => action.id)),
    tierIds: new Set(routedOutcomeTierOptions(routed).map((tier) => tier.id)),
    routedCheckActive: hasActiveCheck(routed),
    routed,
    check: normalizeIterativeCheck(library.check),
    difficultyTierIds: new Set(arrayOrEmpty(routed?.tiers).map((tier) => tier?.id)),
    characterPrerequisiteIds: adjustments.prerequisiteBasis(system, recipes, references),
    recipeValueIds: idSetOf(library.recipeValues),
    libraryStatusIds: idSetOf(library.statuses),
    libraryCircumstanceIds: circumstances.circumstanceIdsOf(library),
    circumstancesOn: circumstances.circumstancesOn(library),
  };
}

/**
 * Every structural readiness issue of an `iterative` system, as `SystemValidationIssue`s, and
 * none for any other mode. A library newer than this build reports only that it is unsupported.
 * `references` may hold the `components` and `currencyUnits` materials are judged against.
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

/** A predicate on the action ids a recipe's steps allow: every one unless each step names its own. */
function recipeAllowsAction(recipe) {
  const configs = iterativeStepsOf(recipe).map((view) => view.iterative);
  if (configs.some((config) => config?.actions?.mode !== 'only')) return () => true;
  const named = new Set(configs.flatMap((config) => arrayOrEmpty(config.actions.actionIds)));
  return (actionId) => named.has(actionId);
}

/** The system-wide codes that refuse every new start, whatever the recipe. */
const SYSTEM_START_BLOCKERS = new Set([
  'iterativeVersionUnsupported',
  'iterativeSessionSupplyInvalid',
  'iterativeCheckLandingUnknown',
  ...adjustments.ADJUSTMENT_START_BLOCKERS,
]);

/**
 * The critical issues that refuse a new start of `recipe`: its own recipe-scoped ones, those on an
 * action one of its steps allows, on a counter its Counter Instances use or the terms subset
 * of `system` carries, or on a Modifier whose `from` matches such an action, the status and
 * every-session ones `statusStartBlocks` names, every circumstance one, and the system-wide
 * {@link SYSTEM_START_BLOCKERS}.
 */
export function iterativeStartBlockers(issues, recipe, system = null) {
  const allows = recipeAllowsAction(recipe);
  const subset = iterativeTermsSubset(recipe, system?.iterative);
  const carried = new Set([
    ...arrayOrEmpty(recipe?.iterative?.counters).map((entry) => entry?.counterId),
    ...subset.counters.map((counter) => counter.id),
  ]);
  const adjusted = adjustments.carriedAdjustmentIds(system?.iterative, subset.actions);
  return arrayOrEmpty(issues).filter((issue) => {
    if (issue?.severity !== 'critical') return false;
    if (SYSTEM_START_BLOCKERS.has(issue.code)) return true;
    if (issue.entityKind === 'actionAdjustment') return adjusted.has(issue.entityId);
    if (statuses.STATUS_ENTITY_KINDS.has(issue.entityKind)) {
      return statuses.statusStartBlocks(issue, recipe, system);
    }
    if (issue.entityKind === 'circumstance') return true;
    if (issue.entityKind === 'recipe') return issue.entityId === recipe?.id;
    if (issue.entityKind === 'counter') return carried.has(issue.entityId);
    return issue.entityKind === 'action' && allows(issue.entityId);
  });
}
