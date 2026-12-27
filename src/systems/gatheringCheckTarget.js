/**
 * The gathering check's target for one task: its base DC, a count check's required successes, and
 * the resolved target an attempt rolls against. Under the check's `dcScope` of `task`, the
 * default, each value is the task's own override, else its chosen difficulty tier's
 * (`checkTierId`), else the check's own; under `system` every task reads the check's, and its
 * overrides and tier stay stored. This module is the one reader of that rule.
 */
import {
  activeCheckEvaluation,
  actorRollData,
  attributeTargetBasis,
  isFixedSumOver,
} from './checkTarget.js';
import { countRequired, resolveActivityCheck } from './countCheck.js';
import { biomeTermLines } from './gatheringBiomeCheckTerm.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';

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

/** The difficulty tier the task chose on `check`, while the check holds it and reads tiers. */
export function gatheringTaskTier(check, task) {
  const id = task?.checkTierId;
  if (!id || readDcScope(check) === 'system') return null;
  return (Array.isArray(check?.tiers) ? check.tiers : []).find((tier) => tier?.id === id) ?? null;
}

/** Whether the task names a tier the check would read but no longer holds. */
export function gatheringTaskTierMissing(check, task) {
  return (
    Boolean(task?.checkTierId) && readDcScope(check) === 'task' && !gatheringTaskTier(check, task)
  );
}

/** Each difficulty value the check reads for the task, its own override before its tier's; `label`
 * names the tier when the tier supplied the adjustment. */
export function gatheringTaskDifficulty(check, task) {
  const own = gatheringTaskOverrides(check, task);
  const tier = gatheringTaskTier(check, task);
  const tierDc = Number.isFinite(tier?.dc) ? tier.dc : null;
  const adjustment = own.adjustmentOverride ?? tier?.adjustment ?? null;
  return {
    dcOverride: Number.isFinite(own.dcOverride) ? own.dcOverride : tierDc,
    adjustmentOverride: adjustment,
    successesOverride: own.successesOverride ?? tier?.successes ?? null,
    label: own.adjustmentOverride == null && adjustment != null ? tier.name : '',
  };
}

/** Whether `check` reads a task's biome DC shift: relative Routed tiers a roll-over total meets
 * against a DC, under dcScope `task`. */
export function readsBiomeDcShift(check) {
  if (readDcScope(check) === 'system' || check?.type !== 'relative') return false;
  return isFixedSumOver(activeCheckEvaluation(check));
}

/** The base DC: the task's finite DC it reads, else the check's `dc` (default 15), truncated, then
 * moved by the task's biome DC shift where the check reads one. */
export function gatheringBaseDc(check, task) {
  const override = gatheringTaskDifficulty(check, task).dcOverride;
  const dc = Number.isFinite(override) ? override : Number(check?.dc);
  const base = Number.isFinite(dc) ? Math.trunc(dc) : 15;
  return base + taskBiomeDcShift(check, task);
}

/** A count check's required count: the task's successes needed it reads, else the pool's; the
 * DC is never read. */
export function gatheringRequiredCount(check, task) {
  const override = gatheringTaskDifficulty(check, task).successesOverride;
  return countRequired(activeCheckEvaluation(check), override);
}

/** The target an attempt rolls against: the fixed DC, or the actor's character value adjusted by
 * the task's adjustment it reads, else the base; a refusal names why. */
export function gatheringCheckTarget(check, task, actor) {
  const { adjustmentOverride, label } = gatheringTaskDifficulty(check, task);
  return resolveActivityCheck(check, {
    anchor: gatheringBaseDc(check, task),
    override: adjustmentOverride,
    label,
    required: gatheringRequiredCount(check, task),
    readRollData: () => actorRollData(actor),
  });
}

/** The roll prompt's character-value basis for the task, as the check reads it. */
export function gatheringTargetBasis(check, task, actor) {
  const { adjustmentOverride, label } = gatheringTaskDifficulty(check, task);
  return attributeTargetBasis(check, {
    override: adjustmentOverride,
    label,
    readRollData: () => actorRollData(actor),
  });
}

/** The placed biome DC shift a Routed `task` adds to `check`'s DC; 0 for any other. */
function taskBiomeDcShift(check, task) {
  const shift = Number(task?.biomeCheck?.dcShift);
  if (!Number.isFinite(shift) || runtimeResolutionBranch(task) !== 'routed') return 0;
  return readsBiomeDcShift(check) ? shift : 0;
}

/** What a player reads of the biome check terms of a `task` that rolls a check in `system`, a DC
 * shift read as the task's own check reads it; `readExpression` reads a character's values into
 * an expression and `names` resolves biome ids to their tags. */
export function gatheringBiomeLines(system, task, { readExpression = null, names = null } = {}) {
  const branch = runtimeResolutionBranch(task);
  if (!['simple', 'routed', 'progressive'].includes(branch)) return [];
  const routed = branch === 'routed';
  const readsShift = routed && readsBiomeDcShift(system?.gatheringCraftingCheck?.routed);
  return biomeTermLines(task, { readExpression, readsShift, names });
}
