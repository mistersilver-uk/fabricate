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
  buildCheckModifierContext,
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

import { GRADE_COST, addScore, certain, join, keptFace } from './groupOddsMath.js';

const PLAIN_INTEGER = /^[+-]?\s*\d+$/u;

/** A refusal: the odds of this roll are unknown, for `reason`. */
export const unknown = (reason) => ({ ok: false, reason });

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
    system,
    subject,
    actor,
    record,
    toolTerms,
  });
  placeByKind(plan);
  if (Array.isArray(modifierIds)) {
    const craftingModifier = buildCheckModifierContext(system, kind, subject, null, {
      modifierIdsAllowed: modifierIds,
    });
    plan.args = { ...plan.args, craftingModifier };
  }
  return { plan, offer };
}

const TERM_SOURCES = Object.freeze({ Group: 'group', Disadvantage: 'advantage' });

/**
 * Gives each term its real source, so the placement is the engine's: a group term follows the
 * check's destination, and a forced count disadvantage always leaves the pool.
 */
function placeByKind(plan) {
  const list = plan.args?.rollOptions?.toolContributions;
  if (!Array.isArray(list)) return;
  const placed = list.map((term) => ({ ...term, source: TERM_SOURCES[term.label] ?? term.source }));
  plan.args = {
    ...plan.args,
    rollOptions: { ...plan.args.rollOptions, toolContributions: placed },
  };
}

/** Why a plan's odds cannot be known before any roll is listed, or null. */
function planRefusal(plan, draft) {
  if (!plan.kind) return 'no-check';
  if (draft?.dcMode === 'dynamic') return 'macro-dc';
  const count = plan.evaluation.product === 'count';
  if (!count && plan.kind !== 'progressive' && plan.evaluation.target?.source === 'attribute') {
    return 'character-dc';
  }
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
    addScore(taken, outcome.total, 1 / listed.outcomes.length);
  }
  return taken;
}

/**
 * Each outcome's score, with the first die replaced by the kept die of a forced keep. Outcomes are
 * grouped by what the rest of the roll shows, so the cross product is faces times distinct rests.
 */
