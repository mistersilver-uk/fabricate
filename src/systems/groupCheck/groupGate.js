/**
 * The gate every plain craft and salvage passes before it spends, rolls or writes anything.
 * A required group subject answers `group-check-required` unless `trusted` is a registered
 * trusted group context.
 */
import { groupRequirementRefusal } from './groupSettings.js';

/**
 * The refusal of a plain craft (`kind: 'crafting'`, a recipe) or salvage (`'salvage'`, a
 * component) of `subject` in `system`, or null when it may go ahead.
 */
export function groupGateRefusal(kind, system, subject, trusted = null) {
  return groupRequirementRefusal({ kind, system, subject, trusted });
}
