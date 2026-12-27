/**
 * The amounts a gathering start refuses for this character before anything is spent: each dice
 * amount the task can award, read against the character's roll data, must total finitely, as a
 * craft's must. d100 reads its enabled drop rows and its Failure set; Progressive rolls no amount.
 */
import { diceEngine } from '../utils/rollFormulaRollability.js';
import { iterableToArray } from '../utils/scalars.js';

import { failureSets } from './gatheringEngineInternals.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';
import { rolledAmountRefusals } from './rolledAmountResolver.js';

/** The result sets whose amounts `task` can award under its branch; a Failure set only while
 * `failureAwards`, which the system's failure-result policy decides. */
export function gatheringAwardableSets(task, { failureAwards = true } = {}) {
  const branch = runtimeResolutionBranch(task);
  if (branch === 'progressive') return [];
  const failing = failureAwards ? failureSets(task) : [];
  if (branch !== 'd100') {
    return iterableToArray(task?.resultGroups).filter(
      (set) => failureAwards || set?.role !== 'failure'
    );
  }
  const rows = iterableToArray(task?.dropRows ?? task?.itemDrops);
  return [{ results: rows.filter((row) => row?.enabled !== false) }, ...failing];
}

/** Stands in for `Roll` when `actor`'s roll data cannot be read, as the award could not roll then. */
class UnreadableRoll {
  constructor() {
    throw new Error('Fabricate | roll data could not be read');
  }
}

/** One refusal per amount `actor` cannot roll on `task`, worded as a configuration error. */
export function gatheringAmountRefusals(task, actor, Roll = diceEngine()) {
  const sets = gatheringAwardableSets(task);
  if (sets.length === 0 || typeof Roll !== 'function') return [];
  try {
    return rolledAmountRefusals(sets, Roll, actor?.getRollData?.() ?? {});
  } catch {
    return rolledAmountRefusals(sets, UnreadableRoll, {});
  }
}
