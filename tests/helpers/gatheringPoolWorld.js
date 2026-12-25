/**
 * A world whose document writes are really asynchronous: each `setFlag` and `setSetting` waits on
 * a gate, and its change becomes visible only when the gate acknowledges it, as a Foundry document
 * shows an update only once the server answers. `settle` drives the gate until the given promises
 * end. Without this, a write that lands at once hides every lost update a queue exists to prevent.
 */
import { SETTING_KEYS } from '../../src/config/settings.js';
import { GatheringEnvironmentStore } from '../../src/systems/GatheringEnvironmentStore.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';

import { applyFaithfulWrite } from './forcedDeletion.js';
import { UPGRADED_WORLD } from './gathering.js';

const MAX_ROUNDS = 1000;

export function createPoolWorld() {
  const pending = [];
  const writes = { actor: [], setting: [] };

  const gate = (apply) =>
    new Promise((resolve) => {
      pending.push(() => resolve(apply()));
    });

  /** Acknowledge writes in arrival order, one round per macrotask, until every promise ends. */
  async function settle(...promises) {
    let done = false;
    const outcome = Promise.allSettled(promises).then((results) => {
      done = true;
      return results;
    });
    for (let round = 0; !done; round += 1) {
      if (round > MAX_ROUNDS) throw new Error('pool world: a write never settled');
      await new Promise((resolve) => setImmediate(resolve));
      const due = [...pending];
      pending.length = 0;
      for (const acknowledge of due) acknowledge();
    }
    const results = await outcome;
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    return results.map((result) => result.value);
  }

  /**
   * An actor whose flag writes merge as Foundry merges them. With `bypassQueue`, each read of its
   * uuid is a new string, so every turn lands on its own queue key and none waits for another.
   */
  function actor({ id = 'actor-1', bypassQueue = false, flags = {} } = {}) {
    let reads = 0;
    const visible = { fabricate: structuredClone(flags) };
    return {
      id,
      name: id,
      get uuid() {
        reads += 1;
        return bypassQueue ? `Actor.${id}#${reads}` : `Actor.${id}`;
      },
      getFlag: (namespace, key) => structuredClone(visible[namespace]?.[key]),
      setFlag(namespace, key, value) {
        writes.actor.push({ key, value: structuredClone(value) });
        const sent = structuredClone(value);
        return gate(() => {
          applyFaithfulWrite(visible, `${namespace}.${key}`, sent);
          return this;
        });
      },
      _visible: visible,
    };
  }

  /** A world-setting seam: `setSetting` replaces the value once acknowledged. */
  function settings(initial = {}) {
    const values = new Map(Object.entries(structuredClone(initial)));
    return {
      getSetting: (key) => structuredClone(values.get(key)),
      setSetting: (key, value) => {
        writes.setting.push({ key, value: structuredClone(value) });
        const sent = structuredClone(value);
        return gate(() => {
          values.set(key, sent);
          return structuredClone(sent);
        });
      },
      _values: values,
    };
  }

  return { actor, settings, settle, writes };
}

export const POOL_SYSTEM = 'sys-pool';
export const OTHER_SYSTEM = 'sys-other';

/**
 * The real environment store and rich-state service over the world's gated settings, as the GM's
 * client holds them. `config` is the gathering config; `realms` the world realm library.
 */
export function poolServices(world, { environments, config, realms = [], evaluateExpression }) {
  const seam = world.settings({
    [SETTING_KEYS.GATHERING_ENVIRONMENTS]: environments,
    [SETTING_KEYS.GATHERING_CONFIG]: config,
    [UPGRADED_WORLD[0]]: UPGRADED_WORLD[1],
  });
  const store = new GatheringEnvironmentStore({
    ...seam,
    getSystems: () =>
      [POOL_SYSTEM, OTHER_SYSTEM].map((id) => ({
        id,
        enabled: true,
        features: { gathering: true },
      })),
    travelStore: { list: () => realms },
    randomID: () => 'copy',
  });
  store.load();
  const hooks = [];
  const service = new GatheringRichStateService({
    ...seam,
    environmentStore: store,
    settingKey: SETTING_KEYS.GATHERING_CONFIG,
    nowWorldTime: () => 0,
    evaluateExpression,
    hooks: {
      callAll: (name, payload) => {
        hooks.push({ name, payload });
      },
    },
  });
  return { store, service, seam, hooks };
}

/** Let every store turn start at once, each reading the list as last published. */
export function bypassStoreQueue(store) {
  const turn = GatheringEnvironmentStore.prototype._turn;
  store._turn = (compute, options) => {
    store._tail = Promise.resolve();
    return turn.call(store, compute, options);
  };
}
