/**
 * A group roll's grading facts, and the preparation it is evaluated under (`resolution-modes/
 * spec.md` § Group Check Rolls). The facts are those `helperOutcome` takes, read from the check as
 * prepared; the preparation grades the roll pass/fail against the same anchor with no triggers.
 */
import { preparedCheckKind } from '../checkRoll.js';
import { sumGrading } from '../checkRouting.js';
import { activeCheckEvaluation, multiplyTierThreshold } from '../checkTarget.js';

const finiteOrNull = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const passing = (tiers) => (Array.isArray(tiers) ? tiers : []).filter((t) => t?.success === true);

/** A relative tier's threshold before any benefit: `anchor ± dc`, or the multiplied anchor. */
function tierThreshold(tier, anchor, { direction, multiply }) {
  if (multiply) {
    return tier.adjustment == null ? null : multiplyTierThreshold(anchor, Number(tier.adjustment));
  }
  const step = Number(tier.dc);
  return direction === 'under' ? anchor - step : anchor + step;
}

/** The threshold of the least demanding successful relative tier, or null. */
function lowestPassingThreshold(policy, anchor, grading) {
  const thresholds = passing(policy.relativeOutcomes)
    .map((tier) => tierThreshold(tier, anchor, grading))
    .filter(Number.isFinite);
  if (thresholds.length === 0) return null;
  return grading.direction === 'under' ? Math.max(...thresholds) : Math.min(...thresholds);
}

/** The least demanding successful fixed band at or past the minimum tier, as `{ start, end }`. */
function lowestPassingBand(policy, direction) {
  const bands = (policy.fixedOutcomes ?? []).filter(
    (tier) => Number.isFinite(tier?.start) && Number.isFinite(tier?.end)
  );
  const harder = (a, b) => (direction === 'under' ? a <= b : a >= b);
  const minimum = bands.find((tier) => tier.id === policy.minOutcomeId);
  const reachable = passing(bands).filter((tier) => !minimum || harder(tier.start, minimum.start));
  if (reachable.length === 0) return null;
  const least = reachable.reduce(
    (best, tier) => (harder(best.start, tier.start) ? tier : best),
    reachable[0]
  );
  return { start: least.start, end: least.end };
}

/** A count check's pass mark: the successes needed, or the least net a successful tier accepts. */
function countFacts(kind, policy) {
  const required = finiteOrNull(policy.count?.required);
  let needed = required;
  if (kind === 'routed') {
    const fixed = policy.type === 'fixed';
    // A relative tier with no required count has no mark, and is left out.
    const relativeMark = (tier) => (required === null ? null : required + Number(tier.dc));
    const marks = passing(fixed ? policy.fixedOutcomes : policy.relativeOutcomes)
      .map((tier) => (fixed ? Number(tier.start) : relativeMark(tier)))
      .filter(Number.isFinite);
    needed = marks.length > 0 ? Math.min(...marks) : null;
  }
  return { family: 'count', anchor: needed, passTarget: needed, band: null, exceed: false };
}

/** The anchor the engine grades a prepared sum check against: its target, else its DC. */
function gradedAnchor(checkConfig, policy) {
  const config = { ...checkConfig, ...policy };
  return finiteOrNull(policy.target ?? config.resolvedDc ?? config.dc);
}

/**
 * `{ family, anchor, passTarget, band, exceed }` for a prepared check, as `helperOutcome` reads
 * them: `family` is `over`, `under`, `count` or `progressive`.
 */
export function groupGradingFacts(preparation) {
  const policy = preparation?.decisionPolicy ?? {};
  const evaluation = activeCheckEvaluation(preparation?.checkConfig ?? {});
  const kind = preparedCheckKind(preparation);
  if (kind === 'progressive') {
    return { family: 'progressive', anchor: null, passTarget: null, band: null, exceed: false };
  }
  if (evaluation.product === 'count') return countFacts(kind, policy);
  const grading = sumGrading(evaluation);
  const anchor = gradedAnchor(preparation?.checkConfig ?? {}, policy);
  const facts = {
    family: grading.direction,
    anchor,
    passTarget: anchor,
    band: null,
    exceed: policy.thresholdMode === 'exceed',
  };
  if (kind !== 'routed') return facts;
  if (policy.type === 'fixed') {
    return { ...facts, passTarget: null, band: lowestPassingBand(policy, grading.direction) };
  }
  const passTarget = anchor === null ? null : lowestPassingThreshold(policy, anchor, grading);
  return { ...facts, passTarget };
}

/**
 * The preparation a group roll is evaluated under: its triggers removed, and, unless progressive,
 * graded pass/fail against the same anchor, so the result's `target` is the anchor its own
 * benefits moved. The formula, pool, modifiers, Tools and dice are the check's own.
 */
export function groupRollPreparation(preparation) {
  const config = preparation?.checkConfig ?? {};
  const checkConfig = { ...config, checkBreakage: { ...config.checkBreakage, triggers: [] } };
  if (preparedCheckKind(preparation) === 'progressive') return { ...preparation, checkConfig };
  return {
    ...preparation,
    mode: 'simple',
    slot: 'simple',
    checkConfig,
    decisionPolicy: {
      ...preparation?.decisionPolicy,
      type: null,
      relativeOutcomes: [],
      fixedOutcomes: [],
      clampToNearest: false,
      minOutcomeId: null,
    },
  };
}
