/**
 * Composes as the released build did before each system stored one gathering mode, for worlds that
 * still await the upgrade: every composed task in its own authored mode, with no check stamp. Once
 * the world is upgraded the stamp stands. A Routed set routes by name, as it did, so the build
 * lists on it the tiers named after it, which the record of that build leaves out. A system that
 * stored no rules resolved under its place's own event values, as `placeEventRules` reads them. A
 * run started this way matures under this build once the returned function restores it, upgraded
 * or not.
 */
import { placeEventRules } from '../../src/migration/migrateGatheringSystemRules.js';
import { normalizeGatheringRules } from '../../src/systems/gatheringRules.js';
import { authoredTaskMode } from '../../src/systems/gatheringTaskModes.js';

import { withRoutedTierIds } from './gathering.js';

/** Whether a slice's rules are its GM's own: any object but the Progressive events switch alone. */
function storesRules(rules) {
  if (!rules || typeof rules !== 'object' || Array.isArray(rules)) return false;
  const keys = Object.keys(rules);
  return !(keys.length === 1 && keys[0] === 'progressiveEvents');
}

/** Wrap `holder.composeEnvironment` in place, returning its restore; `readConfig()` returns the
 * raw gathering config. */
export function composeAsReleasedBuild(holder, readConfig) {
  const own = Object.hasOwn(holder, 'composeEnvironment');
  const original = holder.composeEnvironment;
  const compose = original.bind(holder);
  holder.composeEnvironment = (environment, system) => {
    const composed = compose(environment, system);
    const systemId = String(system?.id ?? environment?.craftingSystemId);
    const slice = readConfig()?.systems?.[systemId];
    const library = slice?.tasks ?? [];
    if (composed && !storesRules(slice?.rules)) {
      const { progressiveEvents } = slice?.rules ?? {};
      composed.rules = normalizeGatheringRules({
        ...placeEventRules(environment),
        progressiveEvents,
      });
    }
    for (const task of composed?.tasks ?? []) {
      if (task.resolutionMode !== null) continue;
      task.resolutionMode = authoredTaskMode(library.find((entry) => entry?.id === task.id));
      delete task.checkEnabled;
      // It routed a Routed set by name: list on each the tiers named after it.
      if (task.resolutionMode === 'routed') {
        task.resultGroups = withRoutedTierIds(task, system?.gatheringCraftingCheck).resultGroups;
      }
    }
    return composed;
  };
  return () => {
    if (own) holder.composeEnvironment = original;
    else delete holder.composeEnvironment;
  };
}

/** Store `actor`'s start snapshots as the released build did, which routed by name and rolled no
 * Progressive events: no routing marker, no tier ids on a set and no events stamp. Such a run
 * still routes by name, and rolls no Progressive event, once this build matures it. */
export async function storeSnapshotsAsReleasedBuild({ actor, runManager }) {
  const container = structuredClone(actor.getFlag('fabricate', 'gatheringRuns'));
  // A flag write merges, as Foundry's does, so the marker is cleared rather than deleted.
  for (const run of Object.values(container?.active ?? {})) {
    const snapshot = run.economyEvidence?.runtimeSnapshot;
    if (!snapshot) continue;
    snapshot.routing = null;
    if (snapshot.rules) snapshot.rules.progressiveEvents = null;
    for (const group of snapshot.task?.resultGroups ?? []) group.checkOutcomeIds = [];
  }
  await actor.setFlag('fabricate', 'gatheringRuns', container);
  runManager.invalidateCache?.(actor);
}
