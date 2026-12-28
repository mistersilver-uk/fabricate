/**
 * A gathering run's start snapshot: what a stored run resolves against for its whole life, so no
 * edit after start changes a run in progress. A targeted run keeps it on
 * `economyEvidence.runtimeSnapshot`, an opaque-blind run only in its GM-only secret. A snapshot
 * taken before `check` existed reads the check live, and a run with none resolves live, a
 * switched-off task from the library in its marker's mode.
 */

import { applyGatheringRoutedTierIds } from '../migration/migrateGatheringRoutedTierIds.js';

import {
  cloneJson,
  iterableToArray,
  plainObjectOrNull,
  stringOrNull,
} from './gatheringEngineInternals.js';
import { keptResultOrder } from './gatheringProgressiveAward.js';
import { runtimeTaskMode } from './gatheringResolutionMode.js';
import { EVENT_POLICIES, normalizeRuleLimit } from './gatheringRules.js';

// The routing a start snapshot records: its Routed sets route by the tier ids they list.
const ROUTES_BY_TIER_IDS = 'tierIds';
// The selection modes a place or task could store of its own before `1.41.0`.
const OWN_SELECTION_MODES = new Set(['highestRankedDrop', 'allDrops']);

/** The snapshot a run takes at start. `check` holds the system's whole gathering check: its
 * formula and DC, the mode rules (`routed`, `progressive`), the failure-result policy and the
 * modifier selection. `rules` stamps `progressiveEvents: true` only for a Progressive run that
 * rolls its ordinary events; any other run records no key, which reads as off. `resultOrder` is
 * the order a start sent, as the GM keeps it for a task that allows one; else there is no key. */
export function takeRunSnapshot({ system, environment, task, resultOrder = null }) {
  const { progressiveEvents, ...rules } = plainObjectOrNull(cloneJson(environment?.rules)) ?? {};
  const eventsOn = runtimeTaskMode(task) === 'progressive' && progressiveEvents !== false;
  return {
    routing: ROUTES_BY_TIER_IDS,
    task: cloneJson(task),
    check: plainObjectOrNull(cloneJson(system?.gatheringCraftingCheck)) ?? {},
    events: iterableToArray(environment?.events).map((event) => cloneJson(event)),
    rules: eventsOn ? { ...rules, progressiveEvents: true } : rules,
    conditions: plainObjectOrNull(cloneJson(environment?.conditions)) || {},
    ...withKey('resultOrder', keptResultOrder(task, resultOrder)),
  };
}

const withKey = (key, value) => (value ? { [key]: value } : {});

/** A stored snapshot in the current shape, or null for none; a field an older snapshot lacks
 * reads as null, which its reader takes as "use the live value". */
export function normalizeRunSnapshot(raw) {
  const snapshot = plainObjectOrNull(raw);
  if (!snapshot) return null;
  return {
    ...snapshot,
    task: plainObjectOrNull(snapshot.task),
    check: plainObjectOrNull(snapshot.check),
  };
}

/** The mode a run resolves in: its snapshot task's, else the live task's. The only reader that
 * may honour a per-task mode. */
export function runResolutionMode(snapshot, liveTask = null) {
  return stringOrNull(snapshot?.task?.resolutionMode) || stringOrNull(liveTask?.resolutionMode);
}

/**
 * The system, environment and task a stored run resolves against. The snapshot replaces the task,
 * the environment's rules and events, and the system's gathering check; the actor, the system's
 * components and modifier catalogue, items and node pools stay live.
 */
export function resolveRunSnapshotContext({ run, system, environment, liveTask = null }) {
  const snapshot = normalizeRunSnapshot(run?.economyEvidence?.runtimeSnapshot);
  const start = runStartTask(snapshot, runStartSystem(system, snapshot));
  return {
    system: start.system,
    environment: snapshot?.task ? snapshotEnvironment({ snapshot, run, environment }) : environment,
    task: start.task ?? withStartCheck(liveTask, snapshot),
  };
}

/** A stored run's snapshot task, null for none, and `system` as it reads it, the snapshot's
 * order kept on the task as the runtime-only `playerResultOrder`, which no write persists. */
export function runStartTask(snapshot, system) {
  const start = startTaskAsStored(snapshot, system);
  const playerResultOrder = keptResultOrder(start.task, snapshot?.resultOrder);
  return playerResultOrder ? { ...start, task: { ...start.task, playerResultOrder } } : start;
}

/**
 * The snapshot task as `runStartTask` reads it, before its order. A Routed task stored
 * before its sets listed tier ids routed by name, so each set lists the start check's tiers named
 * after it, as the `1.39.0` pass lists them, and a run in flight at the upgrade ends as it would
 * have. A check tier with no id is given the one that pass gives it, in `system` too.
 */
