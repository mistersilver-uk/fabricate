/**
 * The travel-marker move signal: the party signals and the gathering views both refresh on it, so
 * it lives in the canvas layer and the bridge re-exports it.
 */

// `handler(actorUuid)` on token movement. `updateToken` commits once per move, unlike the
// continuous `refreshToken`, so no debounce is needed.
// Foundry ANIMATES token movement, and the document position and region membership only reach their
// destination once that completes — reading earlier reports the region the token just LEFT. Waits a
// frame for the animation to register, then awaits it under a timeout.
const SETTLE_TIMEOUT_MS = 1000;

const nextFrame = () =>
  new Promise((resolve) => {
    if (typeof globalThis.requestAnimationFrame === 'function') {
      globalThis.requestAnimationFrame(() => resolve());
    } else setTimeout(resolve, 16);
  });

/** The token's running movement animation: V14's `movementAnimationPromise`, else V13's lookup. */
function movementAnimation(token) {
  if ('movementAnimationPromise' in token) return token.movementAnimationPromise ?? null;
  const CanvasAnimation = globalThis.CanvasAnimation;
  if (typeof CanvasAnimation?.getAnimation !== 'function') return null;
  return CanvasAnimation.getAnimation(token.animationName)?.promise ?? null;
}

async function awaitTokenMovementSettled(tokenDoc) {
  const token = tokenDoc?.object;
  if (!token) return;
  const settle = (async () => {
    await nextFrame();
    // A cancelled or failed animation still ends the move.
    await movementAnimation(token)?.catch?.(() => {});
  })();
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, SETTLE_TIMEOUT_MS);
  });
  try {
    await Promise.race([settle, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Subscribe `handler(actorUuid)` to travel-marker moves. `isMarker(actorUuid)`, when given, is asked
 * first, so a token that is no marker costs one cheap test and never waits for its animation.
 */
export function subscribeTravelMarkerMove(handler, { isMarker } = {}) {
  const hooks = globalThis.Hooks;
  if (!hooks?.on || typeof handler !== 'function') return () => {};
  // The BASE world-actor uuid matches a party's `travelActorUuid` for linked and unlinked marker
  // tokens alike; the token's bound actor uuid is the fallback for a token referencing no world one.
  const actorUuidOf = (tokenDoc) =>
    (tokenDoc?.actorId ? `Actor.${tokenDoc.actorId}` : null) ?? tokenDoc?.actor?.uuid ?? null;
  // ANY token update, because V13 may not deliver movement as top-level x/y. The notification is
  // deferred until the move settles, so the resolved region is the DESTINATION.
  const notify = (tokenDoc) => {
    const actorUuid = actorUuidOf(tokenDoc);
    if (typeof isMarker === 'function' && !isMarker(actorUuid)) return;
    awaitTokenMovementSettled(tokenDoc)
      .then(() => handler(actorUuid))
      .catch((error) => console.error('Fabricate | A travel-marker move handler failed', error));
  };
  const updateId = hooks.on('updateToken', notify);
  const createId = hooks.on('createToken', notify);
  const deleteId = hooks.on('deleteToken', notify);
  return () => {
    hooks.off?.('updateToken', updateId);
    hooks.off?.('createToken', createId);
    hooks.off?.('deleteToken', deleteId);
  };
}
