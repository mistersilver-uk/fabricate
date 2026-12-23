/**
 * The admin store's edits of the `gatheringConfig` setting. Each runs on the config read inside one
 * write-queue turn, so an edit never writes over a change another writer made since it was asked.
 */
import { NO_CHANGE, updateGatheringConfig } from '../../../systems/gatheringConfigWriteQueue.js';

const UNWRITTEN = Symbol('unwritten');

/** An edit's answer that writes nothing and refreshes nothing. */
export const unwritten = (value) => ({ [UNWRITTEN]: true, value });

/**
 * `edit(change, afterWrite)`: `change(config)` changes the read in place and answers the caller's
 * result. A falsy result or `unwritten(value)` writes nothing; any other is written, then
 * `afterWrite` runs and the store refreshes. `apply(change, ...args)` passes `args` after config.
 */
export function createGatheringConfigEdit({ read, write, refresh }) {
  async function edit(change, afterWrite = null) {
    let answer;
    await updateGatheringConfig({ read, write }, (config) => {
      answer = change(config);
      return answer && !answer[UNWRITTEN] ? config : NO_CHANGE;
    });
    if (answer?.[UNWRITTEN]) return answer.value;
    if (!answer) return answer;
    await afterWrite?.();
    await refresh();
    return answer;
  }
  return { edit, apply: (change, ...args) => edit((config) => change(config, ...args)) };
}
