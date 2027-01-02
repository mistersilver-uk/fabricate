/**
 * One group roll as the group odds read it: the preview plan for a subject's check, its listed
 * outcomes as scores (higher is always better), forced disadvantage, and grading by the engine's
 * own graders. Triggers are ignored: every plan is built with none.
 *
 * A score is the total on a roll-high check, how far the total landed under its target on a
 * roll-under check, and the net on a count check.
 */
import { resolveAdvantageOffer } from '../../systems/checkAdvantage.js';
import {
  makeRollDataExpressionResolver,
  resolveCheckModifierContribution,
} from '../../systems/checkModifierResolver.js';
import { gradeCountPassFail, gradeCountRouted } from '../../systems/countCheckRoll.js';
import { forcedDisadvantageRule } from '../../systems/groupCheck/forcedDisadvantage.js';
import { targetDeltaFor } from '../../systems/groupCheck/settleGroupRoll.js';
import {
  findKeepGroup,
  stripRetiredModifierPlaceholder,
} from '../../utils/craftingCheckExpression.js';
import { resolveProgressiveAward } from '../../utils/progressiveAward.js';
import {
  describeFormulaEnumerability,
  enumeratePassFailOdds,
  enumerateRoutedOdds,
} from '../svelte/apps/manager/checks/checkOdds.js';
import {
  buildPreviewCheckArgs,
  previewCharacter,
} from '../svelte/apps/manager/checks/checkPreview.js';
import {
  previewAbstention,
  previewEnumeration,
} from '../svelte/apps/manager/checks/checkPreviewModel.js';

import { certain, join, keptFace } from './groupOddsMath.js';

const CHECK_KEYS = Object.freeze({ crafting: 'craftingCheck', salvage: 'salvageCraftingCheck' });
const PLAIN_INTEGER = /^[+-]?\s*\d+$/u;

/** A refusal: the odds of this roll are unknown, for `reason`. */
export const unknown = (reason) => ({ ok: false, reason });

/** A check whose picks are the player's is read at its best: the highest picks, as many as allowed. */
function withBestPicks(system, kind) {
  const key = CHECK_KEYS[kind];
  const check = system[key] ?? {};
  if (check.defaultModifierPolicy !== 'playerPicks') return system;
  const count = check.maxModifierPicks ?? 1;
  return {
    ...system,
    [key]: { ...check, defaultModifierPolicy: 'highest', highestModifierCount: count },
  };
}

/** The system with the check's eligible modifiers narrowed to a stage's subset (null keeps all). */
function withModifierSubset(system, kind, modifierIds) {
  if (!Array.isArray(modifierIds)) return system;
  const key = CHECK_KEYS[kind];
  const check = system[key] ?? {};
  const kept = (check.defaultModifierIds ?? []).filter((id) => modifierIds.includes(id));
  return { ...system, [key]: { ...check, defaultModifierIds: kept } };
}

/** The check's own advantage offer when disadvantage is forced, and whether it takes effect. */
export function forcedOffer(draft, evaluation, Roll) {
  const offer = resolveAdvantageOffer({
    advantage: forcedDisadvantageRule(draft?.advantage),
    evaluation,
    authoredFormula: stripRetiredModifierPlaceholder(String(draft?.rollFormula ?? '')),
    Roll,
  });
  return offer.disadvantage === true ? offer : null;
}

/**
 * The preview plan for one roll of a subject's check. `modifierIds` is a stage's subset,
 * `help` the scalar a modifier help adds, and `forced` whether disadvantage is forced.
 */
export function buildRollPlan({ context, modifierIds = null, help = 0, forced = false }) {
  const { system, kind, subject, actor, slot, draft, record, Roll } = context;
  const toolTerms = help === 0 ? [] : [{ value: help, label: 'Group' }];
  const offer = forced ? forcedOffer(draft, context.evaluation, Roll) : null;
  if (offer?.kind === 'count') toolTerms.push({ value: -offer.detail.dice, label: 'Disadvantage' });
  const quiet = { ...draft, checkBreakage: { ...draft.checkBreakage, triggers: [] } };
  const plan = buildPreviewCheckArgs({
    activity: kind,
    mode: slot,
    draft: quiet,
    system: withModifierSubset(withBestPicks(system, kind), kind, modifierIds),
    subject,
    actor,
    record,
    toolTerms,
  });
  return { plan, offer };
}

