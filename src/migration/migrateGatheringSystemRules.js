/**
 * From `1.41.0` a crafting system's gathering rules are the only rules its places and tasks
 * resolve under. A system whose slice stores no rules, or only the Progressive events switch, is
 * settled: its event selection and event outcome are the values most of its places resolved
 * under, its d100 reward selection the value most of its d100 tasks did, a tie taking the default.
 * Rules the defaults already give are not written, as the slice reads the same without them.
 * Every place loses its own event fields and every task its own reward selection. The report names
 * each place and task whose behaviour changes; in a system that stored rules none does, and only
 * an ignored own value that was not the default is named, for the console. Pure and
 * non-mutating; the world pass and the import upcast share `settleSystemRules`.
 */
import { GATHERING_SYSTEM_RULES_VERSION } from '../systems/gatheringResolutionMode.js';
import { normalizeGatheringRules } from '../systems/gatheringRules.js';
import { authoredTaskMode } from '../systems/gatheringTaskModes.js';
import { isPlainObject, stringOrNull } from '../utils/scalars.js';

import { FatalMigrationError } from './migrationErrors.js';

/** The release from which places and tasks keep no rules of their own. */
export { GATHERING_SYSTEM_RULES_VERSION } from '../systems/gatheringResolutionMode.js';

/** The transient report key the runner captures and the import reads. */
export const GATHERING_SYSTEM_RULES_REPORT_KEY = '_gatheringSystemRulesReport';

/** A place's own event fields, the legacy `hazard*` spellings included. */
const PLACE_RULE_KEYS = Object.freeze([
  'eventSelectionMode',
  'eventLimit',
  'eventPolicy',
  'hazardSelectionMode',
  'hazardLimit',
  'hazardPolicy',
]);
const TASK_RULE_KEY = 'itemSelectionMode';

// Frozen from `1.40.0`: a place's own values as its environment store read them, and a task's
// own reward selection as its task normalizer read it. Nothing later may change these.
const PLACE_SELECTION_MODES = new Set(['highestRankedDrop', 'allDrops']);
const PLACE_POLICIES = new Set(['successWithEvent', 'failureWithEvent']);
const LEGACY_POLICY_NAMES = Object.freeze({
  successWithHazard: 'successWithEvent',
  failureWithHazard: 'failureWithEvent',
});
const DEFAULTS = Object.freeze({
  eventSelectionMode: 'allDrops',
  eventPolicy: 'successWithEvent',
  rewardSelectionMode: 'highestRankedDrop',
});
/** The rules each place's own values are compared with, in report order. */
const PLACE_RULES = Object.freeze(['eventSelectionMode', 'eventPolicy']);

/** The event selection and event outcome a place resolved under in `1.40.0` when its system
 * stored no rules: its own values as its store read them, an unknown one read as the default. */
export function placeEventRules(environment) {
  const mode = environment?.eventSelectionMode ?? environment?.hazardSelectionMode;
  const stored = environment?.eventPolicy ?? environment?.hazardPolicy;
  const policy = LEGACY_POLICY_NAMES[stored] ?? stored;
  return {
    eventSelectionMode: PLACE_SELECTION_MODES.has(mode) ? mode : DEFAULTS.eventSelectionMode,
    eventPolicy: PLACE_POLICIES.has(policy) ? policy : DEFAULTS.eventPolicy,
  };
}

/** The reward selection a d100 task resolved under in `1.40.0` when its system stored no rules. */
function taskRewardRule(task) {
  return task?.[TASK_RULE_KEY] === 'allDrops' ? 'allDrops' : DEFAULTS.rewardSelectionMode;
}

/** Whether stored rules are the GM's own: any rules object but the `1.40.0` stub, which holds the
 * Progressive events switch alone. */
function authorsRules(rules) {
  if (!isPlainObject(rules)) return false;
  const keys = Object.keys(rules);
  return !(keys.length === 1 && keys[0] === 'progressiveEvents');
}

/** Whether a task's reward selection counts: its system resolves d100, or stores no mode and the
 * task is d100, or the task was switched off from d100 and comes back with it. */
function countsReward(slice, task) {
  const mode = stringOrNull(slice?.resolutionMode);
  if (mode === 'd100' || task?.modeSwitchOff?.mode === 'd100') return true;
  return !mode && authoredTaskMode(task) === 'd100';
}

/** The value most of `votes` hold; a tie, or no vote, takes `fallback`. */
function majority(votes, fallback) {
  const counts = new Map();
  for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, count]) => count === top);
  return top > 0 && leaders.length === 1 ? leaders[0][0] : fallback;
}

const hasAny = (record, keys) =>
  isPlainObject(record) && keys.some((key) => Object.hasOwn(record, key));

