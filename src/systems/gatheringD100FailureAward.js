/**
 * What a failed d100 attempt carries to the award gate: the task's Failure set, whatever failed
 * it (the failure rule, a trigger, or an event under `failureWithEvent`), with the opt-in marker
 * while it holds a set. Its groups replace the outcome's, so a drop row an event-failed attempt
 * found is never awarded. The failure result policy is not read here: `awardsResultsFor` reads it
 * from the attempt's system, which a timed run takes from its start snapshot.
 */
import { failureSets } from './gatheringEngineInternals.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';
import { linkResultGroups } from './runHistoryEvidence.js';

/** The outcome, with a failed d100 attempt's groups replaced by its task's Failure set. */
export function settleD100FailureAward({ task, outcome }) {
  if (outcome?.status !== 'failed' || runtimeResolutionBranch(task) !== 'd100') return outcome;
  // Linked over every set, as the outcome step links them, so a rolled amount finds its row.
  const resultGroups = failureSets({ resultGroups: linkResultGroups(task?.resultGroups) });
  return { ...outcome, resultGroups, failureAward: resultGroups.length > 0 };
}
