/**
 * The active GM's reconcile of each Extension Interactable's Tile or Drawing marker `hidden`
 * against its kind, run when a kind refreshes its interactables, a kind registers or goes, or the canvas is ready.
 * Every placed scene is walked, and each scene and marker document type takes one batched update.
 */

import {
  createKindReader,
  describeExtensionRow,
  EXTENSION_ROW_STATUS,
  rowMarkerHidden,
} from './interactableExtensionRows.js';
import { resolveLinkedVisual } from './linkedVisuals/linkedInteractableVisual.js';
import {
  markerNamesBehavior,
  readInteractableBehaviorSystem,
} from './regions/interactableRegionFlags.js';

const MARKER_KINDS = Object.freeze(['Tile', 'Drawing']);

function iterate(collection) {
  if (!collection) return [];
  if (typeof collection[Symbol.iterator] === 'function') return collection;
  if (Array.isArray(collection?.contents)) return collection.contents;
  if (typeof collection?.values === 'function') return collection.values();
  return [];
}

/**
 * PURE over the reader. Whether the row's marker should be hidden, or null when the kind is not
 * registered or cannot be read, so nothing is written. An entry that is gone is always hidden.
 */
export function extensionMarkerTarget(system, reader) {
  const row = describeExtensionRow(system, { reader });
  if (!row) return null;
  if (row.status === EXTENSION_ROW_STATUS.MISSING) return true;
  if (row.status !== EXTENSION_ROW_STATUS.READY) return null;
  return rowMarkerHidden(system, { reader });
}

/** The row's own Tile or Drawing marker on `scene` and its `hidden` target, or null. */
function markerChange(behavior, scene, { providerId, reader }) {
  const system = readInteractableBehaviorSystem(behavior);
  if (system?.interactableType !== 'extension') return null;
  if (providerId && system?.extension?.providerId !== providerId) return null;
  const resolved = resolveLinkedVisual(system, { scene });
  const marker = resolved?.doc;
  const id = marker?.id ?? marker?._id;
  if (!MARKER_KINDS.includes(resolved?.documentName) || !id) return null;
  if (marker.parent && marker.parent !== scene) return null;
  if (!markerNamesBehavior(marker, behavior)) return null;
  const hidden = extensionMarkerTarget(system, reader);
  if (hidden === null || (marker.hidden === true) === hidden) return null;
  return { documentName: resolved.documentName, _id: id, hidden };
}

function safeMarkerChange(behavior, scene, options) {
  try {
    return markerChange(behavior, scene, options);
  } catch {
    return null;
  }
}

/**
 * EDGE read, no-throw. `[{ scene, documentName, updates: [{ _id, hidden }] }]` for every marker
 * whose `hidden` differs from its kind's answer, one entry per scene and document type. An empty
 * `providerId` reads every provider's rows.
 */
export function planExtensionMarkerUpdates(scenes, { providerId = '', reader } = {}) {
  const read = reader ?? createKindReader();
  const batches = [];
  for (const scene of iterate(scenes)) {
    const byKind = new Map();
    for (const region of iterate(scene?.regions)) {
      for (const behavior of iterate(region?.behaviors)) {
        const change = safeMarkerChange(behavior, scene, { providerId, reader: read });
        if (!change) continue;
        const updates = byKind.get(change.documentName) ?? [];
        updates.push({ _id: change._id, hidden: change.hidden });
        byKind.set(change.documentName, updates);
      }
    }
    for (const [documentName, updates] of byKind) batches.push({ scene, documentName, updates });
  }
  return batches;
}

/**
 * EDGE. `schedule({ providerId })` queues one reconcile, merged with any not yet started, and run
 * after the one in flight, so a marker's writes land in the order they were decided. Only the
 * active GM writes. Answers the queued pass's promise, which never rejects.
 */
export function createExtensionMarkerSync({ scenes, isActiveGM, update }) {
  let queued = null;
  let running = Promise.resolve();

  async function pass(providerId) {
    const reader = createKindReader();
    for (const scene of iterate(scenes?.())) {
      for (const kind of MARKER_KINDS) {
        if (isActiveGM?.() !== true) return;
        // PLANNED AS IT IS WRITTEN: Foundry refuses a whole batch naming one deleted marker.
        const batch = planExtensionMarkerUpdates([scene], { providerId, reader }).find(
          ({ documentName }) => documentName === kind
        );
        if (!batch) continue;
        try {
          await update(scene, kind, batch.updates);
        } catch {
          // One refused write leaves the others to reconcile.
        }
      }
    }
  }

  function schedule(scope = {}) {
    const providerId = typeof scope?.providerId === 'string' ? scope.providerId : '';
    if (queued) {
      if (queued.providerId !== providerId) queued.providerId = '';
      return queued.done;
    }
    const next = { providerId };
    queued = next;
    next.done = running.then(() => {
      queued = null;
      return pass(next.providerId);
    });
    next.done = next.done.catch(() => {});
    running = next.done;
    return next.done;
  }

  return Object.freeze({ schedule });
}