/** Why a plan's odds cannot be known before any roll is listed, or null. */
function planRefusal(plan, draft) {
  if (!plan.kind) return 'no-check';
  if (draft?.dcMode === 'dynamic') return 'macro-dc';
  const count = plan.evaluation.product === 'count';
  if (!count && plan.kind !== 'progressive' && plan.evaluation.target?.source === 'attribute') {
    return 'character-dc';
  }
  if (!count && plan.kind !== 'progressive' && plan.target?.ok !== true) return 'target-unresolved';
  return null;
}

const familyOf = (plan) => {
  if (plan.evaluation.product === 'count') return 'count';
  return plan.evaluation.direction === 'under' ? 'under' : 'over';
};

/** The bonus die a forced roll subtracts, as a distribution of what it takes away. */
function bonusTaken(offer, Roll) {
  const expression = offer.detail.expression;
  if (PLAIN_INTEGER.test(expression)) return certain(Number(expression.replaceAll(/\s/gu, '')));
  const listed = describeFormulaEnumerability(expression, null, { Roll });
  if (!listed.enumerable) return null;
  const taken = new Map();
  for (const outcome of listed.outcomes) {
    taken.set(outcome.total, (taken.get(outcome.total) ?? 0) + 1 / listed.outcomes.length);
  }
  return taken;
}

/** Each outcome's score, with the first die replaced by the kept die of a forced keep. */
function keepScores(plan, family, keep, listed) {
  const group = findKeepGroup(stripRetiredModifierPlaceholder(keep.formula));
  const first = listed.dice[0];
  if (!group.ok || group.number !== 1 || group.referenceFirst || first?.faces !== group.faces) {
    return null;
  }
  const kept = keptFace(group.faces, 1 + keep.extraDice, family === 'over');
  const scores = new Map();
  const weight = 1 / listed.outcomes.length;
  for (const outcome of listed.outcomes) {
    const face = outcome.diceGroups[0].results[0];
    for (const [keptValue, p] of kept) {
      const total = outcome.total - face + keptValue;
      const score = family === 'under' ? plan.args.dc + (outcome.targetDelta ?? 0) - total : total;
      scores.set(score, (scores.get(score) ?? 0) + weight * p);
    }
  }
  return scores;
}

/**
 * One roll's score distribution, `{ ok: true, scores }` or `{ ok: false, reason }`.
 * A count roll's zero pool scores 0.
 */
export function scoreSpread({ context, built, budget }) {
  const { plan, offer } = built;
  const { actor, draft, Roll } = context;
  const refusal = planRefusal(plan, draft);
  if (refusal) return unknown(refusal);
  const character = previewCharacter(actor);
  const abstention = previewAbstention(plan, character);
  const listed = previewEnumeration(plan, abstention, { Roll });
  if (listed.enumerable !== true) return unknown(listed.reason);
  const family = familyOf(plan);
  if (family === 'count') {
    const scores = new Map();
    for (const o of listed.odds.outcomes) {
      const score = o.zeroPool ? 0 : o.net;
      scores.set(score, (scores.get(score) ?? 0) + o.probability);
    }
    return { ok: true, scores, family };
  }
  if (offer?.kind === 'keep') {
    const formula = String(draft.rollFormula ?? '');
    const scores = keepScores(
      plan,
      family,
      { formula, extraDice: forcedDisadvantageRule(draft.advantage).extraDice },
      listed
    );
    return scores ? { ok: true, scores, family } : unknown('keep-not-listable');
  }
  const each = 1 / listed.outcomes.length;
  const scores = new Map();
  for (const o of listed.outcomes) {
    const score = family === 'under' ? plan.args.dc + (o.targetDelta ?? 0) - o.total : o.total;
    scores.set(score, (scores.get(score) ?? 0) + each);
  }
  if (offer?.kind !== 'bonus') return { ok: true, scores, family };
  const taken = bonusTaken(offer, Roll);
  if (!taken) return unknown('bonus-not-listable');
  return { ok: true, scores: join(scores, taken, budget, (x, y) => x - y), family };
}

