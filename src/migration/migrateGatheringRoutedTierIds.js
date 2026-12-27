/**
 * Routed gathering sets name the check tiers they are produced on by id, in `checkOutcomeIds`,
 * the field crafting routes by. This pass writes those ids from today's name matches, so every
 * tier routes to the sets it routed to by name. Pure and non-mutating; the world migration and
 * the import upcast share `applyGatheringRoutedTierIds`.
 */
import { ROUTED_TIER_LISTS, withStableTierIds } from '../systems/normalize/routedTierIds.js';
import { normalizeRoutedName } from '../utils/routedOutcomeKeywords.js';
import { isPlainObject, stringOrNull } from '../utils/scalars.js';

import { FatalMigrationError } from './migrationErrors.js';

/** The release that routes gathering sets by id; a bundle made on it or later is left alone. */
export const GATHERING_ROUTED_TIER_IDS_VERSION = '1.39.0';

/** Whether a bundle's recorded `fabricateVersion` predates routing by id: an older release, or
 * no version a release writes, which is mapped as an older one would be. */
export function predatesRoutedTierIds(fabricateVersion) {
  const parts = /^(\d+)\.(\d+)\.(\d+)/u.exec(String(fabricateVersion ?? ''));
  if (!parts) return true;
  const floor = GATHERING_ROUTED_TIER_IDS_VERSION.split('.').map(Number);
  for (const [index, part] of parts.slice(1).map(Number).entries()) {
    if (part !== floor[index]) return part < floor[index];
  }
  return false;
}

const emptyReport = () => ({ systems: [], unmatchedSets: [], sharedTiers: [] });

const isFailureSet = (group) => group?.role === 'failure';
const storedIds = (group) => (Array.isArray(group?.checkOutcomeIds) ? group.checkOutcomeIds : []);

/** The named tiers of one list, as `{ id, name, key }`, `key` the routing name. */
function namedTiersOf(list) {
  return (Array.isArray(list) ? list : [])
    .filter((tier) => isPlainObject(tier) && normalizeRoutedName(tier.name))
    .map((tier) => ({
      id: tier.id,
      name: String(tier.name).trim(),
      key: normalizeRoutedName(tier.name),
    }));
}

/** `{ active, routing }`: the active list's named tiers, which the report reads, and those of
 * both lists, which are written, an inactive tier only when no active tier holds its id. */
function namedTiers(routed) {
  const activeKey = routed.type === 'fixed' ? 'fixedOutcomes' : 'relativeOutcomes';
  const active = namedTiersOf(routed[activeKey]);
  const activeIds = new Set(
    (Array.isArray(routed[activeKey]) ? routed[activeKey] : []).map((tier) => tier?.id)
  );
  const inactive = ROUTED_TIER_LISTS.filter(([key]) => key !== activeKey)
    .flatMap(([key]) => namedTiersOf(routed[key]))
    .filter((tier) => !activeIds.has(tier.id));
  return { active, routing: [...active, ...inactive] };
}

/** A task routed in the stored mode: the system's, or the mode its switch-off marker keeps. */
const routesInMode = (task, mode) => (task.modeSwitchOff?.mode ?? mode) === 'routed';

/** The tiers of `tiers` each set but the Failure set is named after. */
function matchesOf(groups, tiers) {
  return groups.map((group) => {
    if (!isPlainObject(group) || isFailureSet(group)) return [];
    const key = normalizeRoutedName(group.name);
    return key ? tiers.filter((tier) => tier.key === key) : [];
  });
}

const sameIds = (left, right) =>
  left.length === right.length && left.every((id, index) => id === right[index]);

/** One task with each set but the Failure set listing the ids of the tiers it is named after,
 * or the task itself when every set lists those already. Ids a set held before are replaced:
 * a release before `1.39.0` kept them and routed by name alone. */
function mapTask(task, tiers, context) {
  const groups = Array.isArray(task.resultGroups) ? task.resultGroups : [];
  if (groups.length === 0) return task;
  const matches = matchesOf(groups, tiers.routing);
  if (routesInMode(task, context.mode)) {
    reportTask(task, groups, matchesOf(groups, tiers.active), context);
  }
  let changed = false;
  const resultGroups = groups.map((group, index) => {
    if (!isPlainObject(group) || isFailureSet(group)) return group;
    const ids = matches[index].map((tier) => tier.id);
    if (sameIds(ids, storedIds(group))) return group;
    changed = true;
    return { ...group, checkOutcomeIds: ids };
  });
  return changed ? { ...task, resultGroups } : task;
}

