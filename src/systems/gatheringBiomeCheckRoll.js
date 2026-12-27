/**
 * Rolls a gathering task's biome check term (`gatheringBiomeCheckTerm.js`) after the check's own
 * decision: each placed expression once, the totals combined under its system's Biome modifiers
 * rule (`biomeModifierAggregation`), then placed as one mandatory `biome` benefit, as a Tool bonus
 * is, outside the library selection. No message is posted for the term, and no prompt shows it:
 * a player may cancel a prompt, so the term rolls only once the player confirms. An expression
 * that does not roll refuses the check before it rolls, never counting as 0.
 */
import { planModifierPlacement, SUM_OVER_EVALUATION } from './checkModifierRouter.js';
import { runFormulaPassFail, runFormulaProgressive, runFormulaRouted } from './checkRoll.js';
import { activeCheckEvaluation, checkTargetRefusal } from './checkTarget.js';
import { biomeRollPlan } from './gatheringBiomeCheckTerm.js';
import { aggregateBiomeModifierValues } from './gatheringRules.js';
import { appendToolBonusTerms, isDecimalSafeTermValue } from './toolCheckBonus.js';

/** The term's label in a public roll's formula: fixed ASCII, as every appended term label is. */
export const BIOME_TERM_LABEL = 'Biome';

const UNROLLED = 'modifier-unrolled';

/** An expression's total, or null when it throws or does not total a number. */
async function rolledTotal(formula, rollData) {
  try {
    const roll = await new globalThis.Roll(formula, rollData).evaluate({ allowInteractive: false });
    const total = Number(roll?.total);
    return Number.isFinite(total) ? total : null;
  } catch (error) {
    console.warn('Fabricate | A biome check term did not roll', error);
    return null;
  }
}

/**
 * Each expression of `plan` rolled once, the totals combined under its rule: null with no plan
 * or no dice engine, NaN when any expression did not roll.
 */
export async function rollBiomeBenefit(plan, actor) {
  if (!plan || typeof globalThis.Roll !== 'function') return null;
  const rollData = actor?.getRollData?.() ?? actor?.system ?? {};
  const totals = [];
  for (const formula of plan.formulas) {
    const total = await rolledTotal(formula, rollData);
    if (total === null) return NaN;
    totals.push(total);
  }
  return aggregateBiomeModifierValues(totals, plan.aggregation);
}

/**
 * `formula` and `contributions` with the settled benefit placed as a Tool bonus is: a sum/over
 * formula gains its signed term, and the contribution rides the router's contributions. A value
 * the dice grammar cannot write, such as 0.5 or 1e-7, is skipped as a check modifier's is.
 */
export function withBiomeBenefit({ formula, contributions = [], evaluation }, value, label) {
  if (!isDecimalSafeTermValue(value) || Number(value) === 0) return { formula, contributions };
  const contribution = { source: 'biome', label, form: 'scalar', value: Number(value) };
  const { appendTerms } = planModifierPlacement({ evaluation, contributions: [contribution] });
  return {
    formula: appendToolBonusTerms(formula, appendTerms),
    contributions: [...contributions, contribution],
  };
}

/** A blind place's roll names no biome; any other carries the term's label. */
const termLabel = (task) => (task?.biomeCheck?.blind === true ? '' : BIOME_TERM_LABEL);

/** `input` with `value` placed, or the refusal for a term that did not roll. */
function placedInput(task, input, value) {
  if (Number.isNaN(value)) return { refusal: checkTargetRefusal(UNROLLED, input.label) };
  if (!value) return { input };
  const evaluation = input.evaluation ?? input.rollOptions?.evaluation ?? SUM_OVER_EVALUATION;
  const read = { formula: input.formula, contributions: input.rollOptions?.toolContributions };
  const placed = withBiomeBenefit({ ...read, evaluation }, value, termLabel(task));
  const rollOptions = { ...input.rollOptions, toolContributions: placed.contributions };
  return { input: { ...input, formula: placed.formula, rollOptions } };
}

const prompts = (options) =>
  options?.interactive === true && !options.rollDecision && typeof options.prompt === 'function';

/**
 * A legacy runner's input with the task's benefit rolled and placed; unchanged with none. A
 * prompted roll asks first with the formula as authored, then rolls the term and replays the
 * player's answer, so a cancel rolls nothing and the prompt never shows the term.
 */
async function rollWithBiomeTerm(runner, task, input) {
  const plan = biomeRollPlan(task);
  if (!plan) return runner(input);
  let answer = null;
  if (prompts(input.rollOptions)) {
    const asked = async (shown) => {
      answer = await input.rollOptions.prompt(shown);
      return { confirmed: false };
    };
    const declined = await runner({
      ...input,
      rollOptions: { ...input.rollOptions, prompt: asked },
    });
    if (!answer || answer.confirmed === false) return declined;
  }
  const settled = placedInput(task, input, await rollBiomeBenefit(plan, input.actor));
  if (settled.refusal) return settled.refusal;
  const { rollOptions } = settled.input;
  return runner({
    ...settled.input,
    rollOptions: answer ? { ...rollOptions, rollDecision: answer } : rollOptions,
  });
}

export const rollPassFailCheck = (task, input) =>
  rollWithBiomeTerm(runFormulaPassFail, task, input);
export const rollRoutedCheck = (task, input) => rollWithBiomeTerm(runFormulaRouted, task, input);
export const rollProgressiveCheck = (task, input) =>
  rollWithBiomeTerm(runFormulaProgressive, task, input);

/**
 * `preparation` with its private biome plan rolled and placed, or `{ refusal }` for a term that
 * did not roll. A secret check's roll posts GM-private and labels nothing.
 */
async function rolledPreparation(preparation, actor, label) {
  const { biomeCheck, ...checkConfig } = preparation?.checkConfig ?? {};
  if (!biomeCheck) return { preparation };
  const value = await rollBiomeBenefit(biomeCheck, actor);
  if (Number.isNaN(value)) return { refusal: checkTargetRefusal(UNROLLED, label) };
  const termName = preparation.secret === true ? '' : BIOME_TERM_LABEL;
  const read = { formula: preparation.rollFormula, contributions: checkConfig.toolContributions };
  const evaluation = activeCheckEvaluation(checkConfig);
  const placed = value ? withBiomeBenefit({ ...read, evaluation }, value, termName) : read;
  const contributions = placed.contributions ?? [];
  return {
    preparation: {
      ...preparation,
      rollFormula: placed.formula,
      checkConfig: {
        ...checkConfig,
        ...(contributions.length > 0 && { toolContributions: contributions }),
      },
    },
  };
}

/**
 * The authority's prepared-check evaluator, rolling the biome plan first; a missing one stays. A
 * term that does not roll answers the check's refusal, so the attempt spends nothing.
 */
export function withBiomeTerm(evaluate) {
  if (typeof evaluate !== 'function') return evaluate;
  return async (preparation, actor, ...rest) => {
    const label = rest[1]?.label ?? 'Gathering';
    const rolled = await rolledPreparation(preparation, actor, label);
    return rolled.refusal ?? evaluate(rolled.preparation, actor, ...rest);
  };
}
