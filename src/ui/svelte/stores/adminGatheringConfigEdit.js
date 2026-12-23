/**
 * The admin store's only writer of the `gatheringConfig` setting outside the mode save and the
 * switch-on of a switched-off task (`adminGatheringSwitchOnActions.js`). Each edit runs on the
 * config read inside one write-queue turn, so it never writes over a change another writer made
 * since it was asked.
 */
import {
  NO_CHANGE,
  refuseAwaitingChange,
  updateGatheringConfig,
} from '../../../systems/gatheringConfigWriteQueue.js';

import { clonePlain } from './adminStoreInternals.js';

const SETTING = 'gatheringConfig';
const UNWRITTEN = Symbol('unwritten');

/** An edit's answer that writes nothing and refreshes nothing. */
export const unwritten = (value) => ({ [UNWRITTEN]: true, value });

/**
 * `edit(change, afterWrite)`: `change(config)` changes the read in place and answers the caller's
 * result. A falsy result or `unwritten(value)` writes nothing; any other stores the normalized
 * config and shows it in `viewState`, then `afterWrite` runs and the store refreshes.
 * `apply(change, ...args)` passes `args` after the config.
 */
export function createGatheringConfigEdit({ services, viewState, read, normalize, refresh }) {
  async function write(config) {
    const normalized = normalize(config);
    await services.setSetting?.(SETTING, normalized);
    viewState.update((state) => ({ ...state, gatheringConfig: clonePlain(normalized) }));
  }

  async function edit(change, afterWrite = null) {
    let answer;
    await updateGatheringConfig({ read, write }, (config) => {
      answer = change(config);
      refuseAwaitingChange(answer);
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
