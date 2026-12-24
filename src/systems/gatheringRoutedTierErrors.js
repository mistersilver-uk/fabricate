/**
 * The Routed gathering finding the task editor's Save and the mode change's grading both read: each
 * success tier of the system's gathering check needs exactly one result group of its name, and a
 * failure tier whose results the policy allows at most one.
 */
import { permitsFailureResults } from '../utils/failureResultPolicy.js';
import { normalizeRoutedName } from '../utils/routedOutcomeKeywords.js';

import { successSets } from './gatheringEngineInternals.js';

/** The tiers of the system's routed gathering check that carry an id. */
export function activeGatheringRoutedTiers(system) {
  const routed = system?.gatheringCraftingCheck?.routed;
  const tiers = routed?.type === 'fixed' ? routed.fixedOutcomes : routed?.relativeOutcomes;
  return Array.isArray(tiers) ? tiers.filter((tier) => tier?.id) : [];
}

/** The error strings for `groups` against `system`'s routed tiers, each led by `label`. A Failure
 * set (`role: 'failure'`) is no tier's group, whatever its name. */
export function routedTierGroupErrors(groups, system, label) {
  const list = successSets({ resultGroups: groups });
  const failureResultsAllowed = permitsFailureResults(
    system?.gatheringCraftingCheck?.failureResultPolicy
  );
  const errors = [];
  for (const tier of activeGatheringRoutedTiers(system)) {
    if (tier.success !== true && !failureResultsAllowed) continue;
    const tierName = String(tier.name || tier.id).trim();
    const name = normalizeRoutedName(tierName);
    const matchCount = list.filter((group) => normalizeRoutedName(group?.name) === name).length;
    if (tier.success === true && matchCount !== 1) {
      errors.push(`${label} check tier "${tierName}" requires exactly one matching result group`);
    } else if (tier.success !== true && matchCount > 1) {
      errors.push(`${label} failure tier "${tierName}" allows at most one matching result group`);
    }
  }
  return errors;
}
