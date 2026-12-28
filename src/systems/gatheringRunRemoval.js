/**
 * Removes the gathering runs a deleted system, place or task leaves behind, active and archived,
 * from every actor, and writes only the actors it changed. A run of a future lifecycle is kept,
 * and so, once more, is a finished run that still owes an award choice: the choice is settled
 * `forfeited` at `now`, as crafting's clean-up does, and the next clean-up removes the run.
 */
import { forfeitOwedChoices } from './choiceGroupAward.js';
import { getRunLifecycleContract, incrementRunRevision } from './runLifecycleState.js';

export const runsOfSystem = (systemId) => (run) => run?.craftingSystemId === String(systemId);

export const runsOfEnvironment = (environmentId) => (run) =>
  run?.environmentId === String(environmentId);

/** A task's runs, in the place `environmentId` names, or in every place when it is null. */
export const runsOfTask = (taskId, environmentId) => (run) => {
  const taskMatches = run?.taskId === String(taskId);
  const environmentMatches = !environmentId || run?.environmentId === String(environmentId);
  return taskMatches && environmentMatches;
};

export async function removeGatheringRunsWhere(predicate, { actors, readContainer, persist, now }) {
  for (const actor of actors()) {
    const container = readContainer(actor);
    let dirty = false;

    for (const [runId, run] of Object.entries(container.active)) {
      if (getRunLifecycleContract(run) === 'unsupported') continue;
      if (!predicate(run)) continue;
      delete container.active[runId];
      dirty = true;
    }

    const nextHistory = [];
    for (const run of container.history) {
      const kept = getRunLifecycleContract(run) === 'unsupported' || !predicate(run);
      const forfeited = !kept && forfeitOwedChoices(run, now());
      // The new revision refuses a settle that read the run before its choice was forfeited.
      if (forfeited) incrementRunRevision(run);
      if (kept || forfeited) nextHistory.push(run);
      if (!kept) dirty = true;
    }
    container.history = nextHistory;

    if (dirty) {
      await persist(actor, container);
    }
  }
}
