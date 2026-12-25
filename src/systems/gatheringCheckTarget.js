/**
 * The gathering check's target for one task: its base DC, a count check's required successes, and
 * the resolved target an attempt rolls against. Under the check's `dcScope` of `task`, the
 * default, the task's overrides win over the check's own values; under `system` every task reads
 * the check's, and its overrides stay stored. This module is the one reader of that rule.
 */
import { activeCheckEvaluation, actorRollData } from './checkTarget.js';
import { countRequired, resolveActivityCheck } from './countCheck.js';

export const DC_SCOPES = Object.freeze(['task', 'system']);

/** `system` when one DC serves every attempt; anything else, absence included, reads as `task`. */
export function readDcScope(check) {
  return check?.dcScope === 'system' ? 'system' : 'task';
}

/** A normalized or cloned Simple or Routed gathering slot with its `dcScope` written in. */
export function withDcScope(normalized, source) {
  return { ...normalized, dcScope: readDcScope(source) };
}

const NO_OVERRIDES = Object.freeze({
  dcOverride: null,
  adjustmentOverride: null,
  successesOverride: null,
});

/** The task's difficulty overrides `check` reads: none when one DC serves every attempt. */
export function gatheringTaskOverrides(check, task) {
  if (readDcScope(check) === 'system') return NO_OVERRIDES;
  return {
    dcOverride: task?.dcOverride ?? null,
    adjustmentOverride: task?.adjustmentOverride ?? null,
    successesOverride: task?.successesOverride ?? null,
  };
}

/** The base DC: a finite task `dcOverride` it reads, else the check's `dc` (default 15), truncated. */
export function gatheringBaseDc(check, task) {
  const override = gatheringTaskOverrides(check, task).dcOverride;
  if (Number.isFinite(override)) return Math.trunc(override);
  const dc = Number(check?.dc);
  return Number.isFinite(dc) ? Math.trunc(dc) : 15;
}

/** A count check's required count: the task's integer `successesOverride` it reads, else the
 * pool's; the DC override is never read. */
export function gatheringRequiredCount(check, task) {
  const override = gatheringTaskOverrides(check, task).successesOverride;
  return countRequired(activeCheckEvaluation(check), override);
}

/** The target an attempt rolls against: the fixed DC, or the actor's character value adjusted by
 * the task's adjustment override it reads, else the base; a refusal names why. */
export function gatheringCheckTarget(check, task, actor) {
  return resolveActivityCheck(check, {
    anchor: gatheringBaseDc(check, task),
    override: gatheringTaskOverrides(check, task).adjustmentOverride,
    required: gatheringRequiredCount(check, task),
    readRollData: () => actorRollData(actor),
  });
}
