import { readStackQuantity } from '../systems/itemStackQuantity.js';

import { findComponentByName } from './componentNameMatch.js';
import { essencesOfItem } from './itemEssences.js';
import { itemHasComponentIdentityFlag, resolveComponentForItem } from './sourceUuid.js';

export function findMatchingComponent(item, components = [], systemId) {
  if (!item || !Array.isArray(components)) return null;

  // Deterministic precedence: the list-aware, system-scoped identity/source-ref resolver is
  // authoritative; name is a compatibility fallback for components created before source refs
  // existed.
  const resolved = resolveComponentForItem(item, components, systemId);
  if (resolved) return resolved;

  // Suppress the cross-system name fallback for an item that already carries a durable component
  // identity.
  if (itemHasComponentIdentityFlag(item)) return null;

  // Case-insensitive name fallback via the shared helper (warn-once telemetry).
  return findComponentByName(item, components, { caseSensitive: false, systemId });
}

/** Resolve the essences a submitted/available item contributes. */
export function resolveItemEssences(
  item,
  components = [],
  systemId = null,
  resolveComponent = findMatchingComponent
) {
  return essencesOfItem(item, () => resolveComponent(item, components, systemId));
}

export function accumulateItemEssences(
  items = [],
  {
    components = [],
    systemId,
    multiplyByQuantity = false,
    resolveComponent = findMatchingComponent,
  } = {}
) {
  const accumulated = {};

  for (const item of items || []) {
    const essences = resolveItemEssences(item, components, systemId, resolveComponent);
    const multiplier = multiplyByQuantity ? readStackQuantity(item) : 1;

    for (const [type, quantity] of Object.entries(essences)) {
      accumulated[type] = (accumulated[type] || 0) + quantity * multiplier;
    }
  }

  return accumulated;
}

/**
 * Accumulate essences from pre-bucketed alchemy submission records — the true bucket-once essence
 * path.
 */
export function accumulateSubmissionEssences(records = [], { components = [] } = {}) {
  const accumulated = {};
  const byId = new Map();
  for (const component of Array.isArray(components) ? components : []) {
    if (component?.id != null) byId.set(component.id, component);
  }

  for (const record of records || []) {
    const essences = essencesOfItem(record?.item, () =>
      record?.componentId == null ? null : byId.get(record.componentId)
    );

    for (const [type, quantity] of Object.entries(essences)) {
      accumulated[type] = (accumulated[type] || 0) + quantity;
    }
  }

  return accumulated;
}
