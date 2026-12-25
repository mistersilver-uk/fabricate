/**
 * This client's one write queue for the `gatheringConfig` setting. Each turn starts after the last
 * settled, so a writer reading inside its turn never writes over another's change; two clients
 * are not ordered. A turn awaiting another queued write, or a write that never settles, holds it.
 */
let tail = Promise.resolve();

/** A change's answer when the setting it read needs no write. */
export const NO_CHANGE = Symbol('gatheringConfig.noChange');

export function queueGatheringConfigWrite(turn) {
  const run = tail.then(() => turn());
  tail = run.catch(() => {});
  return run;
}

/** A change must not wait inside its turn. */
export function refuseAwaitingChange(answer) {
  if (typeof answer?.then === 'function') throw new TypeError('A gatheringConfig change awaited');
}

/** Writes synchronous `change(read())` in one turn; answers what was written, or NO_CHANGE. */
export function updateGatheringConfig({ read, write }, change) {
  return queueGatheringConfigWrite(async () => {
    const next = change(read());
    if (next === NO_CHANGE) return NO_CHANGE;
    refuseAwaitingChange(next);
    await write(next);
    return next;
  });
}
