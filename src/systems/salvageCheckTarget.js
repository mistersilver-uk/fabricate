/**
 * The target a component's salvage check rolls against: its DC, its required count and the
 * character-value anchor, each with the component's own overrides applied.
 */
import { activeCheckEvaluation, actorRollData } from './checkTarget.js';
import { countRequired, resolveActivityCheck } from './countCheck.js';

/** The salvage DC: the component's `dcOverride` when finite, else the check's `dc`, else 15. */
export function resolveSalvageDc(checkMode, component) {
  const override = component?.salvage?.dcOverride;
  if (Number.isFinite(override)) return Math.trunc(override);
  const dc = Number(checkMode?.dc);
  return Number.isFinite(dc) ? Math.trunc(dc) : 15;
}

/** A count check's required count: the component's non-null `successesOverride`, else the pool's. */
export function resolveSalvageRequired(checkMode, component) {
  return countRequired(activeCheckEvaluation(checkMode), component?.salvage?.successesOverride);
}

/** The fixed DC, or the actor's character value adjusted by the component's override. */
export function resolveSalvageTarget(checkMode, component, actor) {
  return resolveActivityCheck(checkMode, {
    anchor: resolveSalvageDc(checkMode, component),
    override: component?.salvage?.adjustmentOverride,
    required: resolveSalvageRequired(checkMode, component),
    readRollData: () => actorRollData(actor),
  });
}
