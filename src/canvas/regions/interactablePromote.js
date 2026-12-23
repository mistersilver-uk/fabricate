/**
 * Pure promote-region decision for the GM Manage Interactables panel: a chosen source
 * plus a marker mode to a behaviour `system` and an optional marker spawn request. A companion's
 * entry takes its own decision, {@link decidePromoteExtension}, and every promotion attaches its
 * behaviour through {@link attachPromotedBehavior}.
 * The decisions build through the same builders every placement path uses and touch no Foundry.
 * The app shell creates any marker and resolves the environment before calling in.
 */

import { buildInteractableSourceUuid } from '../interactableResolution.js';

import { buildExtensionBehaviorSystem, INTERACTABLE_TYPES } from './interactableRegionFlags.js';

/** Supported marker kinds a promotion may request (region-only ⇒ none). */
export const PROMOTE_MARKER_KINDS = Object.freeze(['Tile', 'Drawing']);

/**
 * PURE. `{ valid: true }` or `{ valid: false, reason }` for a source pick, so the picker can name
 * the problem and disable confirm.
 */
export function validatePromoteSource({ interactableType, systemId, referenceId } = {}) {
  if (!INTERACTABLE_TYPES.includes(interactableType)) {
    return { valid: false, reason: 'type' };
  }
  if (typeof systemId !== 'string' || systemId.trim() === '') {
    return { valid: false, reason: 'system' };
  }
  if (typeof referenceId !== 'string' || referenceId.trim() === '') {
    return { valid: false, reason: 'reference' };
  }
  return { valid: true };
}

/**
 * PURE. `{ ok: false, reason }` for an invalid pick — so no half-formed behaviour is attached —
 * else `{ ok: true, behaviorSystem, marker }`. `marker` is null under `visualMode: 'none'`,
 * otherwise `{ kind, center }` at the region's shape centre so it overlays the region.
 * `buildBehaviorSystem` is injected to keep this Foundry-free.
 */
export function decidePromoteRegion({
  source,
  name,
  environmentId,
  visualMode = 'marker',
  markerKind = 'Tile',
  center = null,
  buildBehaviorSystem,
} = {}) {
  if (typeof buildBehaviorSystem !== 'function') {
    throw new TypeError('decidePromoteRegion requires a buildBehaviorSystem builder');
  }

  const validation = validatePromoteSource(source ?? {});
  if (!validation.valid) {
    return { ok: false, reason: validation.reason };
  }

  const { interactableType, systemId, referenceId } = source;
  const regionOnly = visualMode === 'none';
  const sourceUuid = buildInteractableSourceUuid({ interactableType, systemId, referenceId });

  const resolvedName = typeof name === 'string' ? name.trim() : '';
  const resolvedEnvironmentId =
    interactableType === 'gatheringTask' &&
    typeof environmentId === 'string' &&
    environmentId.trim() !== ''
      ? environmentId.trim()
      : undefined;

  const behaviorSystem = buildBehaviorSystem({
    interactableType,
    sourceUuid,
    systemId,
    toolId: interactableType === 'tool' ? referenceId : null,
    taskId: interactableType === 'gatheringTask' ? referenceId : null,
    environmentId: resolvedEnvironmentId,
    name: resolvedName,
    // Region-only ⇒ hidden and no marker; the builder leaves uuid/documentName null.
    presentation: regionOnly ? { hidden: true } : undefined,
    linkedVisual: regionOnly ? { mode: 'none' } : undefined,
  });

  return { ok: true, behaviorSystem, marker: promoteMarker({ regionOnly, markerKind, center }) };
}

// The marker a promotion asks for at the region's shape centre, or null for region only.
function promoteMarker({ regionOnly, markerKind, center }) {
  if (regionOnly) return null;
  const finite = center && Number.isFinite(Number(center.x)) && Number.isFinite(Number(center.y));
  return {
    kind: PROMOTE_MARKER_KINDS.includes(markerKind) ? markerKind : 'Tile',
    center: finite ? { x: Number(center.x), y: Number(center.y) } : null,
  };
}

/**
 * PURE. A drawn region promoted to a companion's entry: `{ ok: false, reason: 'extension' }` when
 * an id is blank, else `{ ok: true, behaviorSystem, marker }` as {@link decidePromoteRegion}
 * answers. The row takes the entry's `name`, the region keeps its own, and nothing here reads
 * the kind.
 */
export function decidePromoteExtension({
  extension,
  name = '',
  visualMode = 'marker',
  markerKind = 'Tile',
  center = null,
} = {}) {
  const regionOnly = visualMode === 'none';
  let behaviorSystem;
  try {
    behaviorSystem = buildExtensionBehaviorSystem({
      extension,
      name,
      presentation: regionOnly ? { hidden: true } : undefined,
      linkedVisual: regionOnly ? { mode: 'none' } : undefined,
    });
  } catch {
    return { ok: false, reason: 'extension' };
  }
  return { ok: true, behaviorSystem, marker: promoteMarker({ regionOnly, markerKind, center }) };
}

/**
 * EDGE. Attaches the promoted behaviour to the GM's own region and writes nothing else to it, so
 * the region is never stamped as one Fabricate made. Answers the behaviour, or null. No-throw.
 */
export async function attachPromotedBehavior(region, behaviorSystem) {
  try {
    const [created] = await region.createEmbeddedDocuments('RegionBehavior', [
      { type: 'fabricate.interactable', system: behaviorSystem },
    ]);
    return created ?? null;
  } catch {
    return null;
  }
}
