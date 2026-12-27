/**
 * A clear Progressive task's award steps as a player's list draws them: each step's component,
 * its DC and the total that reaches it, in authored order, with the key the viewer's own order is
 * stored under and whether the task lets that order replace the authored one.
 */
import { iterableToArray, successSets } from '../../systems/gatheringEngineInternals.js';
import { allowsPlayerResultOrder } from '../../systems/gatheringProgressiveAward.js';
import { readAwardRule } from '../../systems/gatheringProgressiveStages.js';
import { difficultyForResult } from '../../systems/gatheringStageDifficulty.js';
import { isSpendableCost } from '../../utils/progressiveAward.js';
import { gatheringOrderId } from '../../utils/progressiveResultOrder.js';
import { progressiveStageThresholds } from '../../utils/progressiveStageThresholds.js';
import { stringOrNull } from '../../utils/scalars.js';

/**
 * `{ orderId, awardMode, allowReorder, steps }` for `task`. A step whose component has no DC of at
 * least 1, which the start refuses, carries a null `difficulty` and a null `threshold`.
 *
 * @param {{task: object, system?: ?object, components?: () => Map<string, object>}} args
 */
export function progressiveTaskSteps({ task, system = null, components = () => new Map() }) {
  const byId = components() ?? new Map();
  const { awardMode } = readAwardRule(system?.gatheringCraftingCheck?.progressive);
  const steps = iterableToArray(successSets(task)[0]?.results).map((result) => {
    const componentId = stringOrNull(result?.componentId ?? result?.systemItemId);
    const component = byId.get(componentId);
    const difficulty = difficultyForResult(system, result);
    return {
      id: stringOrNull(result?.id),
      componentId,
      name: stringOrNull(component?.name) ?? '',
      img: stringOrNull(component?.img) ?? '',
      difficulty: isSpendableCost(difficulty) ? difficulty : null,
    };
  });
  const thresholds = progressiveStageThresholds({
    results: steps,
    costFor: (step) => step.difficulty ?? NaN,
    awardMode,
  });
  const systemId = stringOrNull(system?.id);
  const taskId = stringOrNull(task?.id);
  return {
    orderId: systemId && taskId ? gatheringOrderId(systemId, taskId) : null,
    awardMode,
    allowReorder: allowsPlayerResultOrder(task),
    steps: steps.map((step, index) => ({ ...step, threshold: thresholds[index] })),
  };
}
