/**
 * The one reading of a task's switch-off marker, which a mode conversion stores on a task it could
 * not carry over: normalization, validation, the store's switch-on and the screens all ask here,
 * so a malformed marker is ignored by every one of them alike. Kept free of the engine, for the UI.
 */
import { isPlainObject, stringOrNull } from '../utils/scalars.js';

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
