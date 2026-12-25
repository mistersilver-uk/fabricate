/**
 * A task switched off by a mode conversion: whether it can come back under its system's stored
 * mode, graded by the confirmation's own post-switch grader, and the task switched back on.
 */
import { savableGatheringMode } from '../gatheringModeChoice.js';
import { switchOffMarkerOf } from '../gatheringSwitchOffMarker.js';

import { gatheringTaskValidatesIn } from './gatheringModeChange.js';

/**
 * `{ marker, mode, ready }` for a marked task in a system whose `slice` stores a mode, else null:
 * a system with no stored mode cannot take a task back, so it shows nothing new.
 */
export function switchOffReadiness({ task = null, slice = null, system = null, world = null }) {
  const marker = switchOffMarkerOf(task);
  const mode = marker ? savableGatheringMode(slice, world) : null;
  if (!mode) return null;
  const ready = gatheringTaskValidatesIn({ task, fromMode: mode, toMode: mode, system });
  return { marker, mode, ready };
}

/** `task` with its marker removed and enabled, as a new object. */
export function switchedOn(task) {
  const { modeSwitchOff: _marker, ...rest } = task;
  return { ...rest, enabled: true };
}
