/**
 * What a transparent task tells a player before the attempt: a Simple, Routed or Progressive
 * task's check card in the shape the crafting check card reads, what a Simple or Routed task's
 * outcomes give, and what a failed d100 attempt awards. The target comes from `gatheringCheckTarget`
 * alone, which reads the check's DC scope and the task's overrides, and the formula is resolved
 * with the modifier context the engine rolls with. Pure over its arguments; the Foundry-facing
 * formula resolver is injected.
 */
import { activeCheckEvaluation, isFixedSumOver } from '../../systems/checkTarget.js';
import { biomeTermUnreadFor } from '../../systems/gatheringBiomeCheckTerm.js';
import { gatheringCheckTarget } from '../../systems/gatheringCheckTarget.js';
import {
  failureSets,
  iterableToArray,
  stringOrNull,
  successSets,
} from '../../systems/gatheringEngineInternals.js';
import { runtimeResolutionBranch } from '../../systems/gatheringResolutionMode.js';
import { hasActiveCheck } from '../../systems/salvageCheckUsability.js';
import { activityPermitsFailureResults } from '../../utils/failureResultPolicy.js';

import { comparisonText, describeCheckTarget } from './checkDescriptor.js';
import { countFormulaDisplay, sumFormulaDisplay } from './craftingFormulaDisplay.js';
import { routedYieldTiers } from './gatheringRoutedTiers.js';
import { tierYield } from './journalYieldRows.js';

const ACTIVITY_KEY = 'FABRICATE.App.Nav.Gathering';

/** The adjustment `gatheringCheckTarget` applied to a character value, or null for none. */
function appliedAdjustment(resolved) {
  const term = iterableToArray(resolved?.terms).find(
    (entry) => entry?.kind === 'adjustment' || entry?.kind === 'multiplier'
  );
  return term ? term.value : null;
}

/**
 * The target facts: a DC and the words the roll prompt compares it with, a count's successes
 * needed, a named target, or why the target cannot be read. `anchor` is the resolved target, so
 * the descriptor adds no override. No held Tool is passed: gathering's prompt names no Tool bonus
 * on a target either.
 */
function targetFacts({ check, evaluation, resolved, actor, modifiers, localize }) {
  const attribute = evaluation.target?.source === 'attribute';
  if (!resolved.ok) {
    if (attribute && !actor) return {};
    const label = localize(ACTIVITY_KEY);
    return { target: { unresolved: localize('FABRICATE.Check.Roll.TargetUnresolved', { label }) } };
  }
  if (resolved.source === 'count') return { successesNeeded: resolved.target };
  if (isFixedSumOver(evaluation)) {
    return { dc: resolved.target, comparison: comparisonText(evaluation, check, localize) };
  }
  const target = describeCheckTarget({
    config: check,
    tier: { adjustment: appliedAdjustment(resolved), name: '' },
    evaluation,
    anchor: resolved.target,
    actor,
    modifiers,
    localize,
    activityKey: ACTIVITY_KEY,
  });
  return target ? { target } : {};
}

/** The crafting display's resolver signature over `resolveCheckFormulaDisplay`, whose fourth
 *  argument is the dice engine. */
const display = (resolve) => (formula, actor, context, evaluation) =>
  resolve(formula, actor, context, undefined, evaluation);

/** The formula line the check in `slot` shows for `task`, read with the attempt's modifiers. */
function formulaLine({ slot, task, system, actor, localize, resolveCheckFormula }) {
  const check = system?.gatheringCraftingCheck?.[slot] ?? {};
  const evaluation = activeCheckEvaluation(check);
  const rollFormula = typeof check.rollFormula === 'string' ? check.rollFormula.trim() : '';
  const read = { config: check, rollFormula, craftingActor: actor, system, recipe: task };
  const shown = evaluation.product === 'count' ? countFormulaDisplay : sumFormulaDisplay;
  const line = shown(
    { ...read, evaluation, activity: 'gathering' },
    { localize, resolveCheckFormula }
  );
  return { check, evaluation, rollFormula, line };
}

