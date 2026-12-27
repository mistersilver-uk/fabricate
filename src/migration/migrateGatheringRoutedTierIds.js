/**
 * Routed gathering sets name the check tiers they are produced on by id, in `checkOutcomeIds`,
 * the field crafting routes by. This pass writes those ids from today's name matches, so every
 * tier routes to the sets it routed to by name. Pure and non-mutating; the world migration and
 * the import upcast share `applyGatheringRoutedTierIds`.
 */
import { normalizeRoutedName } from '../utils/routedOutcomeKeywords.js';
import { isPlainObject, stringOrNull } from '../utils/scalars.js';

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

const TIER_LISTS = Object.freeze([
  ['fixedOutcomes', 'fixed'],
  ['relativeOutcomes', 'relative'],
]);

const emptyReport = () => ({ systems: [], unmatchedSets: [], sharedTiers: [] });

const isFailureSet = (group) => group?.role === 'failure';
const storedIds = (group) => (Array.isArray(group?.checkOutcomeIds) ? group.checkOutcomeIds : []);

/** The routed check with every stored tier given an id: a tier without one takes
 * `<list>-tier-<position>`, suffixed until clear of every id in both lists. */
function withStableTierIds(routed) {
  const taken = new Set();
  for (const [key] of TIER_LISTS) {
    for (const tier of Array.isArray(routed[key]) ? routed[key] : []) {
      if (stringOrNull(tier?.id)) taken.add(tier.id);
    }
  }
  let given = 0;
  const next = { ...routed };
  for (const [key, prefix] of TIER_LISTS) {
    if (!Array.isArray(routed[key])) continue;
    next[key] = routed[key].map((tier, index) => {
      if (!isPlainObject(tier) || stringOrNull(tier.id)) return tier;
      let id = `${prefix}-tier-${index + 1}`;
      for (let suffix = 2; taken.has(id); suffix += 1) id = `${prefix}-tier-${index + 1}-${suffix}`;
      taken.add(id);
      given += 1;
      return { ...tier, id };
    });
  }
  return { routed: next, given };
}

/** Every named tier of both lists, as `{ id, name, key }`, `key` the routing name. */
function namedTiers(routed) {
  return TIER_LISTS.flatMap(([key]) => (Array.isArray(routed[key]) ? routed[key] : []))
    .filter((tier) => isPlainObject(tier) && normalizeRoutedName(tier.name))
    .map((tier) => ({
      id: tier.id,
      name: String(tier.name).trim(),
      key: normalizeRoutedName(tier.name),
    }));
}

/** Whether a task's sets already route by id: any set but the Failure set holds one. */
const routesByIds = (groups) =>
  groups.some((group) => !isFailureSet(group) && storedIds(group).length > 0);

/** A task routed in the stored mode: the system's, or the mode its switch-off marker keeps. */
const routesInMode = (task, mode) => (task.modeSwitchOff?.mode ?? mode) === 'routed';

/** One task with each tier's id written onto every set but the Failure set its name matches, or
 * the task itself when it already routes by ids or nothing matches. */
function mapTask(task, tiers, context) {
  const groups = Array.isArray(task.resultGroups) ? task.resultGroups : [];
  if (groups.length === 0 || routesByIds(groups)) return task;
  const matches = groups.map((group) => {
    if (!isPlainObject(group) || isFailureSet(group)) return [];
    const key = normalizeRoutedName(group.name);
    return key ? tiers.filter((tier) => tier.key === key) : [];
  });
  if (routesInMode(task, context.mode)) reportTask(task, groups, matches, context);
  if (matches.every((list) => list.length === 0)) return task;
  const resultGroups = groups.map((group, index) => {
    const ids = matches[index].map((tier) => tier.id);
    return ids.length > 0 ? { ...group, checkOutcomeIds: ids } : group;
  });
  return { ...task, resultGroups };
}

/** Reports a routed task's sets that no tier names, and each tier that names several sets. */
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
 * again: a tier keeps the id it was given, and a task whose sets hold ids is left as it is.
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
  const mapped =
    tiers.length > 0 && tasks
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

/** The whole-world pass: only the keys it changes, plus the transient report. */
export function migrateGatheringRoutedTierIds(data) {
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