/** `record` without `keys`, or `record` itself when it holds none. */
function without(record, keys) {
  if (!hasAny(record, keys)) return record;
  const kept = { ...record };
  for (const key of keys) delete kept[key];
  return kept;
}

/** The rules a settled slice stores: the chosen values over the defaults, with its Progressive
 * events switch kept exactly as stored. */
function settledRules(stub, chosen) {
  const keeps = isPlainObject(stub) && Object.hasOwn(stub, 'progressiveEvents');
  return {
    ...normalizeGatheringRules(chosen),
    ...(keeps && { progressiveEvents: stub.progressiveEvents }),
  };
}

const placeOwner = (owner, place) => {
  const environmentId = String(place.id ?? '');
  return { ...owner, environmentId, environmentName: stringOrNull(place.name) ?? environmentId };
};
const taskOwner = (owner, task) => {
  const taskId = String(task.id ?? '');
  return { ...owner, taskId, taskName: stringOrNull(task.name) ?? taskId };
};

/** Each place of a system that stored no rules whose behaviour changes: the rules it resolved under
 * differ from those it now follows. */
function changedPlaces(owner, places, rules) {
  return places.flatMap((place) => {
    const own = placeEventRules(place);
    const changes = PLACE_RULES.filter((rule) => own[rule] !== rules[rule]).map((rule) => ({
      rule,
      from: own[rule],
      to: rules[rule],
    }));
    return changes.length === 0 ? [] : [{ ...placeOwner(owner, place), changes }];
  });
}

/** Each counted task of a system that stored no rules whose reward selection changes. */
function changedTasks(owner, tasks, rules) {
  const to = rules.rewardSelectionMode;
  return tasks.flatMap((task) => {
    const from = taskRewardRule(task);
    return from === to
      ? []
      : [{ ...taskOwner(owner, task), rule: 'rewardSelectionMode', from, to }];
  });
}

/** In a system that stored rules nothing changes: its rules already overrode each place's and
 * task's own. The 1.40.0 stores wrote the defaults on every save, so only an own value that is not
 * the default and differs from the system's rule is named, for the console alone. */
function ignoredPlaces(owner, places, rules) {
  return places.flatMap((place) => {
    const own = placeEventRules(place);
    const values = PLACE_RULES.filter(
      (rule) => own[rule] !== DEFAULTS[rule] && own[rule] !== rules[rule]
    ).map((rule) => ({ rule, value: own[rule] }));
    return values.length === 0 ? [] : [{ ...placeOwner(owner, place), values }];
  });
}

/** Each counted task of a system that stored rules whose ignored own value is named, as for places. */
function ignoredTasks(owner, tasks, rules) {
  return tasks.flatMap((task) => {
    const value = taskRewardRule(task);
    const named = value !== DEFAULTS.rewardSelectionMode && value !== rules.rewardSelectionMode;
    return named ? [{ ...taskOwner(owner, task), rule: 'rewardSelectionMode', value }] : [];
  });
}

/** The rules a system that stored none takes: the value most of its places and counted tasks
 * resolved under for each rule, a tie taking the default. */
function chooseRules(places, tasks) {
  const vote = (rule) =>
    majority(
      places.map((place) => placeEventRules(place)[rule]),
      DEFAULTS[rule]
    );
  return {
    eventSelectionMode: vote('eventSelectionMode'),
    eventPolicy: vote('eventPolicy'),
    rewardSelectionMode: majority(tasks.map(taskRewardRule), DEFAULTS.rewardSelectionMode),
  };
}

/** `slice`'s tasks without their own reward selection, or null when none held one. */
function strippedTasks(slice) {
  const tasks = isPlainObject(slice) && Array.isArray(slice.tasks) ? slice.tasks : [];
  const stripped = tasks.map((task) => without(task, [TASK_RULE_KEY]));
  return stripped.some((task, index) => task !== tasks[index]) ? stripped : null;
}

/**
 * One system settled: `slice` (null for none) with its rules settled and its tasks stripped,
 * `places`, its environments, stripped, and what the GM is told. A system that stores rules keeps
 * them unchanged; one with no slice gets none and reads the defaults.
 */
