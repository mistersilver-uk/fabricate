/**
 * The `fabricate.interactable` behaviour's no-throw document hooks: creation is always allowed and
 * born inert when unconfigured, and an update never turns a row into, or out of, an Extension
 * Interactable. The decisions are the pure guards in `interactableCreationGuard.js`. A copied
 * scene or region is repaired by `interactableCopyRepair.js`, on the active GM.
 */

import { registerCopyRepairHooks } from '../canvas/regions/interactableCopyRepair.js';
import {
  buildUnconfiguredSentinelPatch,
  evaluateInteractableCreate,
  mayApplyInteractableBehaviorUpdate,
  neutralizeInheritedLinkedVisual,
} from '../canvas/regions/interactableCreationGuard.js';
import {
  isInteractableRegionBehavior,
  readInteractableBehaviorSystem,
} from '../canvas/regions/interactableRegionFlags.js';

/** Stamp the unconfigured sentinel; `updateSource` is V13's preCreate in-place mutation seam. */
function applyUnconfiguredSentinelStamp(document) {
  const system = readInteractableBehaviorSystem(document) ?? document?.system ?? {};
  const sentinel = buildUnconfiguredSentinelPatch(system);
  if (!sentinel.changed || typeof document?.updateSource !== 'function') {
    return false;
  }
  document.updateSource(sentinel.patch);
  return true;
}

/** INFO, not an error: creation succeeded and the interactable only needs configuring. */
function notifyUnconfiguredInteractableCreated() {
  const out = game.i18n?.localize?.('FABRICATE.Canvas.Interactable.Create.Unconfigured');
  const message =
    out && out !== 'FABRICATE.Canvas.Interactable.Create.Unconfigured'
      ? out
      : 'Created an unconfigured Fabricate interactable. Configure its source (type, system, tool/task) from the Interactable config panel; it stays inert until then.';
  ui.notifications?.info?.(message);
}

/** A fresh interactable NEVER inherits another's marker link; type-agnostic, so the caller gates it. */
function neutralizeInheritedInteractableLink(document) {
  const neutralised = neutralizeInheritedLinkedVisual(document?.system);
  if (neutralised.changed && typeof document?.updateSource === 'function') {
    document.updateSource({
      'system.linkedVisual.uuid': neutralised.patch.linkedVisual.uuid,
      'system.linkedVisual.documentName': neutralised.patch.linkedVisual.documentName,
    });
  }
}

/** The active GM, when one is connected; no other client writes a repair. */
function isActiveGM() {
  const active = globalThis.game?.users?.activeGM;
  return Boolean(active) && globalThis.game?.user?.id === active.id;
}

/** Register the create and update guards, in that order, then the copy repair. */
export function registerInteractableBehaviorHooks() {
  // An empty `system` is valid but unconfigured, so the behaviour is born inert.
  // An inherited marker link is neutralised, since region duplication clones `linkedVisual`.
  Hooks.on('preCreateRegionBehavior', (document) => {
    try {
      // Always allows; kept as the edge's one decision point.
      evaluateInteractableCreate(document);
      if (!isInteractableRegionBehavior(document)) {
        return;
      }

      if (applyUnconfiguredSentinelStamp(document)) {
        notifyUnconfiguredInteractableCreated();
      }
      neutralizeInheritedInteractableLink(document);
      return;
    } catch {
      // A guard error must never block an unrelated behaviour creation.
      return;
    }
  });

  // Runs on the updating client, before the write is sent. `false` cancels only this update.
  Hooks.on('preUpdateRegionBehavior', (document, changes) => {
    try {
      if (!mayApplyInteractableBehaviorUpdate(document, changes)) return false;
    } catch {
      // A guard error must never block an unrelated behaviour update.
    }
  });

  registerCopyRepairHooks({ hooks: Hooks, isActiveGM });
}
