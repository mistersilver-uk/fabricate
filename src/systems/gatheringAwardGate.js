/** Gathering's award gate, which the engine's terminal plan and the Checks sandbox both read. */

import { activityPermitsFailureResults } from '../utils/failureResultPolicy.js';
import { iterableToArray } from '../utils/scalars.js';

/**
 * May this terminal outcome award its result groups: the one predicate both halves of
 * gathering's award gate read. A success always may; a failure only when
 * `gatheringCraftingCheck.failureResultPolicy` permits it and the outcome still carries a group
 * with `failureAward`, which the routed failure seam and a failed d100 attempt's Failure set set.
 * That excludes a `failureOnBreak`-voided attempt, a null outcome name, a `misconfigured`
 * unrouted tier, and a failed d100 attempt whose task has no Failure set.
 *
 * @param {?{status?: string, resultGroups?: Array}} outcome
 */
export function awardsResultsFor(outcome, system) {
  if (outcome?.status === 'succeeded') return true;
  if (outcome?.status !== 'failed') return false;
  if (outcome?.failureAward !== true) return false;
  if (!activityPermitsFailureResults(system, 'gathering')) return false;
  return iterableToArray(outcome?.resultGroups).length > 0;
}
