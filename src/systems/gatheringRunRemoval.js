/**
 * Removes the gathering runs a deleted system, place or task leaves behind, active and archived,
 * from every actor, and writes only the actors it changed. A run of a future lifecycle is kept.
 */
import { getRunLifecycleContract } from './runLifecycleState.js';

export const runsOfSystem = (systemId) => (run) => run?.craftingSystemId === String(systemId);

export const runsOfEnvironment = (environmentId) => (run) =>
  run?.environmentId === String(environmentId);

/** A task's runs, in the place `environmentId` names, or in every place when it is null. */
export const runsOfTask = (taskId, environmentId) => (run) => {
  const taskMatches = run?.taskId === String(taskId);
  const environmentMatches = !environmentId || run?.environmentId === String(environmentId);
  return taskMatches && environmentMatches;
};

export async function removeGatheringRunsWhere(predicate, { actors, readContainer, persist }) {
  for (const actor of actors()) {
    const container = readContainer(actor);
    let dirty = false;

    for (const [runId, run] of Object.entries(container.active)) {
      if (getRunLifecycleContract(run) === 'unsupported') continue;
      if (!predicate(run)) continue;
      delete container.active[runId];
      dirty = true;
    }

    const nextHistory = container.history.filter(
      (run) => getRunLifecycleContract(run) === 'unsupported' || !predicate(run)
    );
    if (nextHistory.length !== container.history.length) {
      container.history = nextHistory;
      dirty = true;
    }

    if (dirty) {
      await persist(actor, container);
    }
  }
}
