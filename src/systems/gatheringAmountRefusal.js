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

/** The result sets whose amounts `task` can award under its branch. */
function awardableSets(task) {
  const branch = runtimeResolutionBranch(task);
  if (branch === 'progressive') return [];
  if (branch !== 'd100') return iterableToArray(task?.resultGroups);
  const rows = iterableToArray(task?.dropRows ?? task?.itemDrops);
  return [{ results: rows.filter((row) => row?.enabled !== false) }, ...failureSets(task)];
}

/** One refusal per amount `actor` cannot roll on `task`, worded as a configuration error. */
export function gatheringAmountRefusals(task, actor, Roll = diceEngine()) {
  return rolledAmountRefusals(awardableSets(task), Roll, actor?.getRollData?.() ?? {});
}
