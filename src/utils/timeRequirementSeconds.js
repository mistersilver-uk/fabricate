/**
 * A `timeRequirement` (`{ minutes, hours, days, months, years }`) as a non-negative whole count of
 * seconds, reading a month as 30 days and a year as 365. The gathering run manager arms its time
 * gate with it, and the Journal and the gathering listing state the same wait through it.
 */

const DAY_SECONDS = 24 * 60 * 60;

/** The seconds `timeRequirement` takes; 0 for none, a non-object or a total that is not finite. */
export function durationToSeconds(timeRequirement = null) {
  if (!timeRequirement || typeof timeRequirement !== 'object') return 0;
  const part = (unit) => Number(timeRequirement[unit] || 0);
  const total =
    part('minutes') * 60 +
    part('hours') * 60 * 60 +
    part('days') * DAY_SECONDS +
    part('months') * 30 * DAY_SECONDS +
    part('years') * 365 * DAY_SECONDS;
  return Number.isFinite(total) ? Math.max(0, total) : 0;
}
