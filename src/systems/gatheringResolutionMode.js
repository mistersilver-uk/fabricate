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

/** The world setting holding the migration version; `SETTING_KEYS.MIGRATION_VERSION`, mirrored so
 * the resolver stays out of the settings module's import graph. */
export const MIGRATION_VERSION_SETTING = 'migrationVersion';

/** Whether a world at `migrationVersion` still resolves a mode-less slice the legacy way. */
export function isLegacyGatheringWorld(
  migrationVersion,
  modeVersion = GATHERING_SYSTEM_MODE_VERSION
) {
  if (modeVersion === null) return true;
  const version = isExportVersion(migrationVersion) ? migrationVersion : '0.0.0';
  return compareExportVersions(version, modeVersion) < 0;
}

/**
 * `{ mode, checkEnabled, source }` for a system's gathering `slice` and crafting `system`. `world`
 * is a seam bag: its `getSetting(key)` reads the world's migration version (unless
 * `migrationVersion` is given), and its `gatheringModeVersion`, when set, stands in for the
 * registered migration version. A legacy result carries `legacyMode` and reads the check as on.
 * Simple is check-off only. The mode never depends on `system`: only the check flag reads it.
 */
export function resolveGatheringResolution({
  slice = null,
  system = null,
  world = null,
  migrationVersion = null,
  legacyMode = 'd100',
} = {}) {
  const stored = slice?.resolutionMode;
  const modeVersion = world?.gatheringModeVersion ?? GATHERING_SYSTEM_MODE_VERSION;
  const legacy =
    !isGatheringSystemMode(stored) &&
    (modeVersion === null ||
      isLegacyGatheringWorld(
        migrationVersion ?? world?.getSetting?.(MIGRATION_VERSION_SETTING) ?? null,
        modeVersion
      ));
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

/** A runtime task's mode: the stamp composition wrote for a system-mode system, else the task's
 * own normalized mode, as the engine and presenters read it. */
export function runtimeTaskMode(task) {
  return stringOrNull(task?.resolutionMode);
}

/** Whether a runtime task resolves as d100, the mode the d100 prompt and history evidence read. */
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

/** The branch a stored `task` validates under in its system's `slice`, in `world`. */
export function storedTaskBranch(task, slice, world) {
  return resolutionBranch(resolveTaskResolution({ task, slice, world }).mode);
}

/** `GATHERING_CHECK_OFF` for a runtime task whose mode needs the gathering check while its stamped
 * check is off, else null; the start gate and the listing both read it. */
export function checkOffRefusal(task) {
  if (runtimeTaskCheckEnabled(task) || resolvesWithoutRoll(runtimeTaskMode(task))) return null;
  return 'GATHERING_CHECK_OFF';
}

/** The start gate's task refusal code: a disabled task, then the check-off refusal. */
export function startTaskRefusal(task) {
  return task?.enabled === false ? 'TASK_DISABLED' : checkOffRefusal(task);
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
