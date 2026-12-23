/**
 * The Interact prompt's lifecycle: the region enter and exit seams, the control and keybinding
 * re-triggers for a token already inside, and the post-close re-prompt, over call-time functions.
 */

import {
  eventToken,
  ownsToken,
  sceneTokenDocs,
  shouldPromptForEnter,
} from './interactablePredicates.js';
import { selectRepromptTokenDoc } from './regionHitTest.js';
import { EXTENSION_INTERACTABLE_TYPE } from './regions/extensionInteractableIdentity.js';
import { shouldPromptOnEnter } from './regions/interactableRegionActivation.js';
import { readInteractableBehaviorSystem } from './regions/interactableRegionFlags.js';
import { identifyRegionBehaviorRef } from './regions/interactableRegionNodeAdapter.js';

/**
 * `tokenEnter` seam, on every client. Gated on visibility, not eligibility, so a locked
 * interactable still prompts and Interact is what routes its localized denial.
 */
export function onRegionEnter(event, behavior, deps) {
  const system = readInteractableBehaviorSystem(behavior);
  if (!system) return;
  if (system.activation?.trigger !== 'regionEnter') return;

  const token = eventToken(event);
  if (!shouldPromptForEnter({ event, token, currentUser: deps.currentUser() })) return;
  if (!shouldPromptOnEnter(system)) return;

  const ref = identifyRegionBehaviorRef(behavior);
  if (!ref) return;
  raisePrompt({ behavior, system, ref, actorId: actorOf(token) }, deps);
}

/**
 * `tokenExit` seam: dismiss unconditionally. The dismissal is ref-matched and a no-op elsewhere, so
 * the showing clients drop it however the token left, GM-staged or walked out.
 */
export function onRegionExit(_event, behavior, deps) {
  const ref = identifyRegionBehaviorRef(behavior);
  if (!ref) return;
  void deps.getPromptAppClass()?.dismiss?.(behaviorRefOf(ref));
}

/** The keybinding re-trigger for the first controlled token: `true` only when it raised a prompt. */
export function interactHere(deps) {
  const controlled = deps.controlledTokens();
  const token = (Array.isArray(controlled) ? controlled : [])[0] ?? null;
  if (!token) return false;
  return deps.promptForTokenInsideRegion(token);
}

/**
 * Shared re-trigger body: {@link onRegionEnter} driven by control rather than a region event.
 * Answers `true` only when it raised a prompt.
 */
export function promptForTokenInsideRegion(tokenPlaceable, deps) {
  const tokenDoc = tokenPlaceable?.document ?? tokenPlaceable;
  if (!tokenDoc) return false;
  if (!ownsToken(tokenDoc, { isGM: deps.currentUser()?.isGM === true })) return false;
  for (const { behavior } of deps.behaviorsContainingToken(tokenPlaceable)) {
    const system = readInteractableBehaviorSystem(behavior);
    if (!system || system.activation?.trigger !== 'regionEnter') continue;
    if (!shouldPromptOnEnter(system)) continue;
    const ref = identifyRegionBehaviorRef(behavior);
    if (!ref) continue;
    // One prompt at a time: the first behaviour that raises one ends the walk.
    if (raisePrompt({ behavior, system, ref, actorId: actorOf(tokenDoc) }, deps)) return true;
  }
  return false;
}

/**
 * Re-raise the prompt after a gathering session closes, iff the token is still inside,
 * through the injected re-prompt, which re-applies the hit-test, guard and ref-matching. No-throw.
 */
export function repromptAfterClose({ ref, actorId } = {}, deps) {
  try {
    if (!ref || typeof ref !== 'object') return;
    const sceneId = ref.sceneId ?? null;
    if (!sceneId || !actorId) return;
    const scene =
      deps.getScene(sceneId) ??
      (String(deps.viewedScene()?.id ?? '') === String(sceneId) ? deps.viewedScene() : null);
    // Only re-prompt for the scene being viewed, which is any scene on a client with no canvas.
    if (!scene || !deps.viewsScene(scene.id ?? sceneId)) return;
    const tokenDoc = selectRepromptTokenDoc(sceneTokenDocs(scene), actorId);
    if (!tokenDoc) return;
    // Prefer the live placeable for its canvas centre; the document still resolves one.
    deps.promptForTokenInsideRegion(tokenDoc.object ?? tokenDoc);
  } catch {
    // Defensive: never let a re-prompt failure break the window close.
  }
}

/** Show the prompt and answer `true`, or answer `false` when it raised none. */
function raisePrompt({ behavior, system, ref, actorId }, deps) {
  if (system.interactableType === EXTENSION_INTERACTABLE_TYPE) {
    return raiseExtensionPrompt({ system, ref, actorId }, deps);
  }
  void deps.getPromptAppClass()?.show?.({
    behaviorRef: behaviorRefOf(ref),
    name: system.name || '',
    promptText: system.presentation?.promptText ?? null,
    onInteract: () =>
      deps.requestActivation(behavior, {
        actorId,
        userId: deps.currentUserId(),
        activationSource: 'regionEnter',
      }),
  });
  return true;
}

/**
 * The action label a kind gives this player for an Extension Interactable's entry, or null, in
 * which case nothing is shown, so an entry the kind withholds never flashes. No-throw.
 */
export function askExtensionPrompt(system, actorId, deps) {
  try {
    const label = deps.describeExtensionPrompt?.(system.extension, {
      actorId: actorId ?? null,
      isGM: deps.currentUser()?.isGM === true,
    });
    return typeof label === 'string' && label ? label : null;
  } catch {
    return null;
  }
}

/**
 * An Extension Interactable's prompt: the kind's label once, as its action, with no name or prompt
 * text, and only on the scene this client views, where the press works. The press opens the entry on
 * this client, once, however often the button is pressed. A caller that has just asked the kind
 * passes its `label`.
 */
export function raiseExtensionPrompt({ system, ref, actorId, label: known = null }, deps) {
  if (!deps.viewsScene(ref.sceneId)) return false;
  const label = known ?? askExtensionPrompt(system, actorId, deps);
  if (!label) return false;
  const behaviorRef = behaviorRefOf(ref);
  let pressed = false;
  void deps.getPromptAppClass()?.show?.({
    behaviorRef,
    name: '',
    label,
    promptText: null,
    onInteract: () => {
      if (pressed) return;
      pressed = true;
      deps.pressExtension?.({ ref, actorId });
    },
  });
  const providerId = system.extension?.providerId ?? null;
  deps.trackExtensionPrompt?.({ behaviorRef, ref, actorId, label, providerId });
  return true;
}

function behaviorRefOf(ref) {
  return `${ref.sceneId}.${ref.regionId}.${ref.behaviorId}`;
}

function actorOf(token) {
  return token?.actor?.id ?? token?.actorId ?? null;
}
