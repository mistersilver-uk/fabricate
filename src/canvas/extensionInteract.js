/**
 * Pressing an Extension Interactable's prompt, and keeping a showing prompt true to its kind. The
 * entry opens on the pressing client through its kind's `onInteract`: it never goes through the
 * activation socket or the GM's grant. Fabricate's own gates run first, at the press, against the
 * behaviour as it is then.
 */

import { askExtensionPrompt, raiseExtensionPrompt } from './regionEnterPrompt.js';
import { EXTENSION_INTERACTABLE_TYPE } from './regions/extensionInteractableIdentity.js';
import {
  activationDenialMessageKey,
  evaluateActivationEligibility,
  shouldPromptOnEnter,
} from './regions/interactableRegionActivation.js';
import { readInteractableBehaviorSystem } from './regions/interactableRegionFlags.js';

/**
 * The behaviour a prompt was raised for and its kind's label, read now, or null: it is gone, is
 * not an Extension Interactable, is off the viewed scene, is concealed, or its kind withholds it.
 */
function liveExtensionRow({ ref, actorId }, deps) {
  const behavior = deps.resolveBehavior(ref);
  const system = readInteractableBehaviorSystem(behavior);
  if (system?.interactableType !== EXTENSION_INTERACTABLE_TYPE) return null;
  if (String(deps.viewedScene()?.id ?? '') !== String(ref?.sceneId ?? '')) return null;
  if (!shouldPromptOnEnter(system)) return null;
  const label = askExtensionPrompt(system, actorId, deps);
  return label ? { behavior, system, label } : null;
}

function deny(reason, deps) {
  deps.notifyWarn(deps.localize(activationDenialMessageKey(reason)));
  return false;
}

/**
 * The press. A row that is now concealed or withdrawn by its kind opens nothing and says nothing,
 * since the prompt is all a player saw. Locked and the other eligibility gates, actor control and
 * containment warn as they do for a library row. `onClose` re-prompts once. No-throw.
 */
export function interactWithExtension({ ref, actorId = null } = {}, deps) {
  try {
    const row = liveExtensionRow({ ref, actorId }, deps);
    if (!row) return false;
    const isGM = deps.currentUser()?.isGM === true;
    const eligibility = evaluateActivationEligibility(row.system, { now: deps.worldTime(), isGM });
    if (!eligibility.eligible) return deny(eligibility.reason, deps);
    if (!isGM && !deps.canControlActor(deps.currentUserId(), actorId)) {
      return deny('CANNOT_CONTROL_ACTOR', deps);
    }
    if (deps.tokenInside(row.behavior, actorId) === false) return deny('TOKEN_NOT_INSIDE', deps);
    let closed = false;
    const onClose = () => {
      if (closed) return;
      closed = true;
      deps.onClose({ ref, actorId });
    };
    return deps.interactExtension(row.system.extension, { actorId, isGM, onClose });
  } catch {
    return false;
  }
}

/**
 * Re-read the showing prompt for `scope.providerId`, or for every provider when it names none:
 * close it when its row no longer prompts, and show the kind's new label when it changed. A
 * prompt that another prompt replaced is left alone. No-throw.
 */
export function refreshExtensionPrompt(scope, deps) {
  try {
    const shown = deps.trackedExtensionPrompt();
    if (!shown) return;
    const PromptApp = deps.getPromptAppClass();
    if (PromptApp?.showingRef?.() !== shown.behaviorRef) {
      deps.trackExtensionPrompt(null);
      return;
    }
    if (scope?.providerId && scope.providerId !== shown.providerId) return;
    const row = liveExtensionRow(shown, deps);
    if (!row) {
      deps.trackExtensionPrompt(null);
      PromptApp.dismiss?.(shown.behaviorRef);
      return;
    }
    if (row.label !== shown.label) {
      const { ref, actorId } = shown;
      raiseExtensionPrompt({ system: row.system, ref, actorId, label: row.label }, deps);
    }
  } catch {
    // Defensive: a refresh never breaks the caller.
  }
}
