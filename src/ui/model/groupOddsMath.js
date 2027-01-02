/**
 * The exact arithmetic of the group odds: distributions are `Map<score, probability>` and every
 * combination is a convolution of listed outcomes. Nothing here samples. Each convolution is
 * charged to a work budget, so a distribution that is too large to combine answers unknown
 * instead of freezing the page.
 */

/**
 * The most multiply-adds one subject's odds may cost before the odds are unknown.
 * The largest legal settings, 10 helpers and 6 stages, stay far under it for a d100 check:
 * the help total is bounded by its cap (at most 40) or by ten margins, and each join crosses a
 * support of at most a few thousand scores with one of about a hundred.
 */
export const GROUP_ODDS_WORK_LIMIT = 2_000_000;

/** Thrown by {@link WorkBudget#spend} and caught where one subject's odds are answered. */
export class GroupOddsWorkLimit extends Error {
  constructor() {
    super('group odds work limit');
    this.name = 'GroupOddsWorkLimit';
  }
}

/** A running count of the multiply-adds spent, refusing past `limit`. */
export class WorkBudget {
  constructor(limit = GROUP_ODDS_WORK_LIMIT) {
    this.limit = limit;
    this.spent = 0;
  }

  spend(units) {
    this.spent += units;
    if (this.spent > this.limit) throw new GroupOddsWorkLimit();
  }
}

/** `{ 0: 1 }`: the distribution of nothing having happened. */
export const certain = (value = 0) => new Map([[value, 1]]);

/** A score to nine decimals, so keys that differ only by rounding are one key (and never -0). */
export const quantize = (score) => Math.round(score * 1e9) / 1e9 + 0;

/** The work one grading of a score is charged, in multiply-adds. */
export const GRADE_COST = 25;

function addMass(distribution, key, probability) {
  const merged = quantize(key);
  distribution.set(merged, (distribution.get(merged) ?? 0) + probability);
}

/** Adds `probability` at `score` in `distribution`, merging keys that differ only by rounding. */
export const addScore = addMass;

/** The distribution of `combine(x, y)` for independent `x` from `a` and `y` from `b`. */
export function join(a, b, budget, combine = (x, y) => x + y) {
  budget.spend(a.size * b.size);
  const joined = new Map();
  for (const [x, p] of a) for (const [y, q] of b) addMass(joined, combine(x, y), p * q);
  return joined;
}

/** The distribution of `change(x)`. */
export function mapScores(distribution, change) {
  const mapped = new Map();
  for (const [x, p] of distribution) addMass(mapped, change(x), p);
  return mapped;
}

/** The probability that `holds(score)` is true. */
export function massWhere(distribution, holds) {
  let mass = 0;
  for (const [x, p] of distribution) if (holds(x)) mass += p;
  return mass;
}

/** The mean of `value(score)`. */
export function expectation(distribution, value) {
  let mean = 0;
  for (const [x, p] of distribution) mean += p * value(x);
  return mean;
}

/**
 * The help `count` independent helpers give, each adding `each` (a distribution of non-negative
 * help), the running total bounded by `cap` (null for none) after every helper.
 */
export function helpTotal(each, count, cap, budget) {
  let total = certain(0);
  for (let helper = 0; helper < count; helper += 1) {
    total = join(total, each, budget);
    if (cap !== null) total = mapScores(total, (x) => Math.min(x, cap));
  }
  return total;
}

/** The distribution of the sum of independent stage distributions. */
export function stageTotal(stages, budget) {
  let total = certain(0);
  for (const stage of stages) total = join(total, stage, budget);
  return total;
}

/**
 * The distribution of the minimum (`worst` of an over check) or maximum of `count` independent
 * uniform dice of `faces`, as a face distribution: the die a forced disadvantage keeps.
 */
export function keptFace(faces, count, keepLowest) {
  const kept = new Map();
  for (let face = 1; face <= faces; face += 1) {
    const below = keepLowest ? faces - face + 1 : face;
    const beyond = keepLowest ? faces - face : face - 1;
    kept.set(face, (below ** count - beyond ** count) / faces ** count);
  }
  return kept;
}
