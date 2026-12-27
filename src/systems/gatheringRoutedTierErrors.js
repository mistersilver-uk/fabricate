/**
 * The Routed gathering finding the task editor's Save and the mode change's grading both read: each
 * tier of the system's gathering check routes as {@link routedGroupsFor} says, and a tier it
 * refuses blocks Save, as it refuses the attempt. A Failure set is no tier's set.
 */
import { gatheringRoutedTiers, routedGroupsFor } from './gatheringRoutedGroups.js';

/** The tiers of the system's routed gathering check that carry an id. */
export function activeGatheringRoutedTiers(system) {
  return gatheringRoutedTiers(system?.gatheringCraftingCheck);
}

/** The error strings for `groups` against `system`'s routed tiers, each led by `label`. Ambiguity
 * blocks a failing tier whatever the failure result policy, which decides only whether it awards. */
export function routedTierGroupErrors(groups, system, label) {
  return activeGatheringRoutedTiers(system).flatMap((tier) => {
    if (routedGroupsFor({ groups, tier }).status !== 'refused') return [];
    return tier.success
      ? [`${label} check tier "${tier.label}" requires exactly one matching result group`]
      : [`${label} failure tier "${tier.label}" allows at most one matching result group`];
  });
}
