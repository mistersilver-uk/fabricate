/**
 * The Routed gathering finding the task editor's Save and the mode change's grading both read: each
 * tier of the system's gathering check routes as {@link routedGroupsFor} says, and a tier it
 * refuses blocks Save, as it refuses the attempt. A Failure set is no tier's set.
 */
import {
  gatheringRoutedTiers,
  ROUTED_TIER_UNROUTED,
  routedGroupsFor,
} from './gatheringRoutedGroups.js';

/** What every finding below ends with, so the task editor can draw it as its own row instead. */
export const ROUTED_TIER_FINDING =
  / outcome "[^"]*" is assigned to (?:no result set|several result sets)$/;

/** The tiers of the system's routed gathering check that carry an id. */
export function activeGatheringRoutedTiers(system) {
  return gatheringRoutedTiers(system?.gatheringCraftingCheck);
}

/** The error strings for `groups` against `system`'s routed tiers, each led by `label`. Ambiguity
 * blocks a failing tier whatever the failure result policy, which decides only whether it awards. */
export function routedTierGroupErrors(groups, system, label) {
  return activeGatheringRoutedTiers(system).flatMap((tier) => {
    const route = routedGroupsFor({ groups, tier });
    if (route.status !== 'refused') return [];
    return route.code === ROUTED_TIER_UNROUTED
      ? [`${label} success outcome "${tier.label}" is assigned to no result set`]
      : [`${label} outcome "${tier.label}" is assigned to several result sets`];
  });
}
