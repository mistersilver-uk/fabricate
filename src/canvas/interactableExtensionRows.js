/**
 * How Core's GM surfaces read an Extension Interactable row against the Interactable Kind
 * registry: its kind's label and state, whether its marker may show, the options a new marker for
 * it takes, and the one removal plan Fabricate's deletes run for a region that holds such a row.
 * Every read is no-throw.
 */

import { interactableExtensions, planExtensionRemoval } from './interactableExtensions.js';
import { EXTENSION_INTERACTABLE_TYPE } from './regions/extensionInteractableIdentity.js';
import { findMadeMarker, planInteractableDeletion } from './regions/interactableDeletion.js';
import { resolveMarkerHidden } from './regions/interactableRegionActivation.js';
import { readInteractableBehaviorSystem } from './regions/interactableRegionFlags.js';

/**
 * What a row's kind says about it: listed, its entry gone, the kind's entries could not be read,
 * or the kind not registered.
 */
export const EXTENSION_ROW_STATUS = Object.freeze({
  READY: 'ready',
  MISSING: 'missing',
  UNREADABLE: 'unreadable',
  KIND_OFF: 'kindOff',
});

function attempt(read) {
  try {
    return read() ?? null;
  } catch {
    return null;
  }
}

const UNREAD = Object.freeze({ readable: false, entries: [] });

/**
 * EDGE read. A reader that asks each kind for its entries once, however many rows a listing
 * holds: `read(ids)` answers `{ kind, readable, entries }`.
 */
export function createKindReader(extensions = interactableExtensions) {
  const lists = new Map();
  function read({ providerId, kind } = {}) {
    const key = `${providerId}:${kind}`;
    if (!lists.has(key)) {
      const record = attempt(() => extensions.getKind(providerId, kind));
      const list = record ? (attempt(() => extensions.readEntryList(record)) ?? UNREAD) : UNREAD;
      lists.set(key, { kind: record, ...list });
    }
    return lists.get(key);
  }
  const moduleTitle = (providerId) =>
    attempt(() => extensions.moduleTitle(providerId)) || String(providerId ?? '');
  return Object.freeze({ read, moduleTitle });
}

function statusOf(list, entry) {
  if (!list.kind) return EXTENSION_ROW_STATUS.KIND_OFF;
  if (!list.readable) return EXTENSION_ROW_STATUS.UNREADABLE;
  return entry ? EXTENSION_ROW_STATUS.READY : EXTENSION_ROW_STATUS.MISSING;
}

/**
 * EDGE read. An extension row's `{ providerId, moduleName, entryId, label, status, entry }`, where
 * `moduleName` is the provider's module title, or its id when it is not installed, and `label` is
 * the kind's, or `moduleName` when the kind is not registered. Null for any other row. Pass one
 * `reader` across a listing so each kind is read once.
 */
export function describeExtensionRow(system, { reader = createKindReader() } = {}) {
  if (system?.interactableType !== EXTENSION_INTERACTABLE_TYPE) return null;
  const ids = system.extension ?? {};
  const list = reader.read(ids);
  const entry = list.entries.find((candidate) => candidate.entryId === ids.entryId) ?? null;
  const moduleName = reader.moduleTitle(ids.providerId);
  return Object.freeze({
    providerId: String(ids.providerId ?? ''),
    moduleName,
    entryId: String(ids.entryId ?? ''),
    label: list.kind ? list.kind.label : moduleName,
    status: statusOf(list, entry),
    entry,
  });
}

/**
 * EDGE read. The options a new marker for this row takes: `{}` for a library row, else the
 * listed entry's `markerHidden` and `markerTexture`, and `markerHidden: true` when the kind is off,
 * its entries cannot be read or the entry is gone, so nothing shows to players.
 */
export function extensionMarkerOptions(system, deps) {
  const row = attempt(() => describeExtensionRow(system, deps));
  if (system?.interactableType !== EXTENSION_INTERACTABLE_TYPE) return {};
  if (!row?.entry) return { markerHidden: true };
  return { markerHidden: row.entry.markerHidden, texture: row.entry.markerTexture };
}

/**
 * EDGE read. Whether a row's marker should be hidden now: concealed by its own state, or, for an
 * Extension Interactable, unless its listed entry says `markerHidden: false`. A kind that is off,
 * unreadable or no longer lists the entry always hides it.
 */
export function rowMarkerHidden(system, deps) {
  if (resolveMarkerHidden(system)) return true;
  return extensionMarkerOptions(system, deps).markerHidden === true;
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
 * this row is all it holds, and a planner that throws removes only this behaviour, with no marker.
 * Any other region keeps the provenance plan.
 */
export function planRowRemoval(region, behavior) {
  const behaviorId = behavior?.id ?? behavior?._id ?? null;
  if (holdsExtensionRow(region)) {
    try {
      const { plan, madeMarker } = planExtensionRemoval(region, behavior);
      return { plan, madeMarker };
    } catch {
      const plan = {
        scope: 'behavior',
        behaviorIds: [behaviorId],
        clearRegionOwnershipFlag: false,
      };
      return { plan, madeMarker: null };
    }
  }
  const plan = planInteractableDeletion(region, { targetBehaviorId: behaviorId });
  return { plan, madeMarker: findMadeMarker(behavior, { scene: region?.parent ?? null }) };
}
