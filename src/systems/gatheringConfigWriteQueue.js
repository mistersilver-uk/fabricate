/**
 * This client's one write queue for the `gatheringConfig` setting. Each turn runs after the previous
 * turn's write resolved, so a writer that reads the setting inside its turn never writes over
 * another's change. Two clients writing at once are not ordered: that stays the setting's limit.
 */
let tail = Promise.resolve();

/** Runs `turn` after every earlier turn settled, answering what `turn` answers. */
export function queueGatheringConfigWrite(turn) {
  const run = tail.then(() => turn());
  tail = run.catch(() => {});
  return run;
}
