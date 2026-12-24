/**
 * How a rolled d100 attempt settles and what its odds read as: the reward selection over the
 * dropped rows, and the "at least one find" chance from independent per-row chances.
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

/** The 0–1 chance that at least one of `rates` (0–1 fractions, each clamped) drops. */
export function anyFindChance(rates) {
  const missAll = rates.reduce(
    (product, rate) => product * (1 - Math.max(0, Math.min(1, Number(rate) || 0))),
    1
  );
  return 1 - missAll;
}
