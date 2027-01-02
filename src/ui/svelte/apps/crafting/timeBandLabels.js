// The words for Time to make: one band, or a run of neighbouring bands read as one span, such as
// "1 h or less" for Instantaneous through 30 min to 1 h.
import { TIME_BANDS, timeBandRuns } from '../../../model/craftingLibraryFilters.js';
import { formatTimeRequirementCompact } from '../../util/localizedRecipeDuration.js';

const LIMIT_KEYS = Object.freeze({
  30: 'FABRICATE.App.Crafting.Filters.Time.Limit.ThirtyMinutes',
  60: 'FABRICATE.App.Crafting.Filters.Time.Limit.OneHour',
  120: 'FABRICATE.App.Crafting.Filters.Time.Limit.TwoHours',
  240: 'FABRICATE.App.Crafting.Filters.Time.Limit.FourHours',
  480: 'FABRICATE.App.Crafting.Filters.Time.Limit.EightHours',
  1440: 'FABRICATE.App.Crafting.Filters.Time.Limit.OneDay',
  4320: 'FABRICATE.App.Crafting.Filters.Time.Limit.ThreeDays',
  10_080: 'FABRICATE.App.Crafting.Filters.Time.Limit.OneWeek',
});

/** The span from band `from` to band `to`, both indexes into `TIME_BANDS`. */
export function timeSpanLabel(from, to, localize) {
  const last = TIME_BANDS.length - 1;
  const limit = (index) => localize(LIMIT_KEYS[TIME_BANDS[index].max]);
  if (from === 0 && to === 0) return localize('FABRICATE.App.Crafting.Filters.Time.Instant');
  if (from === 0 && to === last) return localize('FABRICATE.App.Crafting.Filters.Time.Any');
  if (from === 0) return localize('FABRICATE.App.Crafting.Filters.Time.OrLess', { to: limit(to) });
  if (to === last && from === 1) {
    return localize('FABRICATE.App.Crafting.Filters.Time.OneMinuteOrMore');
  }
  if (to === last) {
    return localize('FABRICATE.App.Crafting.Filters.Time.MoreThan', { from: limit(from - 1) });
  }
  if (from === 1 && to === 1) return localize('FABRICATE.App.Crafting.Filters.Time.UpToThirty');
  if (from === 1) {
    return localize('FABRICATE.App.Crafting.Filters.Time.OneMinuteTo', { to: limit(to) });
  }
  return localize('FABRICATE.App.Crafting.Filters.Time.Range', {
    from: limit(from - 1),
    to: limit(to),
  });
}

/** One label per run of neighbouring ticked bands, in band order. */
export function timeRunLabels(ids, localize) {
  return timeBandRuns(ids).map((run) => timeSpanLabel(run.from, run.to, localize));
}

/**
 * A recipe's time to make as a row states it, such as "1 day 2 h"; a zero is "Instantaneous" and a
 * withheld or unknown time is an empty string.
 */
export function minutesLabel(minutes, localize) {
  if (typeof minutes !== 'number' || !(minutes >= 0)) return '';
  if (minutes === 0) return localize('FABRICATE.App.Crafting.Filters.Time.Instant');
  const whole = Math.round(minutes);
  return formatTimeRequirementCompact({
    days: Math.floor(whole / 1440),
    hours: Math.floor((whole % 1440) / 60),
    minutes: whole % 60,
  });
}
