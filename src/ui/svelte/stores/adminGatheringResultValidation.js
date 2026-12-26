/**
 * The gathering task editor's result-set validation, the blocking errors a straight or
 * routed task's Save and Validation tab read. A result id may not repeat within one task, as it may
 * not within a recipe scope, because the editor and the award path address a result by its id.
 */
import { Result } from '../../../models/Result.js';
import { failureSets, successSets } from '../../../systems/gatheringEngineInternals.js';
import { routedTierGroupErrors } from '../../../systems/gatheringRoutedTierErrors.js';
import { resolvedComponentsFor } from '../../../systems/scopedEntityReads.js';
import { isSpendableCost } from '../../../utils/progressiveAward.js';
import { diceEngine } from '../../../utils/rollFormulaRollability.js';

/** The error strings for a task's result groups, `requireResult` demanding one in every group. */
export function validateGatheringResultGroups(groups, label, { requireResult = false } = {}) {
  const list = Array.isArray(groups) ? groups : [];
  const errors = [];
  const seenIds = new Set();
  for (const [groupIndex, group] of list.entries()) {
    if (!group || typeof group !== 'object') {
      errors.push(`${label} result group ${groupIndex + 1} is invalid`);
      continue;
    }
    const groupLabel = String(group.name || '').trim() || group.id || groupIndex + 1;
    const results = Array.isArray(group.results) ? group.results : [];
    if (requireResult && results.length === 0) {
      errors.push(`${label} result group "${groupLabel}" requires at least one result`);
    }
    for (const [resultIndex, result] of results.entries()) {
      const resultLabel = `${label} result group "${groupLabel}" result ${resultIndex + 1}`;
      const quantity = result?.quantity;
      const quantityValid =
        typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0;
      if (!quantityValid) {
        errors.push(`${resultLabel} quantity must be a positive finite number`);
      }
      // `Result` owns the remaining field contract, and its legacy quantity default is applied
      // only after the raw check above so zero cannot become one; `Roll` is injected.
      if (result?.id && seenIds.has(result.id)) {
        errors.push(`${resultLabel} repeats the id of an earlier result`);
      }
      seenIds.add(result?.id);
      const candidate = Result.fromJSON({ ...result, quantity: quantityValid ? quantity : 1 });
      for (const error of candidate.validate({ Roll: diceEngine() }).errors) {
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
    if (!id) return [`${label} award step ${index + 1} needs a component`];
    const component = components.find((entry) => entry?.id === id);
    if (isSpendableCost(Number(component?.difficulty))) return [];
    const name = String(component?.name || id).trim();
    return [`${label} award step ${index + 1} needs a DC on its component "${name}"`];
  });
}

/** The Save-blocking result-set errors of a task validated under `branch`. Simple keeps a Failure
 * set beside its one success set, and d100 checks the Failure set a failed attempt awards; every
 * other branch checks its success sets. */
export function taskResultSetErrors(branch, resultGroups, system, label) {
  const groups = successSets({ resultGroups });
  if (branch === 'd100') {
    const failure = failureSets({ resultGroups });
    return [
      ...(failure.length > 1 ? [`${label} allows at most one Failure set`] : []),
      ...validateGatheringResultGroups(failure, label),
    ];
  }
  if (branch === 'straight' || branch === 'simple') {
    const extraFailureSets = failureSets({ resultGroups }).length > 1;
    return [
      ...(groups.length === 1 ? [] : [`${label} Direct mode requires exactly one result group`]),
      ...(extraFailureSets ? [`${label} allows at most one Failure set`] : []),
      ...validateGatheringResultGroups(groups, label, { requireResult: true }),
    ];
  }
  if (branch === 'routed') {
    return [
      ...routedTierGroupErrors(groups, system, label),
      ...validateGatheringResultGroups(groups, label),
    ];
  }
  return branch === 'progressive' ? validateProgressiveSteps(groups, system, label) : [];
}
