/**
 * The one resolver of a crafting system's Gathering Resolution Mode. A slice that stores a valid
 * `resolutionMode` is the `system` source; otherwise a world below the system-mode migration is
 * the `legacy` source, where each reader keeps its own legacy mode and the check flag is ignored.
 */
import { compareExportVersions, isExportVersion } from '../utils/exportVersion.js';
import { stringOrNull } from '../utils/scalars.js';

import {
  isGatheringSystemMode,
  legacyTaskMode,
  resolvesWithoutRoll,
} from './gatheringTaskModes.js';

/** The `migrationVersion` from which a slice with no stored mode reads as `d100`; null until the
 * migration that stores every system's mode is registered, so every such world is legacy. */
export const GATHERING_SYSTEM_MODE_VERSION = null;

/** Whether a world at `migrationVersion` still resolves a mode-less slice the legacy way. */
export function isLegacyGatheringWorld(
  migrationVersion,
  modeVersion = GATHERING_SYSTEM_MODE_VERSION
) {
  if (modeVersion === null) return true;
  const version = isExportVersion(migrationVersion) ? migrationVersion : '0.0.0';
  return compareExportVersions(version, modeVersion) < 0;
}

/** The world's `migrationVersion` (the `SETTING_KEYS.MIGRATION_VERSION` setting) through a
 * `getSetting(key)` seam, or null without one. */
export function worldMigrationVersion(getSetting) {
  return typeof getSetting === 'function' ? getSetting('migrationVersion') : null;
}

/**
 * `{ mode, checkEnabled, source }` for a system's gathering `slice` and crafting `system`, in a
 * world at `migrationVersion` (else read through `getSetting`). A legacy result carries
 * `legacyMode` and reads the check as on. Simple is check-off only.
 */
export function resolveGatheringResolution({
  slice = null,
  system = null,
  getSetting = null,
  migrationVersion = null,
  legacyMode = 'd100',
  modeVersion = GATHERING_SYSTEM_MODE_VERSION,
} = {}) {
  const stored = slice?.resolutionMode;
  const legacy =
    !isGatheringSystemMode(stored) &&
    (modeVersion === null ||
      isLegacyGatheringWorld(migrationVersion ?? worldMigrationVersion(getSetting), modeVersion));
  if (legacy) return { mode: legacyMode, checkEnabled: true, source: 'legacy' };
  const mode = isGatheringSystemMode(stored) ? stored : 'd100';
  const checkEnabled = mode !== 'simple' && system?.gatheringCraftingCheck?.enabled !== false;
  return { mode, checkEnabled, source: 'system' };
}

/** The mode `task` resolves in under its system: the system's, else the task's own legacy mode. */
export function resolveTaskResolution({ task = null, ...context } = {}) {
  return resolveGatheringResolution({ ...context, legacyMode: legacyTaskMode(task) });
}

/** The stamp composition writes onto a runtime task, or null for a legacy system (no stamp). */
export function runtimeResolutionStamp(context) {
  const resolution = resolveGatheringResolution({ ...context, legacyMode: null });
  return resolution.source === 'system'
    ? { resolutionMode: resolution.mode, checkEnabled: resolution.checkEnabled }
    : null;
}

/** `tasks` as their system resolves them: each carries the system mode, legacy ones their own. */
export function withResolvedTaskModes(tasks, context) {
  const list = Array.isArray(tasks) ? tasks : [];
  const stamp = runtimeResolutionStamp(context);
  return stamp ? list.map((task) => ({ ...task, resolutionMode: stamp.resolutionMode })) : list;
}

/** A runtime task's stamped mode, as the engine and presenters read it. */
export function runtimeTaskMode(task) {
  return stringOrNull(task?.resolutionMode);
}

export function isD100Task(task) {
  return runtimeTaskMode(task) === 'd100';
}

/** A runtime task's stamped check switch; an absent stamp, as every legacy task has, reads as on. */
export function runtimeTaskCheckEnabled(task) {
  return task?.checkEnabled !== false;
}

/** The branch `mode` resolves and validates through: the no-roll modes share `straight`. */
export function resolutionBranch(mode) {
  return resolvesWithoutRoll(mode) ? 'straight' : mode;
}

export function runtimeResolutionBranch(task) {
  return resolutionBranch(runtimeTaskMode(task));
}

/** The branch a stored `task` validates under in its system's `slice`. */
export function storedTaskBranch(task, slice, system) {
  return resolutionBranch(resolveTaskResolution({ task, slice, system }).mode);
}

/** The start gate's task refusal code: a disabled task, then a mode that needs the gathering
 * check while it is switched off; null when the task may start. */
export function startTaskRefusal(task) {
  if (task?.enabled === false) return 'TASK_DISABLED';
  if (runtimeTaskCheckEnabled(task) || resolvesWithoutRoll(runtimeTaskMode(task))) return null;
  return 'GATHERING_CHECK_OFF';
}

/** `slice` with only its `resolutionMode` replaced, so switching A to B to A restores it exactly. */
export function withGatheringSystemMode(slice, mode) {
  if (!isGatheringSystemMode(mode)) throw new TypeError(`Unknown gathering mode: ${mode}`);
  return { ...slice, resolutionMode: mode };
}

/** `slice` carrying the raw slice's mode when it is valid; an invalid or absent one is dropped. */
export function withStoredSliceMode(raw, slice) {
  return isGatheringSystemMode(raw?.resolutionMode)
    ? { ...slice, resolutionMode: raw.resolutionMode }
    : slice;
}
