// The `recipeDuration.js` formatters bound to Foundry's localization, for the callers that are not
// published and so may read the host; a published tree formats through its own `APP_LOCALIZER`.
import { localize } from './foundryBridge.js';
import * as duration from './recipeDuration.js';

export { TIME_UNITS, DURATION_UNITS } from './recipeDuration.js';

function translate(key, fallback) {
  const translated = localize(key);
  return translated && translated !== key ? translated : fallback;
}

export const durationUnitLabelSingular = (unit) =>
  duration.durationUnitLabelSingular(unit, translate);
export const durationUnitLabel = (unit, value) =>
  duration.durationUnitLabel(unit, value, translate);
export const durationUnitAbbrev = (unit) => duration.durationUnitAbbrev(unit, translate);
export const formatTimeRequirement = (time) => duration.formatTimeRequirement(time, translate);
export const formatTimeRequirementCompact = (time) =>
  duration.formatTimeRequirementCompact(time, translate);
