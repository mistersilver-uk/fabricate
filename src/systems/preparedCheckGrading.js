/**
 * The pieces a prepared check grades with, shared by `checkRoll.js`'s runners: the summed
 * evidence and its target terms, the refusal before any roll, the options the roll takes from its
 * capture, gathering's trigger facts, and the grading of a prepared total.
 */

import { compareToTarget, effectiveMargin } from './checkEvaluation.js';
import {
  classifyCheckTotal,
  effectiveTarget,
  resolveForcedOutcome,
  sumGrading,
} from './checkRouting.js';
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
    // Only the preparation's own decision policy carries `group`; a check config's settings never do.
    ...(preparation?.decisionPolicy?.group && { group: preparation.decisionPolicy.group }),
    ...preparedCountOptions(count, { secret, kind, type: config.type }),
    // A pass/fail roll names its final target; a secret one never carries it.
    ...(kind === 'simple' && !secret && { flavorTarget: anchor }),
    // Gathering's prepared config asks the roll to keep its Applied Modifier; no other does.
    ...(config.captureAppliedModifier === true && { captureAppliedModifier: true }),
    reportVisibility: true,
    user,
  };
}

/**
 * `data.targetTerms` outside sum/over/fixed: the resolved target's terms, else its
 * anchor, then the rolled tier's step, then the settled scalar benefits. Folded in order with
 * `preRolls` they reproduce `data.target`. A term is `{ kind, value, source?, label? }`, `label`
 * naming the tier of an adjustment. `data.targetSource` names the anchor's source; a character
 * value also records its typed formula and the character's name, so results never re-read them.
 */
export function targetTermsEvidence({
  grading,
  target,
  anchor,
  baseTerms,
  tierTerm = null,
  rolled,
  evaluation,
  actor,
}) {
  if (target === null || (grading.direction === 'over' && grading.source === 'fixed')) return {};
  const base =
    Array.isArray(baseTerms) && baseTerms.length > 0
      ? baseTerms
      : [{ kind: 'anchor', value: anchor }];
  const benefits = grading.direction === 'under' ? (rolled?.benefitTerms ?? []) : [];
  return {
    targetSource: grading.source,
    ...attributeTargetFacts(grading, evaluation, actor),
    targetTerms: [
      ...base.map(({ kind, value, label }) => ({ kind, value, ...(label && { label }) })),
      ...(tierTerm ? [tierTerm] : []),
      ...benefits.map(({ kind, value, source }) => ({ kind, value, source })),
    ],
  };
}

/** A character-value target's typed formula and the name of the character it was read from. */
function attributeTargetFacts(grading, evaluation, actor) {
  if (grading.source !== 'attribute') return {};
  const expression = String(evaluation?.target?.expression ?? '').trim();
  const name = typeof actor?.name === 'string' ? actor.name.trim() : '';
  return {
    ...(expression && { targetExpression: expression }),
    ...(name && { targetActor: name }),
  };
}

/** The relative tier the roll matched, before forcing or steps, as its target term; its
 * threshold is the executed target, so forced and stepped outcomes keep it. */
export function rolledTierTerm(grading, classifyInput) {
  const { matched } = classifyCheckTotal({ ...classifyInput, triggers: [], minOutcomeId: null });
  if (!matched) return null;
  const label = typeof matched.name === 'string' && matched.name ? { label: matched.name } : {};
  if (grading.multiply) return { kind: 'multiplier', value: Number(matched.adjustment), ...label };
  const step = Number(matched.dc);
  return { kind: 'adjustment', value: grading.direction === 'under' ? 0 - step : step, ...label };
}

/** A routed result's trigger evidence: a forced disposition and a real tier step. */
export function routedTriggerEvidence({ forcedDisposition, tierStepApplied }) {
  return {
    ...(forcedDisposition && { forcedOutcome: forcedDisposition }),
    ...(tierStepApplied && { tierStepApplied }),
  };
}

/** Grades a prepared total as the matching runner does, against the captured anchor. */
export function gradePreparedTotal(
  kind,
  { config, evaluation, anchor, rolled, total, diceGroups, secret, actor }
) {
  const grading = sumGrading(evaluation);
  const targetDelta = rolled.modifierPlacement?.targetDelta;
  const triggers = config.checkBreakage?.triggers ?? config.triggers ?? [];
  const comparison = config.thresholdMode === 'exceed' ? 'exceed' : 'meet';
  const terms = (target, tierTerm) =>
    secret
      ? {}
      : targetTermsEvidence({
          grading,
          target,
          anchor,
          baseTerms: config.targetTerms,
          tierTerm,
          rolled,
          evaluation,
          actor,
        });
  const facts = gradingFacts(kind, { config, grading, anchor, total, rolled });
  if (kind === 'routed') {
    const classifyInput = {
      type: config.type,
      total,
      dc: anchor,
      comparison,
      relativeOutcomes: config.relativeOutcomes,
      fixedOutcomes: config.fixedOutcomes,
      triggers,
      diceGroups,
      clampToNearest: config.clampToNearest !== false,
      minOutcomeId: config.minOutcomeId ?? null,
      evaluation,
      targetDelta,
      conditionFacts: facts,
    };
    const classified = classifyCheckTotal(classifyInput);
    const tierTerm = classified.target === null ? null : rolledTierTerm(grading, classifyInput);
    return {
      facts,
      success: classified.success,
      outcome: classified.matched?.name ?? null,
      value: total,
      data: {
        type: config.type,
        ...executedSumEvidence(total, classified.target, classified.comparison, grading.direction),
        ...terms(classified.target, tierTerm),
        outcomeId: classified.matched?.id ?? null,
        success: classified.success,
        breakTools: classified.breakTools,
        ...routedTriggerEvidence(classified),
        ...(classified.minTierFailed && {
          minTierFailed: true,
          blockedOutcomeId: classified.blockedOutcomeId,
        }),
      },
    };
  }
  const forced = resolveForcedOutcome(triggers, { total, diceGroups, facts });
  if (kind === 'progressive') {
    let value = total;
    if (forced?.disposition === 'success') value = Number.MAX_SAFE_INTEGER;
    if (forced?.disposition === 'failure') value = 0;
    return {
      facts,
      success: true,
      outcome: null,
      value,
      data: {
        ...executedSumEvidence(total, null, null),
        value,
        ...(forced && { forcedOutcome: forced.disposition }),
      },
    };
  }
  const target = effectiveTarget(Number(anchor), grading, targetDelta);
  const success = forced
    ? forced.disposition === 'success'
    : compareToTarget(total, target, comparison, grading.direction);
  return {
    facts,
    success,
    outcome: success ? 'pass' : 'fail',
    value: total,
    data: {
      ...executedSumEvidence(total, target, comparison, grading.direction),
      ...terms(target, null),
      ...(forced && { forcedOutcome: forced.disposition }),
    },
  };
}
