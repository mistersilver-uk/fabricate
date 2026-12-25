/**
 * Copied scenes and regions (`data-models/spec.md` § Copied scenes and regions). A duplicated
 * Scene keeps its embedded ids, and a created Region's behaviours skip `preCreateRegionBehavior`,
 * so a copy arrives with `linkedVisual.uuid` and the marker's reverse flag naming the original.
 * The active GM re-points each link to the same-id marker the copy brought, or clears it. The
 * planner is pure over the documents; {@link applyCopyRepair} is the no-throw edge.
 */

import { buildClearLinkedVisualFlags } from '../linkedVisuals/linkedInteractableVisual.js';

import { collectionToArray } from './coercion.js';
import {
  isInteractableRegionBehavior,
  markerNamesBehavior,
  readLinkedVisualRef,
} from './interactableRegionFlags.js';

const COLLECTIONS = Object.freeze({ Tile: 'tiles', Drawing: 'drawings', Token: 'tokens' });

const idOf = (doc) => String(doc?.id ?? doc?._id ?? '');
const trailingId = (uuid) => uuid.split('.').pop();

/** The marker `uuid` names in `scene`, by its trailing id, or null. */
function sameIdMarker(scene, documentName, uuid) {
  return scene?.[COLLECTIONS[documentName]]?.get?.(trailingId(uuid)) ?? null;
}

/** Does the marker's reverse flag name this behaviour's id in a region of the same id? */
function namesCopiedRow(marker, region, behavior) {
  const ref = readLinkedVisualRef(marker);
  return ref?.behaviorId === idOf(behavior) && trailingId(ref.regionUuid) === idOf(region);
}

/**
 * One behaviour's repair, or null when its link is its own, empty or names no other row's marker:
 * the link to write, and the marker whose reverse flag must name the copy's region, if it does not
 * already.
 */
function behaviorRepair(scene, region, behavior) {
  const linked = behavior?.system?.linkedVisual;
  const uuid = typeof linked?.uuid === 'string' ? linked.uuid.trim() : '';
  if (!uuid) return null;
  const documentName = linked.documentName;
  const marker = sameIdMarker(scene, documentName, uuid);
  if (marker && markerNamesBehavior(marker, behavior)) {
    if (marker.uuid === uuid) return null;
    return { link: { uuid: marker.uuid, documentName }, marker: null, documentName };
  }
  if (marker && namesCopiedRow(marker, region, behavior)) {
    return { link: { uuid: marker.uuid, documentName }, marker, documentName };
  }
  // NO OTHER ROW'S MARKER: gone from this scene, or linked by a macro that set no reverse flag.
  if (uuid.startsWith(`${scene.uuid}.`) && !readLinkedVisualRef(marker)) return null;
  return { link: { uuid: null, documentName: null }, marker: null, documentName };
}

function pushTo(map, key, value) {
  const list = map.get(key) ?? [];
  list.push(value);
  map.set(key, list);
}

/**
 * PURE. The writes that repair `regions` of `scene` (every region when omitted, as for a
 * duplicated scene): `{ behaviors: [{ region, updates }], markers: [{ scene, documentName,
 * updates }] }`. For a whole scene, a marker whose reverse flag names a region outside it, and
 * that no behaviour of the copy claims, loses the flag.
 */
export function planCopyRepair(scene, regions = null) {
  const wholeScene = regions === null;
  const behaviors = [];
  const markerUpdates = new Map();
  const claimed = new Set();
  for (const region of wholeScene ? collectionToArray(scene?.regions) : regions) {
    const updates = [];
    for (const behavior of collectionToArray(region?.behaviors)) {
      if (!isInteractableRegionBehavior(behavior)) continue;
      const repair = behaviorRepair(scene, region, behavior);
      if (!repair) continue;
      updates.push({ _id: idOf(behavior), system: { linkedVisual: repair.link } });
      if (!repair.marker) continue;
      claimed.add(repair.marker);
      const flags = { fabricate: { linkedRegionUuid: region.uuid } };
      pushTo(markerUpdates, repair.documentName, { _id: idOf(repair.marker), flags });
    }
    if (updates.length > 0) behaviors.push({ region, updates });
  }
  if (wholeScene) {
    for (const [documentName, key] of Object.entries(COLLECTIONS)) {
      for (const marker of collectionToArray(scene?.[key])) {
        const ref = readLinkedVisualRef(marker);
        if (!ref || claimed.has(marker) || ref.regionUuid.startsWith(`${scene.uuid}.`)) continue;
        pushTo(markerUpdates, documentName, {
          _id: idOf(marker),
          ...buildClearLinkedVisualFlags(),
        });
      }
    }
  }
  const markers = [...markerUpdates].map(([documentName, updates]) => ({
    scene,
    documentName,
    updates,
  }));
  return { behaviors, markers };
}

/**
 * EDGE, no-throw. Applies a plan: every behaviour first, so the copy stops naming the original's
 * marker before any marker is re-pointed, then one update per marker type.
 */
export async function applyCopyRepair({ behaviors = [], markers = [] } = {}) {
  for (const { region, updates } of behaviors) {
    try {
      await region.updateEmbeddedDocuments('RegionBehavior', updates);
    } catch {
      // A refused write leaves that region's link for the GM to relink.
    }
  }
  for (const { scene, documentName, updates } of markers) {
    try {
      await scene.updateEmbeddedDocuments(documentName, updates);
    } catch {
      // A marker left naming the original is still never reached from the copy.
    }
  }
}

async function repairSafely(plan, isActiveGM) {
  try {
    if (isActiveGM() !== true) return;
    await applyCopyRepair(plan());
  } catch {
    // Defensive: a repair never throws into Foundry's create hook.
  }
}

/** Bind the active GM's repair to `createScene` and `createRegion`. */
export function registerCopyRepairHooks({ hooks, isActiveGM }) {
  hooks.on('createScene', (scene) => repairSafely(() => planCopyRepair(scene), isActiveGM));
  hooks.on('createRegion', (region, options) => {
    // AN UNDONE DELETE IS NO COPY: its marker comes back by an undo of its own, still linked.
    if (options?.isUndo === true) return;
    return repairSafely(() => planCopyRepair(region?.parent, [region]), isActiveGM);
  });
}
