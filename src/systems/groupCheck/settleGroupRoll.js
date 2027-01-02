/**
 * The group seam every check roll passes through (resolution-modes § Combined Group Result and
 * § Forced Group Disadvantage): a `group` option either replaces the roll with a combined result
 * or forces disadvantage on it; without one the roller runs untouched.
 */
import { stripRetiredModifierPlaceholder } from '../../utils/craftingCheckExpression.js';
import { numberOrNull } from '../../utils/scalars.js';
import { actorRollData } from '../checkTarget.js';
import { namedPoolRefusal } from '../countCheck.js';
import { countRollReport } from '../countDisplayEvidence.js';
import { resolvePool } from '../countEvaluation.js';

import { forcedDisadvantageApplies, forcedDisadvantageRule } from './forcedDisadvantage.js';

/**
 * Settles one roll. `group` is `{ replacesRoll?: { total, diceGroups?, targetDelta?, zeroPool? },
 * forceDisadvantage? }`, and `replacesRoll` wins. `roll(options)` is the roller without group
 * handling, called at most once; a replaced result posts nothing, hands nothing back and buys no
 * dice. A forced roll answers `groupDisadvantage`, false when the check cannot take it.
 */
export async function settleGroupRolled({ group, evaluation, formula, options = {}, roll, actor }) {
  if (!group) return roll(options);
  if (group.replacesRoll) return replacedRoll(group.replacesRoll, { evaluation, options, actor });
  if (group.forceDisadvantage !== true) return roll(options);
  const applies = forcedDisadvantageApplies({
    advantage: options.advantage,
    evaluation,
    authoredFormula: stripRetiredModifierPlaceholder(String(formula ?? '')),
  });
  const rolled = await roll({
    ...options,
    advantage: forcedDisadvantageRule(options.advantage),
    rollDecision: { ...options.rollDecision, advantage: applies ? 'disadvantage' : null },
  });
  if (!rolled?.engine || rolled.cancelled || rolled.refusal) return rolled;
  return { ...rolled, groupDisadvantage: applies };
}

/**
 * The inverse of `effectiveTarget`: the `targetDelta` that moves `anchor` to `desiredTarget`.
 * A roll-high check grades its anchor whatever the delta, so it answers 0.
 */
export function targetDeltaFor(anchor, grading, desiredTarget) {
  return grading?.direction === 'under' ? desiredTarget - anchor : 0;
}

/**
 * A combined result in the shape the graders read. A summed roll-under delta is evidenced as one
 * `group` benefit term; a count result takes its policy from the actor's resolved pool.
 */
function replacedRoll(replaces, { evaluation, options, actor }) {
  const targetDelta = numberOrNull(replaces.targetDelta) ?? 0;
  const rolled = {
    engine: true,
    total: numberOrNull(replaces.total) ?? 0,
    diceGroups: Array.isArray(replaces.diceGroups) ? replaces.diceGroups : [],
    resolvedFormula: null,
    modifierPlacement: { targetDelta },
    groupSettled: 'replaced',
  };
  if (evaluation?.product === 'count')
    return replacedCount(rolled, replaces, { evaluation, options, actor });
  const under = evaluation?.direction === 'under' && targetDelta !== 0;
  return {
    ...rolled,
    ...(under && { benefitTerms: [{ kind: 'benefit', value: targetDelta, source: 'group' }] }),
    ...(options.reportVisibility === true && { rollMode: options.rollMode ?? null }),
  };
}

function replacedCount(rolled, replaces, { evaluation, options, actor }) {
  const rollData = actorRollData(actor);
  const pool = resolvePool({ evaluation, thresholdMode: options.thresholdMode, rollData });
  if (!pool.ok) return { engine: true, refusal: namedPoolRefusal(pool, evaluation, rollData) };
  const zeroPool = replaces.zeroPool === true;
  const decision = { rollMode: options.rollMode, contributions: [] };
  return {
    ...rolled,
    policy: { ...pool.policy, zeroPool },
    zeroPool,
    countProjection: { successes: null, cancelled: null },
    ...countRollReport(options, { decision, evaluation, placement: null }),
  };
}
