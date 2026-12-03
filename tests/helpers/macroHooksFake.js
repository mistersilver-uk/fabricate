/**
 * A `Hooks` fake for macro-watching suites: it counts live listeners, so an unmount can be seen to
 * remove its own. `live(event?)` is every `on` minus every effective `off`.
 */

/** Install the fake; `restore()` puts back whatever `globalThis.Hooks` was before. */
export function installMacroHooks() {
  const hadOwn = Object.hasOwn(globalThis, 'Hooks');
  const previous = globalThis.Hooks;
  const listeners = new Map();
  let next = 1;
  Object.assign(globalThis, {
    Hooks: {
      on: (event, fn) => {
        listeners.set(next, { event, fn });
        return next++;
      },
      off: (event, id) => {
        if (listeners.get(id)?.event === event) listeners.delete(id);
      },
      callAll: (event, ...args) => {
        for (const row of [...listeners.values()]) if (row.event === event) row.fn(...args);
      },
    },
  });
  return {
    live: (event) =>
      event === undefined
        ? listeners.size
        : [...listeners.values()].filter((row) => row.event === event).length,
    restore: () => {
      if (hadOwn) Object.assign(globalThis, { Hooks: previous });
      else delete globalThis.Hooks;
    },
  };
}
