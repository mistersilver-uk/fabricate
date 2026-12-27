/**
 * The Progressive award steps no check total can spend: a component with no difficulty of at least 1.
 * The start gate and the player listing both read this, so they cannot disagree.
 */
import { isSpendableCost } from '../utils/progressiveAward.js';

import { iterableToArray, successSets } from './gatheringEngineInternals.js';
import { difficultyForResult } from './gatheringStageDifficulty.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';

/**
 * In authored order. `name` falls back to the component's id, then the step's.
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
