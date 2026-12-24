/**
 * The gathering check's target for one task: its base DC, a count check's required successes, and
 * the resolved target an attempt rolls against. The task's overrides win over the system check's
 * own values.
 */
import { activeCheckEvaluation, actorRollData } from './checkTarget.js';
import { countRequired, resolveActivityCheck } from './countCheck.js';

/** The base DC: a finite task `dcOverride`, else the check's `dc` (default 15), truncated. */
export function gatheringBaseDc(check, task) {
  const override = task?.dcOverride;
  if (Number.isFinite(override)) return Math.trunc(override);
  const dc = Number(check?.dc);
  return Number.isFinite(dc) ? Math.trunc(dc) : 15;
}

/** A count check's required count: the task's integer `successesOverride`, else the pool's; the
 * DC override is never read. */
export function gatheringRequiredCount(check, task) {
  return countRequired(activeCheckEvaluation(check), task?.successesOverride);
}

/** The target an attempt rolls against: the fixed DC, or the actor's character value adjusted by
 * the task's adjustment override, else the base; a refusal names why. */
export function gatheringCheckTarget(check, task, actor) {
  return resolveActivityCheck(check, {
    anchor: gatheringBaseDc(check, task),
    override: task?.adjustmentOverride,
    required: gatheringRequiredCount(check, task),
    readRollData: () => actorRollData(actor),
  });
}
