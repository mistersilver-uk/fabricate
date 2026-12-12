// Seconds to a human duration, for player-facing gathering and Journal UI. The day and week
// thresholds are NOT the Earth table: they come from the active world calendar through
// `secondsPerUnitFromCalendar`, mirroring the node respawn interval math, which is calendar-aware
// too. Minutes and hours are universal. Pure — the calendar is passed in.

import { secondsPerUnitFromCalendar } from '../../../systems/foundryCalendar.js';

const MINUTE = 60;
const HOUR = 3600;

// The largest whole unit that fits. `''` for non-finite or non-positive input, so a caller can hide
// the line entirely rather than render a zero. `localize` is `(key, data?) => string`; without it
// the English unit words are used.
export function formatRespawnDuration(seconds, calendar = null, localize = null) {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return '';

  const perDay = positiveOr(secondsPerUnitFromCalendar('days', calendar), 86400);
  const perWeek = positiveOr(secondsPerUnitFromCalendar('weeks', calendar), perDay * 7);

  if (total >= perWeek) return authoredUnit(Math.round(total / perWeek), WEEK_UNIT, localize);
  if (total >= perDay) return authoredUnit(Math.round(total / perDay), DAY_UNIT, localize);
  if (total >= HOUR) return authoredUnit(Math.round(total / HOUR), HOUR_UNIT, localize);
  if (total >= MINUTE) return authoredUnit(Math.round(total / MINUTE), MINUTE_UNIT, localize);
  return authoredUnit(Math.max(1, Math.round(total)), SECOND_UNIT, localize);
}

function positiveOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function plural(count, unit) {
  const n = Math.max(1, Number(count) || 1);
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

// A compact `1h 27m 42s` countdown for the Journal's world-time gates, dropping leading zero units.
// A non-positive input renders `0s`, so a MATURED gate reads as elapsed rather than blank. Each
// compact unit is its own keyed `{count}h`-style format; English letters when `localize` is absent.
export function formatDurationHMS(seconds, localize = null) {
  const total = Math.trunc(Number(seconds));
  if (!Number.isFinite(total) || total <= 0) return compactUnit(0, 's', localize);

  const hours = Math.floor(total / HOUR);
  const minutes = Math.floor((total % HOUR) / MINUTE);
  const secs = total % MINUTE;

  const parts = [];
  if (hours > 0) parts.push(compactUnit(hours, 'h', localize));
  if (minutes > 0 || hours > 0) parts.push(compactUnit(minutes, 'm', localize));
  parts.push(compactUnit(secs, 's', localize));
  return parts.join(' ');
}

const COMPACT_UNIT_KEYS = {
  h: 'FABRICATE.App.Journal.Duration.CompactHour',
  m: 'FABRICATE.App.Journal.Duration.CompactMinute',
  s: 'FABRICATE.App.Journal.Duration.CompactSecond',
};

function compactUnit(count, letter, localize) {
  if (typeof localize !== 'function') return `${count}${letter}`;
  return localize(COMPACT_UNIT_KEYS[letter], { count });
}

// "Today" / "Yesterday" / "N days ago" for a terminal run. `secondsPerDay` is a DURATION, which is
// the correct basis for an elapsed-days difference, and the wording is injected so this stays pure.
export function formatRelativeWorldTime(finishedAt, now, { secondsPerDay = 86400, labels = {} } = {}) {
  const finished = Number(finishedAt);
  const current = Number(now);
  if (!Number.isFinite(finished) || !Number.isFinite(current)) return '';

  const perDay = positiveOr(secondsPerDay, 86400);
  const elapsedDays = Math.max(0, Math.floor((current - finished) / perDay));

  const today = labels.today ?? 'Today';
  const yesterday = labels.yesterday ?? 'Yesterday';
  const daysAgo = typeof labels.daysAgo === 'function' ? labels.daysAgo : (n) => `${n} days ago`;

  if (elapsedDays <= 0) return today;
  if (elapsedDays === 1) return yesterday;
  return daysAgo(elapsedDays);
}

// Unit ladder for an AUTHORED duration, largest first. Hours/minutes/seconds only:
// the prototype's own duration helper (`dur(h)`) has no day unit, and these three
// are calendar-independent, so no calendar has to be threaded in. Plurals are TWO
// whole literal keys chosen by a ternary — a concatenated suffix credits only the
// prefix under the lang-key orphan guard and strands the leaf.
const WEEK_UNIT = {
  word: 'week',
  one: 'FABRICATE.App.Journal.Duration.WeekOne',
  many: 'FABRICATE.App.Journal.Duration.WeekMany',
};
const DAY_UNIT = {
  word: 'day',
  one: 'FABRICATE.App.Journal.Duration.DayOne',
  many: 'FABRICATE.App.Journal.Duration.DayMany',
};
const HOUR_UNIT = {
  word: 'hour',
  one: 'FABRICATE.App.Journal.Duration.HourOne',
  many: 'FABRICATE.App.Journal.Duration.HourMany',
};
const MINUTE_UNIT = {
  word: 'minute',
  one: 'FABRICATE.App.Journal.Duration.MinuteOne',
  many: 'FABRICATE.App.Journal.Duration.MinuteMany',
};
const SECOND_UNIT = {
  word: 'second',
  one: 'FABRICATE.App.Journal.Duration.SecondOne',
  many: 'FABRICATE.App.Journal.Duration.SecondMany',
};

const AUTHORED_DURATION_UNITS = [
  { seconds: HOUR, ...HOUR_UNIT },
  { seconds: MINUTE, ...MINUTE_UNIT },
  { seconds: 1, ...SECOND_UNIT },
];

/**
 * Format an AUTHORED duration requirement (what a stage NEEDS) in words rather
 * than as a countdown: `2 hours`, `1 hour 27 minutes 42 seconds`. Every non-zero
 * unit is rendered so a requirement is never rounded away. Returns `''` for
 * zero/negative/non-finite input so callers can render their own "no wait" copy.
 * A positive sub-second requirement floors UP to `1 second`: truncating it to zero
 * answered `''`, which reads as "no wait at all" for a stage that does have one.
 * Pure: the localized unit words arrive through the injected `localize`.
 *
 * @param {number} seconds Authored requirement in world-time seconds.
 * @param {object} [options]
 * @param {Function} [options.localize] `(key, data?) => string`; English fallback when absent.
 * @returns {string} e.g. "2 hours", or '' when not renderable.
 */
export function formatAuthoredDuration(seconds, { localize = null } = {}) {
  const raw = Number(seconds);
  if (!Number.isFinite(raw) || raw <= 0) return '';
  const total = Math.max(1, Math.trunc(raw));

  let rest = total;
  const parts = [];
  for (const unit of AUTHORED_DURATION_UNITS) {
    const count = Math.floor(rest / unit.seconds);
    rest -= count * unit.seconds;
    if (count > 0) parts.push(authoredUnit(count, unit, localize));
  }
  return parts.join(' ');
}

function authoredUnit(count, unit, localize) {
  if (typeof localize !== 'function') return plural(count, unit.word);
  return localize(count === 1 ? unit.one : unit.many, { count });
}
