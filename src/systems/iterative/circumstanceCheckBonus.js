/**
 * The circumstance check bonus (`resolution-modes` § Iterative Circumstances): the prepared-check
 * contribution, and the applied bonus read back from the evaluated result.
 */
import { CIRCUMSTANCE_TERM_LABEL } from '../toolCheckBonus.js';

import { currentCircumstance } from './circumstanceAdvance.js';

const SOURCE = 'circumstance';

/**
 * The scalar `circumstance` contribution, placed as a Tool bonus is and labelled `Circumstance`;
 * none while off or for a bonus of 0.
 */
export function circumstanceCheckContributions(stepTerms, state) {
  const checkBonus = currentCircumstance(stepTerms, state?.circumstanceId)?.checkBonus;
  if (!Number.isSafeInteger(checkBonus) || checkBonus === 0) return [];
  return [{ source: SOURCE, label: CIRCUMSTANCE_TERM_LABEL, form: 'scalar', value: checkBonus }];
}

const isCircumstance = (contribution) => contribution?.source === SOURCE;

/** `result` carrying the prepared check's circumstance contribution, which it otherwise lacks. */
export function withCircumstanceContribution(result, privateEvaluation) {
  const contributions = privateEvaluation?.checkConfig?.toolContributions;
  const contribution = Array.isArray(contributions) ? contributions.find(isCircumstance) : null;
  if (!contribution || result === null || typeof result !== 'object') return result;
  return { ...result, circumstanceContribution: { ...contribution } };
}

/** The circumstance bonus a resolved check applied, 0 when it carried none. */
export function appliedCircumstanceBonus(resolvedCheckResult) {
  const value = resolvedCheckResult?.circumstanceContribution?.value;
  return Number.isFinite(value) ? value : 0;
}