/** Whether a score passes the check, graded by the engine's own graders. */
export function passes(plan, family, score) {
  const { args } = plan;
  if (family === 'count') return passesCount(plan, score);
  const outcome =
    family === 'under'
      ? {
          total: 0,
          diceGroups: [],
          targetDelta: targetDeltaFor(args.dc, { direction: 'under' }, score),
        }
      : { total: score, diceGroups: [], targetDelta: 0 };
  if (plan.kind === 'routed') {
    return enumerateRoutedOdds({ outcomes: [outcome], args }).some((row) => row.success);
  }
  const comparison = args.thresholdMode === 'exceed' ? 'exceed' : 'meet';
  return enumeratePassFailOdds({
    outcomes: [outcome],
    args: { dc: args.dc, comparison, triggers: [], direction: plan.evaluation.direction },
  }).some((row) => row.success);
}

function passesCount(plan, score) {
  const { args } = plan;
  const policy = { threshold: null, ...plan.target?.policy, zeroPool: false };
  const rolled = {
    zeroPool: false,
    total: score,
    diceGroups: [],
    policy,
    countProjection: { successes: 0, cancelled: 0 },
  };
  if (plan.kind === 'passFail')
    return gradeCountPassFail(rolled, { required: args.dc, triggers: [] }).success;
  return gradeCountRouted(rolled, {
    required: args.dc,
    type: args.type,
    relativeOutcomes: args.relativeOutcomes,
    fixedOutcomes: args.fixedOutcomes,
    triggers: [],
    clampToNearest: args.clampToNearest,
    minOutcomeId: args.minOutcomeId,
  }).success;
}

/**
 * The lowest whole score that passes, found by search on the engine's grader, or null when none
 * is found within the range. It is a helper's pass mark, and the base its margin is read from.
 */
export function passMark(plan, family, scores) {
  const support = [...scores.keys()];
  const top = Math.max(...support);
  if (!passes(plan, family, top)) return null;
  let high = Math.min(...support);
  let fail;
  if (passes(plan, family, high)) {
    let step = 1;
    fail = high - step;
    while (passes(plan, family, fail)) {
      high = fail;
      step *= 2;
      fail = high - step;
      if (step > 1_000_000) return null;
    }
  } else {
    fail = high;
    high = top;
  }
  while (high - fail > 1) {
    const middle = Math.floor((high + fail) / 2);
    if (passes(plan, family, middle)) high = middle;
    else fail = middle;
  }
  return high;
}

/** The chance that a combined score passes. */
export function chanceToPass(plan, family, scores, read = (x) => x) {
  let chance = 0;
  const graded = new Map();
  for (const [score, p] of scores) {
    const value = read(score);
    if (!graded.has(value)) graded.set(value, passes(plan, family, value));
    if (graded.get(value)) chance += p;
  }
  return chance;
}

/** The mean number of results a progressive check recovers from its ordered difficulties. */
export function meanResults(scores, { difficulties, awardMode }, read = (x) => x) {
  const results = difficulties.map((difficulty, index) => ({ index, difficulty }));
  let mean = 0;
  for (const [score, p] of scores) {
    const { awarded } = resolveProgressiveAward({
      results,
      initialRemaining: Math.max(0, read(score)),
      costFor: (result) => Number(result.difficulty),
      awardMode,
      invalidCost: 'skip',
    });
    mean += p * awarded.length;
  }
  return mean;
}

/** The scalar a helper's modifiers add: floored and at least 0, for the previewed actor. */
export function helperScalar(plan, actor) {
  const modifier = plan.args?.craftingModifier;
  if (!modifier || !actor) return 0;
  const { scalar } = resolveCheckModifierContribution(
    modifier,
    makeRollDataExpressionResolver(actor)
  );
  return Math.max(0, Math.floor(Number(scalar) || 0));
}
