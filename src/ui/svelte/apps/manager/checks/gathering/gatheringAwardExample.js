/**
 * Checks › Gathering's Progressive award cards: which card a stored `{ awardMode, awardStages }`
 * pair shows, the pair each card writes, and the worked example under them, one fixed value spent
 * down four steps by the same award loop and step rule the engine runs.
 */
import {
  grantedSteps,
  readAwardRule,
} from '../../../../../../systems/gatheringProgressiveStages.js';
import { resolveProgressiveAward } from '../../../../../../utils/progressiveAward.js';
import { progressiveStageThresholds } from '../../../../../../utils/progressiveStageThresholds.js';

/** The worked example: a value of 9 down steps costing 2, 3, 3 and 5. */
export const EXAMPLE_VALUE = 9;
export const EXAMPLE_COSTS = Object.freeze([2, 3, 3, 5]);

/** The card a progressive block shows: `all`, `highest` or `partial`. */
export function awardCard(progressive) {
  const { awardMode, awardStages } = readAwardRule(progressive);
  if (awardMode === 'partial') return 'partial';
  return awardStages;
}

/**
 * The block after choosing `card`: Partial sets its mode and awards every step; leaving Partial
 * restores `equal`, and moving between the other two keeps the comparison.
 */
export function chooseAwardCard(progressive, card) {
  if (card === 'partial') return { ...progressive, awardMode: 'partial', awardStages: 'all' };
  const { awardMode } = readAwardRule(progressive);
  return {
    ...progressive,
    awardMode: awardMode === 'partial' ? 'equal' : awardMode,
    awardStages: card === 'highest' ? 'highest' : 'all',
  };
}

/** Each example step: its 1-based `position`, the lowest value that reaches it and its state. */
export function awardExample(progressive) {
  const { awardMode, awardStages } = readAwardRule(progressive);
  const results = EXAMPLE_COSTS.map((cost, index) => ({ id: index, cost }));
  const costFor = (result) => result.cost;
  const loop = resolveProgressiveAward({
    results,
    initialRemaining: EXAMPLE_VALUE,
    costFor,
    awardMode,
  });
  const { granted, metIds } = grantedSteps(loop.awarded, awardStages);
  const thresholds = progressiveStageThresholds({ results, costFor, awardMode });
  return results.map((result, index) => {
    let state = 'short';
    if (result === loop.partialResult) state = 'partial';
    else if (granted.includes(result)) state = 'granted';
    else if (metIds.includes(result.id)) state = 'met';
    return { position: index + 1, threshold: thresholds[index], state };
  });
}
