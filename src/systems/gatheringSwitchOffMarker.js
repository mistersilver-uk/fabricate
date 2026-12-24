/**
 * The one reading of a task's switch-off marker, which a mode conversion stores on a task it could
 * not carry over: normalization, validation, the store's switch-on and the screens all ask here,
 * so a malformed marker is ignored by every one of them alike. Kept free of the engine, for the UI.
 */
import { arrayOrEmpty, isPlainObject, stringOrNull } from '../utils/scalars.js';

import { authoredTaskMode } from './gatheringTaskModes.js';

/** A stored marker as `{ mode, reason }`, or null unless both are nonempty strings. */
export function modeSwitchOffOf(raw) {
  const nonEmpty = (value) => (typeof value === 'string' ? stringOrNull(value) : null);
  const marker = isPlainObject(raw)
    ? { mode: nonEmpty(raw.mode), reason: nonEmpty(raw.reason) }
    : null;
  return marker?.mode && marker.reason ? marker : null;
}

/** `task`'s marker, or null when it carries none that reads. */
export const switchOffMarkerOf = (task) => modeSwitchOffOf(task?.modeSwitchOff);

/** `slice`'s task `taskId` with the stamp a run that has no start snapshot resolves it under, with
 * the check on, as the world it started in: a switched-off task in its marker's mode and, while
 * the world `awaitsUpgrade`, any task in its authored mode; else null. */
export function snapshotlessRunTask(slice, taskId, awaitsUpgrade = false) {
  const task = arrayOrEmpty(slice?.tasks).find((entry) => entry?.id === taskId) ?? null;
  const mode = switchOffMarkerOf(task)?.mode ?? (task && awaitsUpgrade && authoredTaskMode(task));
  return mode ? { task, stamp: { resolutionMode: mode, checkEnabled: true } } : null;
}
