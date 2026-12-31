import { salvageDisplayDc } from '../../../../presenters/salvageCheckNeed.js';
import { resolveSalvageCheck } from '../../../../../systems/salvageCheckUsability.js';

/**
 * The DC the Component Rules inspector's salvage note states: exactly the one the player is shown
 * (`salvageDisplayDc`), so the GM preview and the player cannot disagree. It is `null` where the
 * player sees none: a progressive system, a fixed-range or count check, a roll-under or
 * character-value check, and a system whose active salvage check is off.
 *
 * @param {object | null | undefined} system The selected crafting system.
 * @param {object | null | undefined} component The component, for its salvage override.
 * @returns {number | null}
 */
export function componentSalvageDc(system, component) {
  const { mode, config, checkUsable } = resolveSalvageCheck(system);
  if (!checkUsable) return null;
  const routedType = mode === 'routed' ? (config?.type === 'fixed' ? 'fixed' : 'relative') : null;
  return salvageDisplayDc({ mode, routedType, config, component });
}
