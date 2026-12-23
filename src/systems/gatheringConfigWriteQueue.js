/**
 * This client's one write queue for the `gatheringConfig` setting. Each turn runs after the previous
 * turn's write resolved, so a writer that reads the setting inside its turn never writes over
 * another's change. Two clients writing at once are not ordered: that stays the setting's limit.
 */
let tail = Promise.resolve();

/** A change's answer when the setting it read needs no write. */
export const NO_CHANGE = Symbol('gatheringConfig.noChange');

/**
 * Runs `turn` after every earlier turn settled, answering what `turn` answers. A turn that awaits
 * another queued write never ends, and one whose write never settles holds every later turn.
 */
export function queueGatheringConfigWrite(turn) {
  const run = tail.then(() => turn());
  tail = run.catch(() => {});
  return run;
}

/**
 * Writes `change(read())` in one turn, reading inside it; answers what was written, or NO_CHANGE.
 * `change` is synchronous, so it holds no user wait and a call it makes only queues behind it.
 */
export function updateGatheringConfig({ read, write }, change) {
  return queueGatheringConfigWrite(async () => {
    const next = change(read());
    if (next === NO_CHANGE) return NO_CHANGE;
    if (typeof next?.then === 'function') throw new TypeError('A gatheringConfig change awaited');
    await write(next);
    return next;
  });
}
