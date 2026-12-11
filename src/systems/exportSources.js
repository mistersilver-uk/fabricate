/**
 * The world slices a system export carries, and the payload built from them: every export path
 * (Export, `game.fabricate.exportSystem`, Publish) builds through here, so all carry the same.
 */
import { buildExportPayload } from './CraftingSystemExporter.js';

/** The slices from the stores: `environments.list()`, each other `get()`; absent reads empty. */
export function readExportSources(stores) {
  return {
    gatheringEnvironments: stores.environments?.list?.() ?? [],
    gatheringConfig: stores.gatheringConfig || {},
    currencyConfig: stores.currency?.get?.() || {},
    travelConfig: stores.realms?.get?.() || {},
    characterLibraries: stores.characterLibraries?.get?.() || {},
    componentScope: stores.componentScope?.get?.() || {},
    essenceScope: stores.essenceScope?.get?.() || {},
    toolScope: stores.toolScope?.get?.() || {},
  };
}

/** One system's export envelope, `{ payload, recipes }`. */
export function buildSystemExport(system, { recipeManager, version, sources }) {
  const recipes = recipeManager
    .getRecipes({ craftingSystemId: system.id })
    .map((recipe) => recipe.toJSON());
  const payload = buildExportPayload(
    system,
    recipes,
    version,
    sources.gatheringEnvironments,
    sources.gatheringConfig,
    sources.currencyConfig,
    sources.travelConfig,
    sources.characterLibraries,
    sources.componentScope,
    sources.essenceScope,
    sources.toolScope
  );
  return { payload, recipes };
}
