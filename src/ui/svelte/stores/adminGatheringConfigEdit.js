/**
 * The admin store's only writer of the `gatheringConfig` setting outside the mode save and the
 * switch-on of a switched-off task (`adminGatheringSwitchOnActions.js`). Each edit runs on the
 * config read inside one write-queue turn, so it never writes over a change another writer made
 * since it was asked. While the world awaits the `1.41.0` gathering rules migration, a write keeps
 * what that migration votes on as stored (`gatheringAwaitedRules.js`), except the rules of a system
 * the edit changed, which are the GM's own.
 */
import { keptWhileAwaited } from '../../../systems/gatheringAwaitedRules.js';
import {
  NO_CHANGE,
  refuseAwaitingChange,
  updateGatheringConfig,
} from '../../../systems/gatheringConfigWriteQueue.js';
import { normalizeGatheringRules } from '../../../systems/gatheringRules.js';

import { clonePlain } from './adminStoreInternals.js';

const SETTING = 'gatheringConfig';
const DEFAULT_RULES = JSON.stringify(normalizeGatheringRules());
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
  let authored = new Set();
  async function write(config) {
    const getSetting = (key) => services.getSetting?.(key);
    const options = { authored };
    const normalized = keptWhileAwaited(
      getSetting,
      normalize(config),
      getSetting(SETTING),
      options
    );
    await services.setSetting?.(SETTING, normalized);
    viewState.update((state) => ({ ...state, gatheringConfig: clonePlain(normalized) }));
  }

  async function edit(change, afterWrite = null) {
    let answer;
    await updateGatheringConfig({ read, write }, (config) => {
      const before = rulesBySystem(config);
      answer = change(config);
      authored = changedRules(before, rulesBySystem(config));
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

/** Each system's rules in `config`, as text, to tell which an edit changed. */
const rulesBySystem = (config) =>
  new Map(
    Object.entries(config?.systems ?? {}).map(([id, slice]) => [id, JSON.stringify(slice?.rules)])
  );

/** The ids of the systems whose rules differ between `before` and `after`; a slice the edit made
 * starts from the defaults it is seeded with. */
const changedRules = (before, after) =>
  new Set(
    [...after]
      .filter(([id, rules]) => (before.get(id) ?? DEFAULT_RULES) !== rules)
      .map(([id]) => id)
  );
