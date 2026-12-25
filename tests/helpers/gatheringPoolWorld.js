/**
 * A world whose document writes are really asynchronous: each `setFlag` and `setSetting` waits on
 * a gate, and its change becomes visible only when the gate acknowledges it, as a Foundry document
 * shows an update only once the server answers. `settle` drives the gate until the given promises
 * end. Without this, a write that lands at once hides every lost update a queue exists to prevent.
 */
import { applyFaithfulWrite } from './forcedDeletion.js';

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
