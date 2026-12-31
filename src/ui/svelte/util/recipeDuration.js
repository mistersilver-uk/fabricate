// A duration's calendar-unit breakdown (`timeRequirement`). The formatters and the unit ordering
// live together so the step accordion and DurationField cannot render a duration differently.
// Every formatter takes `translate(key, fallback)` and reads no host, so a published DurationField
// can format; `localizedRecipeDuration.js` binds them to Foundry's localization for the rest.

// Core's unit set, descending: the formatter walks them in this order and the editor renders in it.
export const TIME_UNITS = ['years', 'months', 'days', 'hours', 'minutes'];

// Every unit a duration may carry, descending. `weeks` is opt-in: no core caller offers it.
export const DURATION_UNITS = ['years', 'months', 'weeks', 'days', 'hours', 'minutes'];

// English fallbacks for no i18n. Singular reuses `Economy.Unit.*`; plural has its own keys.
const SINGULAR_FALLBACK = {
  years: 'year',
  months: 'month',
  weeks: 'week',
  days: 'day',
  hours: 'hour',
  minutes: 'minute',
};
const PLURAL_FALLBACK = {
  years: 'years',
  months: 'months',
  weeks: 'weeks',
  days: 'days',
  hours: 'hours',
  minutes: 'minutes',
};

// Deliberately terse and count-agnostic (no plural) so the Overview tab's stepper pill stays narrow.
const ABBREV_FALLBACK = {
  years: 'yr',
  months: 'mo',
  weeks: 'wk',
  days: 'day',
  hours: 'hr',
  minutes: 'min',
};

/** The translator a caller with no localizer gets: the English fallback. */
const english = (_key, fallback) => fallback;

// Shared with the editor's per-input suffix, so the popover and the formatted string are one source.
export function durationUnitLabelSingular(unit, translate = english) {
  return translate(`FABRICATE.Admin.Manager.Economy.Unit.${unit}`, SINGULAR_FALLBACK[unit] || unit);
}

// Exactly 1 takes the singular key; every other count takes the plural one.
export function durationUnitLabel(unit, value, translate = english) {
  if (Number(value) === 1) return durationUnitLabelSingular(unit, translate);
  return translate(
    `FABRICATE.Admin.Manager.Recipe.DurationUnitPlural.${unit}`,
    PLURAL_FALLBACK[unit] || unit
  );
}

// "2 Hours, 30 Minutes" over the non-zero fields; `''` when there is no duration.
export function formatTimeRequirement(time, translate = english) {
  if (!time || typeof time !== 'object') return '';
  const parts = [];
  for (const unit of DURATION_UNITS) {
    const value = Number(time[unit] || 0);
    if (value > 0) {
      parts.push(`${value} ${durationUnitLabel(unit, value, translate)}`);
    }
  }
  return parts.join(', ');
}

export function durationUnitAbbrev(unit, translate = english) {
  return translate(
    `FABRICATE.Admin.Manager.Recipe.DurationUnitAbbrev.${unit}`,
    ABBREV_FALLBACK[unit] || unit
  );
}

// "3 days 2 hr 30 min" for the inline steppers; the localized "Instant" label when there is no duration.
export function formatTimeRequirementCompact(time, translate = english) {
  const instant = () => translate('FABRICATE.Admin.Manager.Recipe.DurationInstant', 'Instant');
  if (!time || typeof time !== 'object') return instant();
  const parts = [];
  for (const unit of DURATION_UNITS) {
    const value = Number(time[unit] || 0);
    if (value <= 0) continue;
    // A day has no short form, so it is the one unit here with a plural.
    const label =
      unit === 'days' && value !== 1
        ? translate('FABRICATE.Admin.Manager.Recipe.DurationDaysCompact', 'days')
        : durationUnitAbbrev(unit, translate);
    parts.push(`${value} ${label}`);
  }
  return parts.length > 0 ? parts.join(' ') : instant();
}
