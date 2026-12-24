/**
 * How a rolled d100 attempt settles and what its odds read as: the reward selection over the
 * dropped rows, the system's failure rule, and the "at least one find" chance under that shared
 * roll.
 */
import { selectDrops } from './gatheringRules.js';

/** The failure rules a d100 gathering check stores, and the default bar `threshold` reads. */
export const D100_FAILURE_RULES = Object.freeze(['none', 'natural1', 'threshold']);
export const D100_DEFAULT_FAILURE_BELOW = 5;

/** `value` as a failure bar: an integer from 2 to 99, else null. */
function failureBar(value) {
  const bar = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  return Number.isInteger(bar) && bar >= 2 && bar <= 99 ? bar : null;
}

/** The stored `d100` rule block: `failureRule` (`none` when unknown) and `failureBelow`. */
export function normalizeD100Rule(source) {
  const rule = D100_FAILURE_RULES.includes(source?.failureRule) ? source.failureRule : 'none';
  return {
    failureRule: rule,
    failureBelow: failureBar(source?.failureBelow) ?? D100_DEFAULT_FAILURE_BELOW,
  };
}

/**
 * The d100 failure rule: which raw faces fail an attempt outright, and how that caps a listed
 * chance. `natural1` behaves as `threshold` with a bar of 2; `none` fails no face.
 */
export const d100Rule = Object.freeze({
  /** How many faces, from 1 up, fail an attempt under `system`'s gathering check. */
  failingFaces(system) {
    const rule = normalizeD100Rule(system?.gatheringCraftingCheck?.d100);
    if (rule.failureRule === 'natural1') return 1;
    return rule.failureRule === 'threshold' ? rule.failureBelow - 1 : 0;
  },
  /** The bar a face must reach not to fail: one above the failing faces. */
  failureBelow(system) {
    return this.failingFaces(system) + 1;
  },
  /** A drop rule's 0–100 chance as listed: capped at the faces the rule lets through. */
  listedRate: (rate, failingFaces = 0) => Math.min(rate, 100 - (Number(failingFaces) || 0)),
  /**
   * A settled attempt under the rule: a raw face below the bar keeps every row, marked not
   * dropped, selects nothing and records what failed it. A null face never fails.
   */
  apply(settled, system) {
    const failing = this.failingFaces(system);
    if (!Number.isInteger(settled.roll) || settled.roll > failing) return settled;
    const { failureRule } = normalizeD100Rule(system?.gatheringCraftingCheck?.d100);
    return {
      ...settled,
      itemRows: settled.itemRows.map((row) => ({ ...row, dropped: false })),
      selectedItems: [],
      failedBy: { rule: failureRule, below: failing + 1, face: settled.roll },
    };
  },
});

/** The attempt's outcome from its shared roll and evaluated rows: every row kept, and the
 * reward-selected subset of the dropped rows under the attempt's rules. */
export function settleD100Attempt({ roll, itemRows, rules }) {
  const droppedItems = itemRows.filter((result) => result.dropped);
  return {
    roll,
    itemRows,
    selectedItems: selectDrops(droppedItems, rules.rewardSelectionMode, rules.rewardLimit),
  };
}

/**
 * The 0–1 chance that at least one of `rates` (0–1 fractions, each clamped) drops. Every row reads
 * the attempt's one roll, so a roll that finds anything finds the likeliest row.
 */
export function anyFindChance(rates) {
  return Math.max(0, ...rates.map((rate) => Math.min(1, Number(rate) || 0)));
}
