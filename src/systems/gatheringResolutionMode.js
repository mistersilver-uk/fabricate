/**
 * The one resolver of a crafting system's Gathering Resolution Mode. A slice that stores a valid
 * `resolutionMode` is the `system` source. A slice with none is d100 in an upgraded world and has
 * no mode (`none` source) in a world below the system-mode migration, so nothing can be gathered.
 */
import { stripRetiredModifierPlaceholder } from '../utils/craftingCheckExpression.js';
import { compareExportVersions, isExportVersion } from '../utils/exportVersion.js';
import { stringOrNull } from '../utils/scalars.js';

import { isGatheringSystemMode, resolvesWithoutRoll } from './gatheringTaskModes.js';
import { hasActiveCheck } from './salvageCheckUsability.js';

/** The `migrationVersion` from which a slice with no stored mode reads as `d100`: the migration
 * that stores every system's mode. Below it a mode-less slice has no mode. */
export const GATHERING_SYSTEM_MODE_VERSION = '1.38.0';

/** The world setting holding the migration version; `SETTING_KEYS.MIGRATION_VERSION`, mirrored so
 * the resolver stays out of the settings module's import graph. */
export const MIGRATION_VERSION_SETTING = 'migrationVersion';

/** Whether a world at `migrationVersion` still awaits the migration that stores every mode. */
export function awaitsGatheringModeUpgrade(migrationVersion) {
  const version = isExportVersion(migrationVersion) ? migrationVersion : '0.0.0';
  return compareExportVersions(version, GATHERING_SYSTEM_MODE_VERSION) < 0;
}

/** The `migrationVersion` from which places and tasks keep no gathering rules of their own: the
 * migration that settles each system's rules from theirs. */
export const GATHERING_SYSTEM_RULES_VERSION = '1.41.0';

/**
 * Whether a world at `migrationVersion` still awaits the migration that settles every system's
 * gathering rules, so a write keeps what that migration reads. A value that is no version,
 * which only a missing setting reads, counts as upgraded; a fresh world reads `0.0.0`, and waits
 * only until its first load has run every pass.
 */
export function awaitsGatheringRulesUpgrade(migrationVersion) {
  if (!isExportVersion(migrationVersion)) return false;
  return compareExportVersions(migrationVersion, GATHERING_SYSTEM_RULES_VERSION) < 0;
}

/**
 * `{ mode, checkEnabled, source }` for a system's gathering `slice` and crafting `system`. `world`
 * is a seam bag whose `getSetting(key)` reads the world's migration version, unless
 * `migrationVersion` is given. The `none` result has a null mode and the check off. Simple's check
 * is on only while its switch is on and it has an active check. The mode never depends on
 * `system`: only the check flag reads it.
 */
export function resolveGatheringResolution({
  slice = null,
  system = null,
  world = null,
  migrationVersion = null,
} = {}) {
  const stored = slice?.resolutionMode;
  const awaiting =
    !isGatheringSystemMode(stored) &&
    awaitsGatheringModeUpgrade(
      migrationVersion ?? world?.getSetting?.(MIGRATION_VERSION_SETTING) ?? null
    );
  if (awaiting) return { mode: null, checkEnabled: false, source: 'none' };
  const mode = isGatheringSystemMode(stored) ? stored : 'd100';
  const check = system?.gatheringCraftingCheck;
  const switchedOn = check?.enabled !== false;
  const checkEnabled = mode === 'simple' ? switchedOn && simpleCheckActive(check) : switchedOn;
  return { mode, checkEnabled, source: 'system' };
}

/** Whether a gathering check's Simple slot holds an active check: a count, or a formula that is
 * not blank once the retired placeholder is stripped. */
export function simpleCheckActive(check) {
  const simple = check?.simple;
  const authored = typeof simple?.rollFormula === 'string' ? simple.rollFormula : '';
  return hasActiveCheck(simple, stripRetiredModifierPlaceholder(authored.trim()).trim());
}

/** The stamp composition writes onto every runtime task: its system's mode, null for none, and
 * its check switch. */
export function runtimeResolutionStamp(context) {
  const { mode, checkEnabled } = resolveGatheringResolution(context);
  return { resolutionMode: mode, checkEnabled };
}

/** `tasks` as their system resolves them: each carries the system's mode, or null for none. */
export function withResolvedTaskModes(tasks, context) {
  const list = Array.isArray(tasks) ? tasks : [];
  const { resolutionMode } = runtimeResolutionStamp(context);
  return list.map((task) => ({ ...task, resolutionMode }));
}

/** A runtime task's mode, the stamp composition wrote, as the engine and presenters read it;
 * null for a task whose system has no mode yet. */
export function runtimeTaskMode(task) {
  return stringOrNull(task?.resolutionMode);
}

/** Whether a runtime task resolves as d100, the mode the d100 prompt and history evidence read. */
export function isD100Task(task) {
  return runtimeTaskMode(task) === 'd100';
}

/** A runtime task's stamped check switch; an absent stamp, as a hand-built task has, reads as on. */
export function runtimeTaskCheckEnabled(task) {
  return task?.checkEnabled !== false;
}

/** The branch `mode` resolves and validates through: Simple with its check stamped on is
 * `simple`, and the no-roll modes share `straight`. */
export function resolutionBranch(mode, checkEnabled = false) {
  if (mode === 'simple' && checkEnabled === true) return 'simple';
  return resolvesWithoutRoll(mode) ? 'straight' : mode;
}

/** A runtime task's branch; Simple rolls only for an explicit `checkEnabled: true` stamp. */
export function runtimeResolutionBranch(task) {
  return resolutionBranch(runtimeTaskMode(task), task?.checkEnabled);
}

/** The branch every stored task of a system's `slice` validates under, in `world`, with the
 * crafting `system` whose check decides whether Simple rolls. */
export function systemTaskBranch(slice, world, system = null) {
  const { mode, checkEnabled } = resolveGatheringResolution({ slice, world, system });
  return resolutionBranch(mode, checkEnabled);
}

/** The refusal the start gate and the listing both read for a runtime task's mode: no mode until
 * the world is upgraded, else a mode that needs the gathering check while its stamp is off. */
export function modeRefusal(task) {
  const mode = runtimeTaskMode(task);
  if (!mode) return 'GATHERING_NOT_UPGRADED';
  return runtimeTaskCheckEnabled(task) || resolvesWithoutRoll(mode) ? null : 'GATHERING_CHECK_OFF';
}

/** The start gate's task refusal code: a disabled task, then the mode refusal. */
export function startTaskRefusal(task) {
  return task?.enabled === false ? 'TASK_DISABLED' : modeRefusal(task);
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
