/**
 * How a rolled d100 attempt settles and what its odds read as: the reward selection over the
 * dropped rows, and the "at least one find" chance under that shared roll.
 */
import { selectDrops } from './gatheringRules.js';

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
