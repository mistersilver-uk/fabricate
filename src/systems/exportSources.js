/**
 * The world slices a system export carries, and the payload built from them: every export path
 * (Export, `game.fabricate.exportSystem`, Publish) builds through here, so all carry the same.
 */
import { holdsProgressive } from '../migration/migrateGatheringProgressiveEvents.js';

import { buildExportPayload } from './CraftingSystemExporter.js';
import {
  MIGRATION_VERSION_SETTING,
  resolveGatheringResolution,
  withGatheringSystemMode,
} from './gatheringResolutionMode.js';

/**
 * The slices from the stores: `environments.list()`, each other `get()`; absent reads empty. The
 * gathering config and the world's migration version are read through `getSetting(key)`, unless
 * `gatheringConfig` is given.
 */
export function readExportSources(stores) {
  return {
    gatheringEnvironments: stores.environments?.list?.() ?? [],
    gatheringConfig: stores.gatheringConfig || stores.getSetting?.('gatheringConfig') || {},
    migrationVersion: stores.getSetting?.(MIGRATION_VERSION_SETTING) ?? null,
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
  stampGatheringMode(payload, system, sources.migrationVersion);
  stampProgressiveEvents(payload);
  return { payload, recipes };
}

/** The bundle's slice stamped with the mode its system resolves in, so importing it elects
 * nothing; a slice the world still reads the legacy way is left for the import to elect. */
function stampGatheringMode(payload, system, migrationVersion) {
  const slice = payload.gatheringConfig.system;
  const resolution = resolveGatheringResolution({ slice, system, migrationVersion });
  if (resolution.source !== 'system') return;
  payload.gatheringConfig.system = withGatheringSystemMode(slice, resolution.mode);
}

/** The bundle's slice stamped with whether Progressive rolls events, true or false, under the
 * import upcast's own condition, so a bundle recording no release still imports as it was. */
function stampProgressiveEvents(payload) {
  const slice = payload.gatheringConfig.system;
  if (!holdsProgressive(slice)) return;
  const rules = slice.rules && typeof slice.rules === 'object' ? slice.rules : {};
  const progressiveEvents = rules.progressiveEvents !== false;
  payload.gatheringConfig.system = { ...slice, rules: { ...rules, progressiveEvents } };
}
