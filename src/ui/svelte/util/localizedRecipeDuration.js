// The `recipeDuration.js` formatters bound to the shared `localizeOr`, for the callers that are not
// published and so may read the host; a published tree formats through its own `APP_LOCALIZER`.
import { localizeOr } from './localizeOr.js';
import * as duration from './recipeDuration.js';

export { TIME_UNITS, DURATION_UNITS } from './recipeDuration.js';

export const durationUnitLabelSingular = (unit) =>
  duration.durationUnitLabelSingular(unit, localizeOr);
export const durationUnitLabel = (unit, value) =>
  duration.durationUnitLabel(unit, value, localizeOr);
export const durationUnitAbbrev = (unit) => duration.durationUnitAbbrev(unit, localizeOr);
export const formatTimeRequirement = (time) => duration.formatTimeRequirement(time, localizeOr);
export const formatTimeRequirementCompact = (time) =>
  duration.formatTimeRequirementCompact(time, localizeOr);
