/**
 * How Core's GM surfaces read an Extension Interactable row against the Interactable Kind
 * registry: its kind's label and state, the options a new marker for it takes, and the one removal
 * plan Fabricate's deletes run for a region that holds such a row. Every read is no-throw.
 */

import { interactableExtensions, planExtensionRemoval } from './interactableExtensions.js';
import { EXTENSION_INTERACTABLE_TYPE } from './regions/extensionInteractableIdentity.js';
import { findMadeMarker, planInteractableDeletion } from './regions/interactableDeletion.js';
import { readInteractableBehaviorSystem } from './regions/interactableRegionFlags.js';

/** What a row's kind says about it: listed, its entry gone, or the kind not registered. */
export const EXTENSION_ROW_STATUS = Object.freeze({
  READY: 'ready',
  MISSING: 'missing',
  KIND_OFF: 'kindOff',
});

function attempt(read) {
  try {
    return read() ?? null;
  } catch {
    return null;
  }
}

/**
 * EDGE read. An extension row's `{ providerId, entryId, label, status, entry }`, where `label` is
 * the kind's, or the providerId when the kind is not registered. Null for any other row.
 */
export function describeExtensionRow(system, { extensions = interactableExtensions } = {}) {
  if (system?.interactableType !== EXTENSION_INTERACTABLE_TYPE) return null;
  const ids = system.extension ?? {};
  const kind = attempt(() => extensions.getKind(ids.providerId, ids.kind));
  const entry = kind ? attempt(() => extensions.findEntry(ids)) : null;
  let status = EXTENSION_ROW_STATUS.READY;
  if (!kind) status = EXTENSION_ROW_STATUS.KIND_OFF;
  else if (!entry) status = EXTENSION_ROW_STATUS.MISSING;
  return Object.freeze({
    providerId: String(ids.providerId ?? ''),
    entryId: String(ids.entryId ?? ''),
    label: kind ? kind.label : String(ids.providerId ?? ''),
    status,
    entry,
  });
}

/**
 * EDGE read. The options a new marker for this row takes: `{}` for a library row, else the
 * listed entry's `markerHidden` and `markerTexture`, and `markerHidden: true` when the kind is off
 * or the entry is gone, so nothing shows to players.
 */
export function extensionMarkerOptions(system, deps) {
  const row = describeExtensionRow(system, deps);
  if (!row) return {};
  if (!row.entry) return { markerHidden: true };
  return { markerHidden: row.entry.markerHidden, texture: row.entry.markerTexture };
}

function holdsExtensionRow(region) {
  const behaviors = region?.behaviors;
  const list = typeof behaviors?.values === 'function' ? [...behaviors.values()] : [];
  return list.some(
    (behavior) =>
      attempt(() => readInteractableBehaviorSystem(behavior))?.interactableType ===
      EXTENSION_INTERACTABLE_TYPE
  );
}

/**
 * EDGE read. Fabricate's delete plan for one row and the made marker that goes after it. A region
 * that holds an Extension Interactable reads `planExtensionRemoval`, so the region goes only when
 * this row is all it holds. Any other region keeps the provenance plan.
 */
export function planRowRemoval(region, behavior) {
  if (holdsExtensionRow(region)) {
    const { plan, madeMarker } = planExtensionRemoval(region, behavior);
    return { plan, madeMarker };
  }
  const plan = planInteractableDeletion(region, {
    targetBehaviorId: behavior?.id ?? behavior?._id ?? null,
  });
  return { plan, madeMarker: findMadeMarker(behavior, { scene: region?.parent ?? null }) };
}
