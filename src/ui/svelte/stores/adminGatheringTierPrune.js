/**
 * When a system's Routed gathering check is saved, each tier id no longer in either of its tier
 * lists is removed from every set of the system's gathering tasks, as crafting removes a deleted
 * tier from its recipes. The set itself stays, listed on whatever outcomes remain. Both lists
 * count, so switching the check between fixed and relative tiers removes nothing.
 */
import { NO_CHANGE, updateGatheringConfig } from '../../../systems/gatheringConfigWriteQueue.js';
import { isPlainObject } from '../../../utils/scalars.js';

const SETTING = 'gatheringConfig';

/** Every tier id `routed` keeps, or null when it holds no tier list to read. */
function keptTierIds(routed) {
  const lists = [routed?.fixedOutcomes, routed?.relativeOutcomes].filter(Array.isArray);
  if (lists.length === 0) return null;
  return new Set(
    lists
      .flat()
      .map((tier) => tier?.id)
      .filter(Boolean)
  );
}

/** One set without the ids `kept` lacks, or the set itself when it lists none. */
function prunedSet(group, kept) {
  const ids = Array.isArray(group?.checkOutcomeIds) ? group.checkOutcomeIds : [];
  const next = ids.filter((id) => kept.has(id));
  return next.length === ids.length ? group : { ...group, checkOutcomeIds: next };
}

/** `tasks` with every deleted tier id removed, or null when none lists one. */
export function pruneDeletedTierIds(tasks, routed) {
  const kept = keptTierIds(routed);
  if (!kept || !Array.isArray(tasks)) return null;
  let changed = false;
  const next = tasks.map((task) => {
    if (!isPlainObject(task) || !Array.isArray(task.resultGroups)) return task;
    const resultGroups = task.resultGroups.map((group) => prunedSet(group, kept));
    if (resultGroups.every((group, index) => group === task.resultGroups[index])) return task;
    changed = true;
    return { ...task, resultGroups };
  });
  return changed ? next : null;
}

/** Remove `routed`'s deleted tier ids from `systemId`'s tasks, in one gathering config turn. */
export function pruneGatheringTierIds({ services, systemId, routed }) {
  return updateGatheringConfig(
    {
      read: () => services.getSetting?.(SETTING) || {},
      write: (next) => services.setSetting(SETTING, next),
    },
    (config) => {
      const slice = config.systems?.[systemId];
      const tasks = pruneDeletedTierIds(slice?.tasks, routed);
      if (!tasks) return NO_CHANGE;
      return { ...config, systems: { ...config.systems, [systemId]: { ...slice, tasks } } };
    }
  );
}

/** `task` as Save stores it: its sets list no tier id `routed`'s lists lack. */
export function prunedTaskTierIds(task, routed) {
  const kept = keptTierIds(routed);
  if (!kept || !Array.isArray(task?.resultGroups)) return task;
  return { ...task, resultGroups: task.resultGroups.map((group) => prunedSet(group, kept)) };
}
