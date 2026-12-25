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

const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

/**
 * `effective` is what the engine waits (null for an immediate task) and `label` its compact
 * reading. `ignored` lists positive fields outside the five units, `fractional` the units holding
 * a non-whole count and `unusable` the fields validation refuses; `exact` is true when all are empty.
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
  return {
    effective,
    label: effective
      ? formatTimeRequirementCompact(effective, translate)
      : translate(IMMEDIATE_KEY, 'Immediate'),
    exact: ignored.length === 0 && fractional.length === 0 && unusable.length === 0,
    ignored,
    fractional,
    unusable,
  };
}
