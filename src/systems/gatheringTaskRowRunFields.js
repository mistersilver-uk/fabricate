/**
 * A clear listing row's fields beyond the projection: what each attempt at the task spends, and the
 * actor's finished runs of this task at this place that still owe an award choice. An opaque
 * blind run stores no task a player can see, so it never marks a row. The engine's chat card reads
 * whether a run owes a pick through the same predicate.
 */
import { iterableToArray } from '../utils/scalars.js';

import { holdsUnsettledAwardChoice } from './choiceGroupAward.js';
import { consumedSpendLabel } from './gatheringConsumedRequirements.js';

export { holdsUnsettledAwardChoice } from './choiceGroupAward.js';

/** The runs in `actor`'s history of `task` at `environment` that still owe a pick, newest first. */
function owingRuns(engine, { actor, task, environment }) {
  if (!actor || !task?.id) return [];
  return iterableToArray(engine.runManager?.getRunHistory?.(actor)).filter(
    (run) =>
      run?.taskId === task.id &&
      run?.environmentId === environment?.id &&
      holdsUnsettledAwardChoice(run)
  );
}

/** `model` with `consumes` where the task consumes anything, and `awardPending: { runIds }`, newest
 *  first, where runs of it here still owe the actor's pick. */
export function withTaskRunFields(engine, model, { system, task, actor, environment }) {
  const consumes = consumedSpendLabel(engine, { system, task });
  const runIds = owingRuns(engine, { actor, task, environment }).map((run) => run.id);
  return {
    ...model,
    ...(consumes && { consumes }),
    ...(runIds.length > 0 && { awardPending: { runIds } }),
  };
}
