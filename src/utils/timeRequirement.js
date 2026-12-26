/**
 * How the gathering engine reads a task's stored `timeRequirement`, shared by the engine, its
 * validation and the manager, so a duration the manager shows is the one players wait.
 */

const TIME_FIELDS = Object.freeze(['minutes', 'hours', 'days', 'months', 'years']);

/** The positive finite counts of the five units, or null for no duration. */
export function normalizeTimeRequirement(timeRequirement = null) {
  if (!timeRequirement || typeof timeRequirement !== 'object') return null;

  const normalized = {};
  for (const field of TIME_FIELDS) {
    const value = Number(timeRequirement[field]);
    if (Number.isFinite(value) && value > 0) normalized[field] = value;
  }

  return Object.keys(normalized).length > 0 ? normalized : null;
}

/**
 * Duration fields present and non-blank yet not a finite non-negative number; an absent or zero
 * field just means "no duration".
 *
 * @returns {string[]} Offending field names.
 */
export function unusableTimeRequirementFields(timeRequirement) {
  if (!timeRequirement || typeof timeRequirement !== 'object') return [];
  return TIME_FIELDS.filter((field) => {
    const raw = timeRequirement[field];
    if ([undefined, null, ''].includes(raw)) return false;
    const value = Number(raw);
    return !Number.isFinite(value) || value < 0;
  });
}

/** The one validation message for a duration with unusable fields, else none. */
export function timeRequirementErrors(timeRequirement) {
  const unusable = unusableTimeRequirementFields(timeRequirement);
  return unusable.length > 0
    ? [`Gathering time requirement fields must be non-negative numbers: ${unusable.join(', ')}`]
    : [];
}
