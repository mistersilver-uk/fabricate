/**
 * The result sets a gathering attempt can award under its task's branch, read by the start gate's
 * amount and currency refusals and by the readers that warn of them before an attempt.
 */
import { iterableToArray } from '../utils/scalars.js';

import { runtimeResolutionBranch } from './gatheringResolutionMode.js';

const isFailureSet = (set) => set?.role === 'failure';

// The branches whose failed attempt awards a Failure set: a rolling Simple task and d100.
const FAILURE_BRANCHES = new Set(['simple', 'd100']);

/** The result sets whose amounts `task` can award under its branch; a Failure set only where the
 * engine awards one, a rolling Simple task or d100, and only while `failureAwards`, which the
 * system's failure-result policy decides. */
export function gatheringAwardableSets(task, { failureAwards = true } = {}) {
  const branch = runtimeResolutionBranch(task);
  if (branch === 'progressive') return [];
  const awardsFailure = failureAwards && FAILURE_BRANCHES.has(branch);
  const failing = awardsFailure ? iterableToArray(task?.resultGroups).filter(isFailureSet) : [];
  if (branch !== 'd100') {
    return iterableToArray(task?.resultGroups).filter((set) => awardsFailure || !isFailureSet(set));
  }
  const rows = iterableToArray(task?.dropRows ?? task?.itemDrops);
  return [{ results: rows.filter((row) => row?.enabled !== false) }, ...failing];
}
