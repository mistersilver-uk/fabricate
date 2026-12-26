/**
 * Gathering's GM-only trigger facts (`dcMargin`, `appliedModifier`), split off the authority
 * result on receipt and read only from the execution grant to the terminal plan.
 */

import { checkSlotForMode } from './checkModifierResolver.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';

/** `{ resolvedCheckResult, triggerFacts }`: the result without its facts, and the facts or null. */
export function splitTriggerFacts(result) {
  if (!result || typeof result !== 'object') {
    return { resolvedCheckResult: result ?? null, triggerFacts: null };
  }
  const { triggerFacts = null, ...resolvedCheckResult } = result;
  return { resolvedCheckResult, triggerFacts };
}

/** An unpersisted copy whose `data` adds the facts, for the trigger evaluator alone. */
export function conditionView(checkResult, facts) {
  if (!checkResult || !facts || typeof facts !== 'object') return checkResult ?? null;
  const { dcMargin = null, appliedModifier = null } = facts;
  return { ...checkResult, data: { ...checkResult.data, dcMargin, appliedModifier } };
}

/** The active gathering check's `checkBreakage`: the slot a rolling branch reads, none for d100
 * or a Simple attempt with no roll. */
export function gatheringCheckBreakage(system, task) {
  const slot = checkSlotForMode(runtimeResolutionBranch(task));
  return slot ? (system?.gatheringCraftingCheck?.[slot]?.checkBreakage ?? null) : null;
}
