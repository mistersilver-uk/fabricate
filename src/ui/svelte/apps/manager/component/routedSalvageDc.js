import { activeCheckEvaluation, isFixedSumOver } from '../../../../../systems/checkTarget.js';

/**
 * The DC a routed system's component salvage note states: the relative check's anchor, shifted by
 * the component's own `salvage.dcOverride` and defaulting to 15 as the engine does. A fixed-range
 * check, or one that is not a summed total over a fixed target, has none (`null`).
 *
 * @param {object | null | undefined} check The system's `salvageCraftingCheck.routed`.
 * @param {object | null | undefined} component The component, for its salvage override.
 * @returns {number | null}
 */
export function routedSalvageDc(check, component) {
  if (!check || check.type === 'fixed') return null;
  if (!isFixedSumOver(activeCheckEvaluation(check))) return null;
  const override = component?.salvage?.dcOverride;
  if (Number.isFinite(override)) return Math.trunc(override);
  const dc = Number(check.dc);
  return Number.isFinite(dc) ? Math.trunc(dc) : 15;
}
