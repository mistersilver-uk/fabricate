/**
 * System validation's Gathering Resolution Mode findings, for a system whose gathering slice
 * stores its mode: each task a mode conversion switched off. A system with no stored mode raises
 * none.
 */
import { savableGatheringMode } from './gatheringModeChoice.js';
import { switchOffMarkerOf } from './gatheringSwitchOffMarker.js';

/** `gathering` is `{ slice, tasks, world }`: the system's raw slice, its tasks and the world. */
export function collectGatheringModeIssues(system, gathering) {
  if (system?.features?.gathering !== true || !gathering) return [];
  if (!savableGatheringMode(gathering.slice, gathering.world)) return [];
  const tasks = Array.isArray(gathering.tasks) ? gathering.tasks : [];
  return tasks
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
}
