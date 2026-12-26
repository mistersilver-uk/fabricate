/** Gathering's award gate, which the engine's terminal plan and the Checks sandbox both read. */

import { activityPermitsFailureResults } from '../utils/failureResultPolicy.js';
import { iterableToArray } from '../utils/scalars.js';

/**
 * May this terminal outcome award its result groups? A success always may; a failure only when the
 * system's `failureResultPolicy` permits it and the outcome holds a group marked `failureAward`,
 * which only a routed failure tier or a failed d100 attempt's Failure set sets.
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
