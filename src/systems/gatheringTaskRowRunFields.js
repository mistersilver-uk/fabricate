/**
 * A clear listing row's fields beyond the projection: what each attempt at the task spends, and the
 * actor's finished run of this task at this place that still owes an award choice. An opaque
 * blind run stores no task a player can see, so it never marks a row. The engine's chat card reads
 * whether a run owes a pick through the same predicate.
 */
import { iterableToArray } from '../utils/scalars.js';

import { holdsUnsettledAwardChoice } from './choiceGroupAward.js';
import { consumedSpendLabel } from './gatheringConsumedRequirements.js';

export { holdsUnsettledAwardChoice } from './choiceGroupAward.js';

/** The newest run in `actor`'s history of `task` at `environment` that still owes a pick. */
function owingRun(engine, { actor, task, environment }) {
  if (!actor || !task?.id) return null;
  return (
    iterableToArray(engine.runManager?.getRunHistory?.(actor)).find(
      (run) =>
        run?.taskId === task.id &&
        run?.environmentId === environment?.id &&
        holdsUnsettledAwardChoice(run)
    ) ?? null
  );
}

/** `model` with `consumes` where the task consumes anything, and `awardPending: { runId }` where a
 *  run of it here still owes the actor's pick. */
export function withTaskRunFields(engine, model, { system, task, actor, environment }) {
  const consumes = consumedSpendLabel(engine, { system, task });
  const owing = owingRun(engine, { actor, task, environment });
  return {
    ...model,
    ...(consumes && { consumes }),
    ...(owing && { awardPending: { runId: owing.id } }),
  };
}
