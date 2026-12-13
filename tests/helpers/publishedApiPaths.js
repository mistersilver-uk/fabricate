/**
 * The `game.fabricate.api.<key>` paths a fresh bind publishes for `name`, whatever the key's casing,
 * so the contract and its deprecated alias are both found; the globals the bind needs are restored.
 */
import { bindFabricateGlobal } from '../../src/bootstrap/publicApi.js';

export function publishedApiPaths(name) {
  const saved = ['game', 'foundry', 'Hooks'].map((global) => [global, globalThis[global]]);
  Object.assign(globalThis, { game: { modules: { get: () => null } }, foundry: {}, Hooks: {} });
  try {
    bindFabricateGlobal({}, {});
    const keys = Object.keys(globalThis.game.fabricate.api);
    const paths = keys
      .filter((key) => key.toLowerCase() === name.toLowerCase())
      .map((key) => `game.fabricate.api.${key}`);
    if (paths.length < 2) throw new Error(`${name} is not published under both of its keys`);
    return paths;
  } finally {
    for (const [global, value] of saved) {
      if (value === undefined) Reflect.deleteProperty(globalThis, global);
      else globalThis[global] = value;
    }
  }
}