function keepScores(plan, family, keep, listed, budget) {
  const group = findKeepGroup(stripRetiredModifierPlaceholder(keep.formula));
  const first = listed.dice[0];
  if (!group.ok || group.number !== 1 || group.referenceFirst || first?.faces !== group.faces) {
    return null;
  }
  const kept = keptFace(group.faces, 1 + keep.extraDice, family === 'over');
  budget.spend(listed.outcomes.length);
  const rests = new Map();
  for (const outcome of listed.outcomes) {
    const rest = outcome.total - outcome.diceGroups[0].results[0];
    const key = `${rest}|${outcome.targetDelta ?? 0}`;
    const entry = rests.get(key) ?? { rest, delta: outcome.targetDelta ?? 0, count: 0 };
    entry.count += 1;
    rests.set(key, entry);
  }
  budget.spend(rests.size * kept.size);
  const scores = new Map();
  for (const { rest, delta, count } of rests.values()) {
    for (const [keptValue, p] of kept) {
      const total = rest + keptValue;
      const score = family === 'under' ? plan.args.dc + delta - total : total;
      addScore(scores, score, (count / listed.outcomes.length) * p);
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
    budget.spend(listed.odds.outcomes.length);
    const scores = new Map();
    for (const o of listed.odds.outcomes) addScore(scores, o.zeroPool ? 0 : o.net, o.probability);
    return { ok: true, scores, family };
  }
  if (offer?.kind === 'keep') {
    const formula = String(draft.rollFormula ?? '');
    const scores = keepScores(
      plan,
      family,
      { formula, extraDice: forcedDisadvantageRule(draft.advantage).extraDice },
      listed,
      budget
    );
    return scores ? { ok: true, scores, family } : unknown('keep-not-listable');
  }
  budget.spend(listed.outcomes.length);
  const each = 1 / listed.outcomes.length;
  const scores = new Map();
  for (const o of listed.outcomes) {
    const score = family === 'under' ? plan.args.dc + (o.targetDelta ?? 0) - o.total : o.total;
    addScore(scores, score, each);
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
  const comparison = args.thresholdMode === 'exceed' ? 'exceed' : 'meet';
  if (plan.kind === 'routed') {
    return enumerateRoutedOdds({ outcomes: [outcome], args: { ...args, comparison } }).some(
      (row) => row.success
    );
  }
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
 * The pass mark a helper's own score must reach, from the check's definition and never by search:
 * `{ mark, strict }` in score space, where a helper passes at a score of `mark` or more (above
 * `mark` when `strict`, the exceed comparison) and its margin is measured from the mark. It is the
 * DC, the lowest successful tier's threshold, or the near edge of the lowest successful fixed band
 * (its `start` rolling high, its `end` rolling under), so a score beyond the best band reaches it. A check with no successful tier has an infinite mark.
 */
export function helperMark(plan, family) {
  const { args } = plan;
  const count = family === 'count';
  const exceed = !count && args.thresholdMode === 'exceed';
  const under = family === 'under';
  if (plan.kind !== 'routed') return { mark: under ? 0 : args.dc, strict: exceed };
  const fixed = args.type === 'fixed';
  const successes = winningTiers(fixed ? args.fixedOutcomes : args.relativeOutcomes, fixed);
  if (successes.length === 0) return { mark: Infinity, strict: false };
  if (fixed) {
    if (!under) return { mark: lowest(successes.map((tier) => tier.start)), strict: false };
    const end = -lowest(successes.map((tier) => -tier.end));
    return { mark: args.dc - end - 1, strict: true };
  }
  const step = lowest(successes.map((tier) => Number(tier.dc)));
  return { mark: under ? step : args.dc + step, strict: exceed };
}

/** The successful tiers a roll can reach: as the engine does, one missing a bound or `dc` is left out. */
function winningTiers(tiers, fixed) {
  const bounded = fixed
    ? (tier) => Number.isFinite(tier.start) && Number.isFinite(tier.end)
    : (tier) => Number.isFinite(Number(tier.dc));
  return (tiers ?? []).filter((tier) => tier?.success === true && bounded(tier));
}

const lowest = (values) => values.reduce((a, b) => Math.min(a, b), Infinity);

/** Whether a helper's own score reaches the mark. */
export const reaches = ({ mark, strict }, score) => (strict ? score > mark : score >= mark);

/** What a passing helper adds as its margin: how far past the mark, less one under exceed. */
export const marginOver = ({ mark, strict }, score) => Math.max(0, score - mark - (strict ? 1 : 0));

/** The chance that a combined score passes. */
export function chanceToPass(plan, family, scores, read, budget) {
  budget.spend(scores.size * GRADE_COST);
  let chance = 0;
  const graded = new Map();
  for (const [score, p] of scores) {
    const value = read ? read(score) : score;
    if (!graded.has(value)) graded.set(value, passes(plan, family, value));
    if (graded.get(value)) chance += p;
  }
  return chance;
}

/** The mean number of results a progressive check recovers from its ordered difficulties. */
export function meanResults(scores, { difficulties, awardMode }, read, budget) {
  budget.spend(scores.size * GRADE_COST);
  const results = difficulties.map((difficulty, index) => ({ index, difficulty }));
  let mean = 0;
  for (const [score, p] of scores) {
    const { awarded } = resolveProgressiveAward({
      results,
      initialRemaining: Math.max(0, read ? read(score) : score),
      costFor: (result) => Number(result.difficulty),
      awardMode,
      invalidCost: 'skip',
    });
    mean += p * awarded.length;
  }
  return mean;
}

/** The scalar a helper's modifiers add: floored and at least 0, for the previewed actor. */
export function helperScalar(plan, actor, Roll = globalThis.Roll) {
  const modifier = plan.args?.craftingModifier;
  if (!modifier || !actor) return 0;
  const { scalar } = resolveCheckModifierContribution(
    modifier,
    makeRollDataExpressionResolver(actor, Roll),
    Roll
  );
  return Math.max(0, Math.floor(Number(scalar) || 0));
}
