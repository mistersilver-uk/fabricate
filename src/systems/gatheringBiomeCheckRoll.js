/**
 * Rolls a gathering task's biome check term (`gatheringBiomeCheckTerm.js`) at the authority's
 * roll: each placed expression once, the totals combined under the place's biome modifier rule,
 * then placed as one mandatory `biome` benefit, as a Tool bonus is, outside the library selection.
 * No message is posted for the term; a secret check's formula names no biome.
 */
import { planModifierPlacement, SUM_OVER_EVALUATION } from './checkModifierRouter.js';
import { runFormulaPassFail, runFormulaProgressive, runFormulaRouted } from './checkRoll.js';
import { activeCheckEvaluation } from './checkTarget.js';
import { biomeRollPlan } from './gatheringBiomeCheckTerm.js';
import { aggregateBiomeModifierValues } from './gatheringRules.js';
import { appendToolBonusTerms } from './toolCheckBonus.js';

/** The term's label in a public roll's formula: fixed ASCII, as every appended term label is. */
export const BIOME_TERM_LABEL = 'Biome';

async function rolledTotal(formula, rollData) {
  try {
    const roll = await new globalThis.Roll(formula, rollData).evaluate({ allowInteractive: false });
    return Number.isFinite(Number(roll?.total)) ? Number(roll.total) : 0;
  } catch (error) {
    console.warn('Fabricate | A biome check term did not roll', error);
    return 0;
  }
}

/** Each expression of `plan` rolled once, the totals combined under its rule; null with none. */
export async function rollBiomeBenefit(plan, actor) {
  if (!plan || typeof globalThis.Roll !== 'function') return null;
  const rollData = actor?.getRollData?.() ?? actor?.system ?? {};
  const totals = [];
  for (const formula of plan.formulas) totals.push(await rolledTotal(formula, rollData));
  return aggregateBiomeModifierValues(totals, plan.aggregation);
}

/**
 * `formula` and `contributions` with the settled benefit placed as a Tool bonus is: a sum/over
 * formula gains its signed term, and the contribution rides the router's contributions.
 */
export function withBiomeBenefit({ formula, contributions = [], evaluation }, value, label) {
  const contribution = { source: 'biome', label, form: 'scalar', value };
  const { appendTerms } = planModifierPlacement({ evaluation, contributions: [contribution] });
  return {
    formula: appendToolBonusTerms(formula, appendTerms),
    contributions: [...contributions, contribution],
  };
}

/** A legacy runner's input with the task's benefit rolled and placed; unchanged with none. */
async function rollWithBiomeTerm(runner, task, input) {
  const value = await rollBiomeBenefit(biomeRollPlan(task), input.actor);
  if (!value) return runner(input);
  const evaluation = input.evaluation ?? input.rollOptions?.evaluation ?? SUM_OVER_EVALUATION;
  const read = { formula: input.formula, contributions: input.rollOptions?.toolContributions };
  const placed = withBiomeBenefit({ ...read, evaluation }, value, BIOME_TERM_LABEL);
  return runner({
    ...input,
    formula: placed.formula,
    rollOptions: { ...input.rollOptions, toolContributions: placed.contributions },
  });
}

export const rollPassFailCheck = (task, input) =>
  rollWithBiomeTerm(runFormulaPassFail, task, input);
export const rollRoutedCheck = (task, input) => rollWithBiomeTerm(runFormulaRouted, task, input);
export const rollProgressiveCheck = (task, input) =>
  rollWithBiomeTerm(runFormulaProgressive, task, input);

/** `preparation` with its private biome plan rolled and placed; a secret check labels nothing. */
async function rolledPreparation(preparation, actor) {
  const { biomeCheck, ...checkConfig } = preparation?.checkConfig ?? {};
  if (!biomeCheck) return preparation;
  const value = await rollBiomeBenefit(biomeCheck, actor);
  const label = preparation.secret === true ? '' : BIOME_TERM_LABEL;
  const read = { formula: preparation.rollFormula, contributions: checkConfig.toolContributions };
  const evaluation = activeCheckEvaluation(checkConfig);
  const placed = value ? withBiomeBenefit({ ...read, evaluation }, value, label) : read;
  return {
    ...preparation,
    rollFormula: placed.formula,
    checkConfig: { ...checkConfig, ...(value && { toolContributions: placed.contributions }) },
  };
}

/** The authority's prepared-check evaluator, rolling the biome plan first; a missing one stays. */
export function withBiomeTerm(evaluate) {
  if (typeof evaluate !== 'function') return evaluate;
  return async (preparation, actor, ...rest) =>
    evaluate(await rolledPreparation(preparation, actor), actor, ...rest);
}