/**
 * Routed target facts: a DC with no comparison, the bands being measured from it; a count's
 * successes needed; a character value as Simple names it; nothing for fixed bands.
 */
function routedTargetFacts(read) {
  const { check, evaluation, resolved } = read;
  if (check?.type === 'fixed') return {};
  if (!resolved.ok || resolved.source === 'count' || evaluation.target?.source === 'attribute') {
    return targetFacts(read);
  }
  return { dc: resolved.target };
}

const TARGET_FACTS = { simple: targetFacts, routed: routedTargetFacts, progressive: () => ({}) };

/** What a Routed or Progressive roll is graded against, for a reader that tells them from a
 *  Simple pass or fail: its outcome tiers, or its award steps. */
const LADDERS = { routed: 'outcomes', progressive: 'steps' };

/** The check card for the check `slot` rolls, in the crafting check card's shape. A Progressive
 *  check names no target, its thresholds being the award steps'. */
function rollingCheck({ slot, task, system, actor, localize, resolveCheckFormula }) {
  const read = { slot, task, system, actor, localize, resolveCheckFormula };
  const { check, evaluation, rollFormula, line } = formulaLine(read);
  const { appliedModifiers = [], ...formula } = line;
  const resolved = slot === 'progressive' ? null : gatheringCheckTarget(check, task, actor);
  const facts = { check, evaluation, resolved, actor, modifiers: appliedModifiers, localize };
  return {
    rolls: true,
    ...(Object.hasOwn(LADDERS, slot) && { ladder: LADDERS[slot] }),
    dc: null,
    ...TARGET_FACTS[slot](facts),
    ...formula,
    skill: stringOrNull(check.skill),
    mandatory: true,
    optional: false,
    usable: hasActiveCheck(check, rollFormula),
  };
}

const ROLLED_SLOTS = new Set(['simple', 'routed', 'progressive']);

/**
 * Whether the check `task` rolls cannot be worked out for `actor`: its formula, read as the card
 * reads it, a placed biome expression, or, outside Progressive, its target. Only Simple with its
 * check on, Routed and Progressive roll one; with no acting character nothing is read.
 *
 * @param {{task: object, system: object, actor: ?object, localize: Function,
 *   resolve: Function, Roll?: Function}} args `resolve` is `resolveCheckFormulaDisplay`.
 */
export function checkUnworkable({
  task,
  system,
  actor,
  localize,
  resolve,
  Roll = globalThis.Roll,
}) {
  const slot = runtimeResolutionBranch(task);
  if (!ROLLED_SLOTS.has(slot) || !actor || typeof resolve !== 'function') return false;
  const read = { slot, task, system, actor, localize, resolveCheckFormula: display(resolve) };
  const { check, line } = formulaLine(read);
  if (line.formulaResolved === false || biomeTermUnreadFor(task, actor, Roll)) return true;
  return slot !== 'progressive' && gatheringCheckTarget(check, task, actor).ok !== true;
}

/**
 * The reason `task` cannot be attempted by `actor`, for its transparent row: its check cannot be
 * worked out for them, so the engine refuses the start. None for any other task.
 */
export function checkUnavailableReasons(args) {
  if (!checkUnworkable(args)) return [];
  const { localize } = args;
  const messageKey = 'FABRICATE.App.Gathering.Detail.CheckUnavailableDetail';
  return [{ code: 'CHECK_UNAVAILABLE', messageKey, message: localize(messageKey), data: null }];
}

/** One result as an outcome tier's yield, named from the system's components and the world's
 *  currency units; a choice group as one yield naming its members the same way. */
const resultYield =
  ({ components, localize, currencyUnits }) =>
  (result, index) =>
    tierYield(result, index, yieldReadOf(result, { components, localize, currencyUnits }));

