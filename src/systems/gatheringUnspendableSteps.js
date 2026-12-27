/**
 * The award steps of a Progressive gathering task that no check total can spend: each whose
 * component has no finite difficulty of at least 1. The start gate refuses a task with one, and the
 * player listing lists that task as blocked from this same reading, so the two cannot disagree.
 */
import { isSpendableCost } from '../utils/progressiveAward.js';

import { iterableToArray, successSets } from './gatheringEngineInternals.js';
import { difficultyForResult } from './gatheringStageDifficulty.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';

/**
 * Each unspendable step of `task`, in authored order, with the name its component goes by (its
 * id, else the step's, when the system names no such component).
 *
 * @returns {{result: object, name: string}[]}
 */
export function unspendableSteps(system, task) {
  return iterableToArray(successSets(task)[0]?.results)
    .filter((result) => !isSpendableCost(difficultyForResult(system, result)))
    .map((result) => {
      const id = result?.componentId ?? result?.systemItemId;
      const name = resolvedComponentsFor(system).find((entry) => entry?.id === id)?.name ?? id;
      return { result, name: String(name ?? result?.id ?? '') };
    });
}
