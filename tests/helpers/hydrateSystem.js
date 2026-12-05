/**
 * Hydrate raw persisted systems through `CraftingSystemManager.initialize()`, the public route
 * that normalizes them, instead of reaching for the private `_normalizeSystem`.
 */
import { FABRICATE_SETTINGS_NAMESPACE, SETTING_KEYS } from '../../src/config/settings.js';

const { CraftingSystemManager } = await import('../../src/systems/CraftingSystemManager.js');

/** No store is read from `game.fabricate`: each is an explicit seam, `null` meaning none. */
const NO_STORES = {
  componentScopeStore: null,
  essenceScopeStore: null,
  toolScopeStore: null,
  characterLibrariesStore: null,
};

/**
 * A fresh manager (`initialize()` runs once per manager) whose persisted systems are `raws`.
 * Keep the recipe manager `null` (or without `save`): one with `getRecipes` and `save` runs the
 * legacy recipe-item migration, which this route never meant to exercise. `globalThis.game` must
 * exist, and calls must not overlap, since the `game.settings.get` wrap is global.
 *
 * @param {object[]} raws
 * @param {{ seams?: object, recipeManager?: object|null }} [options]
 * @returns {Promise<CraftingSystemManager>}
 */
export async function hydrateSystems(raws, { seams = {}, recipeManager = null } = {}) {
  const manager = new CraftingSystemManager(recipeManager, { ...NO_STORES, ...seams });
  // A harness may install `game` without `settings`; the wrap is then added and removed whole.
  const { game } = globalThis;
  const hadSettings = Object.hasOwn(game, 'settings');
  const settings = (game.settings ??= {});
  const hadGet = Object.hasOwn(settings, 'get');
  const originalGet = settings.get;
  settings.get = (namespace, key) =>
    namespace === FABRICATE_SETTINGS_NAMESPACE && key === SETTING_KEYS.CRAFTING_SYSTEMS
      ? raws
      : originalGet?.call(settings, namespace, key);
  try {
    await manager.initialize();
  } finally {
    if (!hadSettings) delete game.settings;
    else if (hadGet) settings.get = originalGet;
    else delete settings.get;
  }
  return manager;
}

/** One raw system, hydrated; returns the manager's normalized system, looked up by `raw.id`. */
export async function hydrateSystem(raw, options) {
  const manager = await hydrateSystems([raw], options);
  return manager.getSystem(raw.id);
}
