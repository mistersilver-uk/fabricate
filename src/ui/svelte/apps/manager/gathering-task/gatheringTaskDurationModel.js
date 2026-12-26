/**
 * A gathering task's duration as players meet it: the engine's own reading of the stored
 * `timeRequirement`, its compact label, and what in the stored value that reading leaves out.
 */
import {
  normalizeTimeRequirement,
  unusableTimeRequirementFields,
} from '../../../../../utils/timeRequirement.js';
import { localizeOr } from '../../../util/localizeOr.js';
import { TIME_UNITS, formatTimeRequirementCompact } from '../../../util/recipeDuration.js';

export const IMMEDIATE_KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate';
export const INVALID_KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationInvalid';

const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

/**
 * `effective` is what the engine waits (null for an immediate task) and `label` its compact
 * reading, or "Invalid duration" while `invalid`: a field validation refuses, so no player can
 * start the task. `ignored` lists positive fields outside the five units, `fractional` the units
 * holding a non-whole count and `unusable` the refused fields; `exact` is true when all are empty.
 */
export function readTaskDuration(stored, translate = localizeOr) {
  const effective = normalizeTimeRequirement(stored);
  const fields = stored && typeof stored === 'object' ? Object.entries(stored) : [];
  const ignored = fields
    .filter(([field, value]) => !TIME_UNITS.includes(field) && positive(value))
    .map(([field]) => field);
  const fractional = fields
    .filter(([field, value]) => TIME_UNITS.includes(field) && positive(value))
    .filter(([, value]) => !Number.isInteger(Number(value)))
    .map(([field]) => field);
  const unusable = unusableTimeRequirementFields(stored);
  const invalid = unusable.length > 0;
  let label = translate(IMMEDIATE_KEY, 'Immediate');
  if (invalid) label = translate(INVALID_KEY, 'Invalid duration');
  else if (effective) label = formatTimeRequirementCompact(effective, translate);
  return {
    effective,
    label,
    invalid,
    exact: ignored.length === 0 && fractional.length === 0 && unusable.length === 0,
    ignored,
    fractional,
    unusable,
  };
}

/** The positive whole counts of the five units in `value`, or null when none counts. */
function wholeUnits(value) {
  if (!value || typeof value !== 'object') return null;
  const counts = {};
  for (const unit of TIME_UNITS) {
    const count = Math.floor(Number(value[unit]));
    if (Number.isFinite(count) && count > 0) counts[unit] = count;
  }
  return Object.keys(counts).length > 0 ? counts : null;
}

const sameCounts = (left, right) =>
  TIME_UNITS.every((unit) => (left?.[unit] ?? 0) === (right?.[unit] ?? 0));

/**
 * The `timeRequirement` an edit writes: positive whole counts of the five units, or null. A result
 * that means what `initial`, the value at mount, already said exactly returns `initial` itself, so
 * stepping a unit up and back leaves the draft equal to its baseline.
 */
export function durationPatch(next, initial) {
  const written = wholeUnits(next);
  if (readTaskDuration(initial).exact && sameCounts(written, normalizeTimeRequirement(initial))) {
    return initial ?? null;
  }
  return written;
}

/** The stored fields the engine reads differently from how they are stored, as `field: value`. */
export function oddDurationDetails(stored, reading = readTaskDuration(stored)) {
  const odd = [...reading.ignored, ...reading.fractional, ...reading.unusable];
  return odd.map((field) => `${field}: ${String(stored[field])}`).join(', ');
}
