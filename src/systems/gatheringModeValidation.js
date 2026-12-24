/**
 * System validation's Gathering Resolution Mode findings, for a system whose gathering slice
 * stores its mode: each task a mode conversion switched off, no enabled task at all, a gathering
 * check that is off while the mode needs it, and a Simple check switched on with no formula, which
 * rolls nothing. A system with no stored mode raises none.
 */
import { resolveGatheringResolution } from './gatheringResolutionMode.js';
import { switchOffMarkerOf } from './gatheringSwitchOffMarker.js';
import { resolvesWithoutRoll } from './gatheringTaskModes.js';

/** `gathering` is `{ slice, tasks, world }`: the system's raw slice, its tasks and the world. */
export function collectGatheringModeIssues(system, gathering) {
  if (system?.features?.gathering !== true || !gathering) return [];
  const { slice, world } = gathering;
  const resolution = resolveGatheringResolution({ slice, system, world });
  if (resolution.source !== 'system') return [];
  const tasks = Array.isArray(gathering.tasks) ? gathering.tasks : [];
  const issues = tasks
    .filter((task) => switchOffMarkerOf(task))
    .map((task) => ({
      kind: 'task',
      entityKind: 'gatheringTask',
      entityId: String(task.id ?? ''),
      entityName: String(task.name ?? ''),
      severity: 'warning',
      code: 'taskSwitchedOff',
      message: 'The task was switched off when the system moved to one gathering mode.',
    }));
  if (tasks.every((task) => task?.enabled === false)) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringLibrary',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'warning',
      code: 'noEnabledGatheringTask',
      message: 'No gathering task is enabled, so players have nothing to attempt.',
    });
  }
  if (!resolution.checkEnabled && !resolvesWithoutRoll(resolution.mode)) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringCheck',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'critical',
      code: 'gatheringCheckOff',
      message: 'The gathering check is off, but the gathering mode needs it.',
    });
  }
  if (simpleCheckUnusable(resolution, system)) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringCheck',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'warning',
      code: 'simpleCheckNoFormula',
      message:
        'The Simple check is on but has no formula, so attempts still award the Success set with no roll. Add a formula in Checks › Gathering, or turn the check off.',
    });
  }
  return issues;
}

/** Simple with its switch on but no active check: it behaves as off. */
function simpleCheckUnusable(resolution, system) {
  return (
    resolution.mode === 'simple' &&
    !resolution.checkEnabled &&
    system?.gatheringCraftingCheck?.enabled !== false
  );
}
