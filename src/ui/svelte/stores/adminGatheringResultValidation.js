/**
 * The gathering task editor's result-set validation, the blocking errors a straight or
 * routed task's Save and Validation tab read. A result id may not repeat within one task, as it may
 * not within a recipe scope, because the editor and the award path address a result by its id.
 */
import { isChoiceGroup, Result } from '../../../models/Result.js';
import { failureSets, successSets } from '../../../systems/gatheringEngineInternals.js';
import {
  gatheringResultShapeErrors,
  gatheringSetShape,
} from '../../../systems/gatheringResultGroups.js';
import { routedTierGroupErrors } from '../../../systems/gatheringRoutedTierErrors.js';
import { resolvedComponentsFor } from '../../../systems/scopedEntityReads.js';
import { holdsBlankRoll, rollMissingText } from '../../../utils/blankRoll.js';
import { isSpendableCost } from '../../../utils/progressiveAward.js';
import { diceEngine } from '../../../utils/rollFormulaRollability.js';

import { groupLabelOf } from './gatheringResultSetLabel.js';

/** A fixed currency amount no unit can pay: a credit counts whole coins, as the award refuses. */
const fractionalCredit = (result) =>
  result?.kind === 'currency' && !result.quantityFormula && !Number.isSafeInteger(result.quantity);

/** The error strings for a task's result groups, `requireResult` demanding one in every group and
 *  `shape` what a set may hold (`gatheringSetShape`), a component alone when absent. */
export function validateGatheringResultGroups(
  groups,
  label,
  { requireResult = false, shape = {} } = {}
) {
  const list = Array.isArray(groups) ? groups : [];
  const errors = [];
  const seenIds = new Set();
  for (const [groupIndex, group] of list.entries()) {
    if (!group || typeof group !== 'object') {
      errors.push(`${label} result group ${groupIndex + 1} is invalid`);
      continue;
    }
    const groupLabel = groupLabelOf(group, groupIndex);
    const results = Array.isArray(group.results) ? group.results : [];
    if (requireResult && results.length === 0) {
      errors.push(`${label} result group "${groupLabel}" requires at least one result`);
    }
    for (const [resultIndex, result] of results.entries()) {
      const resultLabel = `${label} result group "${groupLabel}" result ${resultIndex + 1}`;
      const quantity = result?.quantity;
      const quantityValid =
        isChoiceGroup(result) ||
        (typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0);
      if (!quantityValid) {
        errors.push(`${resultLabel} quantity must be a positive finite number`);
      } else if (fractionalCredit(result)) {
        errors.push(`${resultLabel}: a currency amount must be a whole number`);
      }
      // `Result` owns the remaining field contract, and its legacy quantity default is applied
      // only after the raw check above so zero cannot become one; `Roll` is injected.
      if (result?.id && seenIds.has(result.id)) {
        errors.push(`${resultLabel} repeats the id of an earlier result`);
      }
      seenIds.add(result?.id);
      const candidate = Result.fromJSON({ ...result, quantity: quantityValid ? quantity : 1 });
      // What the start gate allows in this set, read from the one rule; never knowledge.
      for (const error of [
        ...gatheringResultShapeErrors(result, shape),
        ...candidate.validate({ Roll: diceEngine() }).errors,
      ]) {
        errors.push(`${resultLabel}: ${error}`);
      }
    }
  }
  return errors;
}

/**
 * The error strings for a Progressive task's award steps. The runtime refuses a task holding more
 * than one result set; the one it spends needs a step, each step a component, and each component a
 * DC the award loop can spend.
 */
function validateProgressiveSteps(groups, system, label) {
  if (groups.length > 1) {
    return [
      `${label} holds ${groups.length} result sets: it cannot be attempted until one result set is left`,
    ];
  }
  const steps = Array.isArray(groups[0]?.results) ? groups[0].results : [];
  if (steps.length === 0) return [`${label} needs at least one award step`];
  const components = resolvedComponentsFor(system);
  return steps.flatMap((step, index) => {
    const id = String(step?.componentId ?? step?.systemItemId ?? '').trim();
    if (isChoiceGroup(step)) {
      return gatheringResultShapeErrors(step, gatheringSetShape('progressive')).map(
        (error) => `${label} award step ${index + 1}: ${error}`
      );
    }
    if (step?.kind === 'currency') {
      return [
        `${label} award step ${index + 1} is a currency, which a Progressive step cannot award`,
      ];
    }
    if (!id) return [`${label} award step ${index + 1} needs a component`];
    const component = components.find((entry) => entry?.id === id);
    if (isSpendableCost(Number(component?.difficulty))) return [];
    const name = String(component?.name || id).trim();
    return [`${label} award step ${index + 1} needs a DC on its component "${name}"`];
  });
}

/**
 * The Save-blocking result errors of a task draft validated under `branch`: its result sets', then
 * one sentence, in `localize`'s words, for a Rolled amount left without a roll anywhere in it
 * (#3886). The editor keeps such a blank, and stored data loads without one. Its drop rules are
 * read under every branch, since only d100 keeps any, and the Validation tab names the rule or set.
 */
export function taskResultErrors(branch, task, system, label, localize) {
  const errors = taskResultSetErrors(branch, task?.resultGroups, system, label);
  if (!holdsBlankRoll([task?.dropRows, task?.resultGroups])) return errors;
  return [...errors, rollMissingText((key, fallback) => localize?.(key) || fallback)];
}

/** The Save-blocking result-set errors of a task validated under `branch`. Simple and d100 check
 * the Failure set a failed attempt awards, which may be empty; every other branch checks its
 * success sets, so a Failure set it keeps from another mode stays dormant. */
export function taskResultSetErrors(branch, resultGroups, system, label) {
  const groups = successSets({ resultGroups });
  if (branch === 'd100') {
    const failure = failureSets({ resultGroups });
    return [
      ...(failure.length > 1 ? [`${label} allows at most one Failure set`] : []),
      ...validateGatheringResultGroups(failure, label, { shape: gatheringSetShape(branch) }),
    ];
  }
  if (branch === 'straight' || branch === 'simple') {
    const shape = gatheringSetShape(branch);
    const failure = failureSets({ resultGroups });
    return [
      ...(groups.length === 1 ? [] : [`${label} Direct mode requires exactly one result group`]),
      ...(failure.length > 1 ? [`${label} allows at most one Failure set`] : []),
      ...validateGatheringResultGroups(groups, label, { requireResult: true, shape }),
      ...(branch === 'simple' ? validateGatheringResultGroups(failure, label, { shape }) : []),
    ];
  }
  if (branch === 'routed') {
    return [
      ...routedTierGroupErrors(groups, system, label),
      ...validateGatheringResultGroups(groups, label, { shape: gatheringSetShape(branch) }),
    ];
  }
  return branch === 'progressive' ? validateProgressiveSteps(groups, system, label) : [];
}