/** `tierYield`'s read of `result` from the system's components and the world's currency units. */
function yieldReadOf(result, read) {
  const { components, localize, currencyUnits } = read;
  return {
    localize,
    units: () => currencyUnits?.() ?? [],
    mapped: () => {
      const component = components().get(stringOrNull(result?.componentId));
      const itemUuid = stringOrNull(result?.itemUuid);
      return {
        componentId: stringOrNull(result?.componentId),
        ...(itemUuid && { itemUuid }),
        name: stringOrNull(component?.name),
        img: stringOrNull(component?.img),
        amountLabel: stringOrNull(result?.quantityFormula),
      };
    },
    memberRead: (member) => yieldReadOf(member, read),
  };
}

/** Each result of `groups` as an outcome tier's yield. */
function setYields(groups, read) {
  return groups.flatMap((group) => iterableToArray(group?.results)).map(resultYield(read));
}

/** A card's check read, its resolver in the crafting display's signature. */
const checkRead = ({ task, system, actor, localize, resolve }) => ({
  task,
  system,
  actor,
  localize,
  resolveCheckFormula: display(resolve),
});

/**
 * `{ check, outcomes }` for a transparent Simple task. A task that does not roll sends `{ rolls: false }`
 * and its Success set; a rolling one also sends its Failure set, only where the failure policy
 * permits it and the task has one.
 *
 * @param {object} args
 * @param {object} args.task The composed task.
 * @param {object} args.system The crafting system.
 * @param {?object} args.actor The acting character.
 * @param {Function} args.localize
 * @param {Function} args.resolve `resolveCheckFormulaDisplay`, the formula display resolver.
 * @param {() => Map<string, object>} args.components The system's components by id.
 * @param {() => object[]} [args.currencyUnits] The world's currency units a credit is named by.
 */
export function simpleTaskCard({ task, system, actor, localize, resolve, ...names }) {
  const rolls = runtimeResolutionBranch(task) === 'simple';
  const read = { components: names.components, currencyUnits: names.currencyUnits, localize };
  const failure =
    rolls && activityPermitsFailureResults(system, 'gathering') ? failureSets(task) : [];
  return {
    check: rolls
      ? rollingCheck({ slot: 'simple', ...checkRead({ task, system, actor, localize, resolve }) })
      : { rolls: false },
    outcomes: {
      success: setYields(successSets(task), read),
      ...(failure.length > 0 && { failure: setYields(failure, read) }),
    },
  };
}

/**
 * A d100 task's Failure set as an outcome tier's yields, where the failure policy permits it, and
 * none otherwise: what a failed attempt awards, read as the award stage reads it. The caller
 * passes only a d100 task.
 *
 * @param {object} args `simpleTaskCard`'s task, system, `localize`, components and currency units.
 */
export function d100FailureYields({ task, system, localize, components, currencyUnits }) {
  if (!activityPermitsFailureResults(system, 'gathering')) return [];
  return setYields(failureSets(task), { components, currencyUnits, localize });
}

/**
 * `{ check, outcomes: { tiers } }` for a transparent Routed task: its check card and one tier per
 * outcome (`routedYieldTiers`), as the Journal previews them.
 *
 * @param {object} args `simpleTaskCard`'s arguments.
 */
export function routedTaskCard({ task, system, actor, localize, resolve, ...names }) {
  const read = { components: names.components, currencyUnits: names.currencyUnits, localize };
  const yieldOf = resultYield(read);
  return {
    check: rollingCheck({
      slot: 'routed',
      ...checkRead({ task, system, actor, localize, resolve }),
    }),
    outcomes: { tiers: routedYieldTiers({ task, system, localize, yieldOf }) },
  };
}

/**
 * `{ check }` for a transparent Progressive task: its formula and skill, and no target.
 *
 * @param {object} args `simpleTaskCard`'s task, system, actor, `localize` and `resolve`.
 */
export function progressiveTaskCheck(args) {
  return { check: rollingCheck({ slot: 'progressive', ...checkRead(args) }) };
}
