/**
 * A gathering run's start snapshot: what a stored run resolves against for its whole life, so no
 * edit after start changes a run in progress. A targeted run keeps it on
 * `economyEvidence.runtimeSnapshot`, an opaque-blind run only in its GM-only secret. A snapshot
 * taken before `mode` and `check` existed reads them live, and a run with none resolves live.
 */

import {
  cloneJson,
  iterableToArray,
  plainObjectOrNull,
  stringOrNull,
} from './gatheringEngineInternals.js';

/** The snapshot a run takes at start. `check` holds the system's whole gathering check: its
 * formula and DC, the mode rules (`routed`, `progressive`), the failure-result policy and the
 * modifier selection. */
export function takeRunSnapshot({ system, environment, task }) {
  return {
    task: cloneJson(task),
    mode: stringOrNull(task?.resolutionMode),
    check: plainObjectOrNull(cloneJson(system?.gatheringCraftingCheck)) ?? {},
    events: iterableToArray(environment?.events).map((event) => cloneJson(event)),
    rules: plainObjectOrNull(environment?.rules) || {},
    useLegacyTaskItemSelectionMode: environment?.useLegacyTaskItemSelectionMode === true,
    eventSelectionMode: stringOrNull(environment?.eventSelectionMode),
    eventLimit: environment?.eventLimit,
    eventPolicy: stringOrNull(environment?.eventPolicy),
    conditions: plainObjectOrNull(environment?.conditions) || {},
  };
}

/** A stored snapshot in the current shape, or null for none; a field an older snapshot lacks
 * reads as null, which its reader takes as "use the live value". */
export function normalizeRunSnapshot(raw) {
  const snapshot = plainObjectOrNull(raw);
  if (!snapshot) return null;
  return {
    ...snapshot,
    task: plainObjectOrNull(snapshot.task),
    mode: runResolutionMode(snapshot),
    check: plainObjectOrNull(snapshot.check),
  };
}

/** The mode a run resolves in: the one it started in, else the live task's. The only reader that
 * may honour a per-task mode. */
export function runResolutionMode(snapshot, liveTask = null) {
  return (
    stringOrNull(snapshot?.mode) ||
    stringOrNull(snapshot?.task?.resolutionMode) ||
    stringOrNull(liveTask?.resolutionMode)
  );
}

/**
 * The system, environment and task a stored run resolves against. The snapshot replaces the task,
 * the environment's rules and events, and the system's gathering check; the actor, the system's
 * components and modifier catalogue, items and node pools stay live.
 */
export function resolveRunSnapshotContext({ run, system, environment, liveTask = null }) {
  const snapshot = normalizeRunSnapshot(run?.economyEvidence?.runtimeSnapshot);
  const mode = runResolutionMode(snapshot, liveTask);
  const startTask = snapshot?.task ?? liveTask;
  return {
    system: runStartSystem(system, snapshot),
    environment: snapshot?.task ? snapshotEnvironment({ snapshot, run, environment }) : environment,
    task:
      startTask && mode && mode !== startTask.resolutionMode
        ? { ...startTask, resolutionMode: mode }
        : startTask,
  };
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
    rules: plainObjectOrNull(snapshot.rules) || plainObjectOrNull(environment?.rules) || {},
    useLegacyTaskItemSelectionMode: snapshot.useLegacyTaskItemSelectionMode === true,
    eventSelectionMode:
      stringOrNull(snapshot.eventSelectionMode) || stringOrNull(environment?.eventSelectionMode),
    eventLimit: snapshot.eventLimit,
    eventPolicy: stringOrNull(snapshot.eventPolicy) || stringOrNull(environment?.eventPolicy),
  });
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
