/**
 * An in-memory stand-in for `GatheringEnvironmentStore` over one record or a list, writing each
 * record in place: `get`, `list`, `update`, and the queued `patchNodeRuntime` and `mutate` the
 * node and condition writers use. A lone record also answers `get` for an unknown id as `null`.
 */
export function fakeEnvironmentStore(recordOrList) {
  const records = Array.isArray(recordOrList) ? recordOrList : [recordOrList];
  const writes = [];
  const find = (id) => records.find((env) => env?.id === id) ?? null;
  const write = (env, patch) => {
    Object.assign(env, patch);
    writes.push(patch);
    return env;
  };
  return {
    get: find,
    list: () => records,
    update: async (id, patch) => (find(id) ? write(find(id), patch) : null),
    patchNodeRuntime: async (id, change) => {
      const env = find(id);
      if (!env) return null;
      const nodeRuntime = change(structuredClone(env.nodeRuntime ?? {}), structuredClone(env));
      return nodeRuntime ? write(env, { nodeRuntime }) : null;
    },
    mutate: async (change) => {
      const next = change(structuredClone(records));
      if (!next) return null;
      for (const entry of next) if (find(entry.id)) write(find(entry.id), entry);
      return records;
    },
    writes,
    _peek: () => records[0],
  };
}