function startTaskAsStored(snapshot, system) {
  const task = plainObjectOrNull(snapshot?.task);
  if (
    !task ||
    snapshot.routing === ROUTES_BY_TIER_IDS ||
    runResolutionMode(snapshot) !== 'routed'
  ) {
    return { system, task };
  }
  const unlisted = iterableToArray(task.resultGroups).map((group) =>
    plainObjectOrNull(group) ? { ...group, checkOutcomeIds: [] } : group
  );
  const slice = { resolutionMode: 'routed', tasks: [{ ...task, resultGroups: unlisted }] };
  const listed = applyGatheringRoutedTierIds({ system, slice });
  if (!listed) return { system, task };
  const check = listed.system.gatheringCraftingCheck;
  return {
    system:
      listed.system === system
        ? system
        : withOwnDescriptors(system, { gatheringCraftingCheck: check }),
    task: listed.slice.tasks[0],
  };
}

/** A live Simple task as a stored run reads it: it rolls only when the run's own snapshot task
 * recorded its check on, so a run with no snapshot, or an older one, never rolls. */
export function withStartCheck(liveTask, snapshot) {
  if (runResolutionMode(null, liveTask) !== 'simple') return liveTask;
  const started = normalizeRunSnapshot(snapshot)?.task?.checkEnabled === true;
  return { ...liveTask, checkEnabled: started };
}

/** `system` as a stored run reads it: its gathering check replaced by the start snapshot's,
 * when the snapshot has one. Every presenter and descriptor of a stored run reads it here. */
export function runStartSystem(system, snapshot) {
  const check = normalizeRunSnapshot(snapshot)?.check;
  return check && system ? withOwnDescriptors(system, { gatheringCraftingCheck: check }) : system;
}

function snapshotEnvironment({ snapshot, run, environment }) {
  return withOwnDescriptors(environment, {
    conditions:
      plainObjectOrNull(snapshot.conditions) ||
      plainObjectOrNull(run?.conditionSnapshot) ||
      plainObjectOrNull(environment?.conditions) ||
      {},
    events: iterableToArray(snapshot.events),
    rules: startRules(snapshot, environment),
    useLegacyTaskItemSelectionMode: snapshot.useLegacyTaskItemSelectionMode === true,
    eventSelectionMode:
      stringOrNull(snapshot.eventSelectionMode) || stringOrNull(environment?.eventSelectionMode),
    eventLimit: snapshot.eventLimit,
    eventPolicy: stringOrNull(snapshot.eventPolicy) || stringOrNull(environment?.eventPolicy),
  });
}

/** The rules a stored run resolves against: its snapshot's. Only a stamped `true` rolls
 * Progressive events; a run started before they rolled stamps nothing, so it reads them off and
 * keeps its behaviour. */
function startRules(snapshot, environment) {
  const stored = plainObjectOrNull(snapshot.rules);
  const rules = {
    ...(stored || plainObjectOrNull(environment?.rules)),
    ...(stored === null && ownEventRules(snapshot)),
    ...ownRewardRule(snapshot),
  };
  return rules.progressiveEvents === true ? rules : { ...rules, progressiveEvents: false };
}

/**
 * A run started before `1.41.0` ends under the rules it started with. A snapshot that recorded
 * `rules` holds the event rules it resolved under; an older one recorded only the place's own
 * event fields, read here as `1.40.0` read them.
 */
function ownEventRules(snapshot) {
  const { eventSelectionMode, eventPolicy } = snapshot;
  const eventLimit = normalizeRuleLimit(snapshot.eventLimit, null);
  return {
    ...(OWN_SELECTION_MODES.has(eventSelectionMode) && { eventSelectionMode }),
    ...(eventLimit !== null && { eventLimit }),
    ...(EVENT_POLICIES.has(eventPolicy) && { eventPolicy }),
  };
}

/** The task's own reward selection, where the snapshot recorded that it was used: no `rules`
 * of the snapshot holds it. */
function ownRewardRule(snapshot) {
  const reward = snapshot.task?.itemSelectionMode;
  const used = snapshot.useLegacyTaskItemSelectionMode === true && OWN_SELECTION_MODES.has(reward);
  return used ? { rewardSelectionMode: reward } : {};
}

/** `base` with `overrides` applied. A spread drops non-enumerable members, such as the
 * composition libraries (modifiers, tools) that `composeEnvironment` hides, so they are copied. */
function withOwnDescriptors(base, overrides) {
  const copy = { ...base, ...overrides };
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(base ?? {}))) {
    if (!descriptor.enumerable) Object.defineProperty(copy, key, descriptor);
  }
  return copy;
}
