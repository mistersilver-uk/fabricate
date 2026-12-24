/**
 * The travel-marker move signal: the party signals and the gathering views both refresh on it, so
 * it lives in the canvas layer and the bridge re-exports it.
 */

// `handler(actorUuid)` on token movement. `updateToken` commits once per move, unlike the
// continuous `refreshToken`, so no debounce is needed.
// V13 ANIMATES token movement, and the document position and region membership only reach their
// destination once that completes — reading earlier reports the region the token just LEFT. Waits a
// frame for the animation to register, then awaits it under a timeout.
function awaitTokenMovementSettled(tokenDoc) {
  const obj = tokenDoc?.object;
  const CanvasAnimation = globalThis.CanvasAnimation;
  if (!obj || typeof CanvasAnimation?.getAnimation !== 'function') return Promise.resolve();
  const nextFrame = () =>
    new Promise((resolve) => {
      if (typeof globalThis.requestAnimationFrame === 'function')
        globalThis.requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 16);
    });
  const settle = (async () => {
    await nextFrame();
    const anim = CanvasAnimation.getAnimation(obj.animationName);
    if (anim?.promise) {
      try {
        await anim.promise;
      } catch {
        /* ignore */
      }
    }
  })();
  const timeout = new Promise((resolve) => setTimeout(resolve, 1000));
  return Promise.race([settle, timeout]);
}

export function subscribeTravelMarkerMove(handler) {
  const hooks = globalThis.Hooks;
  if (!hooks?.on || typeof handler !== 'function') return () => {};
  // The BASE world-actor uuid matches a party's `travelActorUuid` for linked and unlinked marker
  // tokens alike; the token's bound actor uuid is the fallback for a token referencing no world one.
  const actorUuidOf = (tokenDoc) =>
    (tokenDoc?.actorId ? `Actor.${tokenDoc.actorId}` : null) ?? tokenDoc?.actor?.uuid ?? null;
  // ANY token update, because V13 may not deliver movement as top-level x/y; the consumer filters
  // to real travel markers, so a non-positional update costs one quiet refetch. The notification is
  // deferred until the move settles, so the resolved region is the DESTINATION.
  const notify = (tokenDoc) => {
    const actorUuid = actorUuidOf(tokenDoc);
    awaitTokenMovementSettled(tokenDoc).then(() => handler(actorUuid));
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
