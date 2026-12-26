/**
 * The pieces a prepared check grades with, shared by `checkRoll.js`'s runners: the summed
 * evidence, the refusal before any roll, the options the roll takes from its capture, and
 * gathering's trigger facts.
 */

import { effectiveMargin } from './checkEvaluation.js';
import { effectiveTarget, sumGrading } from './checkRouting.js';
import { progressiveTargetRefusal } from './checkTarget.js';
import { preparedCountOptions } from './countCheck.js';

/** The executed evidence of a summed check: `target` is effective and `margin` benefit-positive. */
export function executedSumEvidence(total, target, comparison, direction = 'over') {
  return {
    product: 'sum',
    direction,
    comparison,
    target,
    margin: target === null ? null : effectiveMargin(total, target, direction),
    successes: null,
    cancelled: null,
  };
}

/** `data.dc` names only a fixed target; an attribute result carries its number in `data.target`. */
export function fixedDc(dc, grading) {
  return grading.source === 'fixed' ? dc : null;
}

/** A prepared check refuses progressive sum/under, and a blank sum/under formula, before any roll. */
export function preparedCheckRefusal(kind, evaluation, formula) {
  if (kind === 'progressive') return progressiveTargetRefusal(evaluation);
  const blank = String(formula ?? '').trim() === '';
  return blank && sumGrading(evaluation).direction === 'under' ? 'formula-empty' : null;
}

/**
 * Gathering's trigger facts for one graded total. `dcMargin` is the benefit-signed distance from
 * the DC anchor and its settled benefits, null where no DC grades the roll: Progressive, and a
 * Routed check on fixed bands. `appliedModifier` is what the roll captured, when it did.
 */
export function gradingFacts(kind, { config, grading, anchor, total, rolled }) {
  const anchored = kind !== 'progressive' && config.type !== 'fixed' && anchor !== null;
  const dc = Number(anchor);
  const target = effectiveTarget(dc, grading, rolled.modifierPlacement?.targetDelta);
  const dcMargin =
    anchored && Number.isFinite(dc) ? effectiveMargin(total, target, grading.direction) : null;
  return { dcMargin, appliedModifier: rolled.appliedModifier };
}

/**
 * The options a prepared check rolls with, every one from its prepare-time capture: the advantage
 * rule is the snapshot's, so a config edit between prepare and execute changes nothing.
 */
export function preparedRollOptions(
  preparation,
  { config, advantage, evaluation, count, kind, secret, anchor, rollMode, user }
) {
  return {
    flavor:
      preparation?.flavor ?? preparation?.publicPrompt?.label ?? config.label ?? 'Crafting check',
    rollMode: secret ? 'gmroll' : (rollMode ?? 'selfroll'),
    craftingModifier: config.craftingModifier ?? null,
    modifierChoice: config.modifierChoice ?? null,
    toolContributions: config.toolContributions ?? [],
    evaluation,
    advantage,
    speaker: preparation?.speaker ?? config.speaker ?? null,
    ...preparedCountOptions(count, { secret, kind, type: config.type }),
    // A pass/fail roll names its final target; a secret one never carries it.
    ...(kind === 'simple' && !secret && { flavorTarget: anchor }),
    // Gathering's prepared config asks the roll to keep its Applied Modifier; no other does.
    ...(config.captureAppliedModifier === true && { captureAppliedModifier: true }),
    reportVisibility: true,
    user,
  };
}