/** Reports a routed task's sets named after no tier, and each tier several sets are named after. */
function reportTask(task, groups, matches, { owner, report }) {
  const taskId = stringOrNull(task.id) ?? '';
  const named = { ...owner, taskId, taskName: stringOrNull(task.name) ?? taskId };
  const owners = new Map();
  for (const [index, group] of groups.entries()) {
    for (const tier of matches[index]) owners.set(tier.id, [...(owners.get(tier.id) ?? []), group]);
    if (!isPlainObject(group) || isFailureSet(group) || matches[index].length > 0) continue;
    report.unmatchedSets.push({
      ...named,
      setId: stringOrNull(group.id) ?? '',
      setName: stringOrNull(group.name) ?? '',
    });
  }
  for (const [tierId, sets] of owners) {
    if (sets.length < 2) continue;
    const tierName = matches.flat().find((tier) => tier.id === tierId)?.name ?? tierId;
    report.sharedTiers.push({
      ...named,
      tierId,
      tierName,
      setNames: sets.map((set) => String(set.name).trim()),
    });
  }
}

/**
 * One system: `{ system, slice, report }`, or null when it stores no routed tiers. Safe to run
 * again: a tier keeps the id it was given, and a set lists the same ids from the same names.
 */
export function applyGatheringRoutedTierIds({ system, slice = null }) {
  const routed = system?.gatheringCraftingCheck?.routed;
  if (!isPlainObject(routed)) return null;
  const stable = withStableTierIds(routed);
  const tiers = namedTiers(stable.routed);
  const systemId = String(system?.id ?? '');
  const owner = { systemId, systemName: stringOrNull(system?.name) ?? systemId };
  const report = emptyReport();
  const context = { owner, report, mode: slice?.resolutionMode };
  const tasks = isPlainObject(slice) && Array.isArray(slice.tasks) ? slice.tasks : null;
  const mapped = tasks
    ? tasks.map((task) => (isPlainObject(task) ? mapTask(task, tiers, context) : task))
    : tasks;
  const tasksChanged = Boolean(mapped) && mapped.some((task, index) => task !== tasks[index]);
  if (stable.given > 0) report.systems.push({ ...owner, tiersGivenIds: stable.given });
  const check = { ...system.gatheringCraftingCheck, routed: stable.routed };
  return {
    system: stable.given > 0 ? { ...system, gatheringCraftingCheck: check } : system,
    slice: tasksChanged ? { ...slice, tasks: mapped } : slice,
    report,
  };
}

/** The whole-world pass: only the keys it changes, plus the transient report. A failure is fatal:
 * the version must not pass `1.39.0` with Routed sets listing nothing. */
export function migrateGatheringRoutedTierIds(data) {
  try {
    return mapWorld(data);
  } catch (error) {
    throw new FatalMigrationError(
      `Routed gathering tier ids could not be written: ${error.message}`,
      {
        downgradeTo: '1.38.0',
      }
    );
  }
}

function mapWorld(data) {
  const report = emptyReport();
  const systems = Array.isArray(data?.systems) ? data.systems : [];
  const config = isPlainObject(data?.gatheringConfig) ? data.gatheringConfig : {};
  const slices = isPlainObject(config.systems) ? config.systems : {};
  const nextSlices = { ...slices };
  let systemsChanged = false;
  let slicesChanged = false;
  const nextSystems = systems.map((system) => {
    const id = isPlainObject(system) && system.id ? String(system.id) : null;
    const slice = id && Object.hasOwn(slices, id) ? slices[id] : null;
    const applied = id ? applyGatheringRoutedTierIds({ system, slice }) : null;
    if (!applied) return system;
    for (const [list, entries] of Object.entries(applied.report)) report[list].push(...entries);
    if (applied.slice !== slice) {
      slicesChanged = true;
      Object.defineProperty(nextSlices, id, {
        value: applied.slice,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    systemsChanged ||= applied.system !== system;
    return applied.system;
  });
  return {
    ...(systemsChanged && { systems: nextSystems }),
    ...(slicesChanged && { gatheringConfig: { ...config, systems: nextSlices } }),
    _gatheringRoutedTierReport: report,
  };
}