export function settleSystemRules({ systemId, systemName, slice, places }) {
  const owner = { systemId, systemName };
  const hasSlice = isPlainObject(slice);
  const sliceRules = hasSlice ? slice.rules : undefined;
  const authored = authorsRules(sliceRules);
  const tasks = (hasSlice && Array.isArray(slice.tasks) ? slice.tasks : []).filter(
    (task) => isPlainObject(task) && countsReward(slice, task)
  );
  // A system with no slice has no rules to store, and reads the defaults.
  const chosen = authored ? sliceRules : hasSlice ? chooseRules(places, tasks) : {};
  const rules = normalizeGatheringRules(chosen);
  // Rules the defaults already give are not written: the slice reads the same without them.
  const settles = !authored && hasSlice && !isDefault(rules);
  const tasksStripped = strippedTasks(slice);
  const nextSlice =
    settles || tasksStripped
      ? {
          ...slice,
          ...(settles && { rules: settledRules(sliceRules, chosen) }),
          ...(tasksStripped && { tasks: tasksStripped }),
        }
      : slice;
  return {
    slice: nextSlice,
    places: places.map((place) => without(place, PLACE_RULE_KEYS)),
    report: {
      systems: settles ? [{ ...owner, rules: pickReported(rules) }] : [],
      places: authored ? [] : changedPlaces(owner, places, rules),
      tasks: authored ? [] : changedTasks(owner, tasks, rules),
      ignoredPlaces: authored ? ignoredPlaces(owner, places, rules) : [],
      ignoredTasks: authored ? ignoredTasks(owner, tasks, rules) : [],
    },
  };
}

const REPORTED_RULES = Object.freeze(['eventSelectionMode', 'eventPolicy', 'rewardSelectionMode']);
const isDefault = (rules) => REPORTED_RULES.every((rule) => rules[rule] === DEFAULTS[rule]);

/** The rules the GM is told a settled system now stores. */
function pickReported(rules) {
  return Object.fromEntries(REPORTED_RULES.map((rule) => [rule, rules[rule]]));
}

const REPORT_LISTS = Object.freeze(['systems', 'places', 'tasks', 'ignoredPlaces', 'ignoredTasks']);
const emptyReport = () => Object.fromEntries(REPORT_LISTS.map((key) => [key, []]));

/** `report` with `next`'s entries appended. */
function mergeReport(report, next) {
  for (const key of REPORT_LISTS) report[key].push(...next[key]);
  return report;
}

/** The whole-world settling, as the runner's pass returns it. */
function settleWorld(data) {
  const config = isPlainObject(data?.gatheringConfig) ? data.gatheringConfig : {};
  const slices = isPlainObject(config.systems) ? config.systems : {};
  const environments = Array.isArray(data?.environments) ? data.environments : [];
  const systems = Array.isArray(data?.systems) ? data.systems : [];
  const names = new Map(systems.map((system) => [String(system?.id ?? ''), system?.name]));
  const ids = [...new Set([...Object.keys(slices), ...names.keys()])].filter(Boolean);
  const report = emptyReport();
  const nextSlices = { ...slices };
  let slicesChanged = false;
  for (const systemId of ids) {
    const slice = Object.hasOwn(slices, systemId) ? slices[systemId] : null;
    const places = environments.filter(
      (place) => isPlainObject(place) && String(place.craftingSystemId ?? '') === systemId
    );
    if (!slice && places.length === 0) continue;
    const systemName = stringOrNull(names.get(systemId)) ?? systemId;
    const settled = settleSystemRules({ systemId, systemName, slice, places });
    mergeReport(report, settled.report);
    if (settled.slice === slice) continue;
    slicesChanged = true;
    Object.defineProperty(nextSlices, systemId, {
      value: settled.slice,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  // Every place is stripped, one whose system no longer exists too: nothing reads the fields.
  const strippedPlaces = environments.map((place) => without(place, PLACE_RULE_KEYS));
  const placesChanged = strippedPlaces.some((place, index) => place !== environments[index]);
  return {
    ...(slicesChanged && { gatheringConfig: { ...config, systems: nextSlices } }),
    ...(placesChanged && { environments: strippedPlaces }),
    [GATHERING_SYSTEM_RULES_REPORT_KEY]: report,
  };
}

/**
 * The whole-world pass. The rules are written in the gathering config leg, which the runner
 * writes before the environments leg. When a later write fails, the runner hands this pass's
 * report to the GM at once, as places already follow the stored rules; the next pass finds them
 * stored, keeps them, strips what is left, and cannot name those places again. A failure is fatal:
 * the version must not pass `1.41.0` with places that lost rules their system never took.
 */
export function migrateGatheringSystemRules(data) {
  try {
    return settleWorld(data);
  } catch (error) {
    throw new FatalMigrationError(`Gathering rules could not be settled: ${error.message}`, {
      downgradeTo: '1.40.0',
    });
  }
}

/** Whether a bundle's recorded `fabricateVersion` predates `1.41.0`: an older release, or no
 * version a release writes, which is read as an older one. */
export function predatesSystemRules(fabricateVersion) {
  const parts = /^(\d+)\.(\d+)\.(\d+)/u.exec(String(fabricateVersion ?? ''));
  if (!parts) return true;
  const floor = GATHERING_SYSTEM_RULES_VERSION.split('.').map(Number);
  for (const [index, part] of parts.slice(1).map(Number).entries()) {
    if (part !== floor[index]) return part < floor[index];
  }
  return false;
}
