// DurationField's value rules, apart from the component so a node suite can drive the recipe save
// path with exactly what the field emits. A value is a calendar-unit breakdown that is never
// converted between units: what a count of one unit means is the caller's.
import { DURATION_UNITS, TIME_UNITS } from '../util/recipeDuration.js';

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** The units drawn, in descending order: the known ones `units` names, else core's five. */
export function durationUnits(units) {
  const named = Array.isArray(units) ? DURATION_UNITS.filter((unit) => units.includes(unit)) : [];
  return named.length > 0 ? named : [...TIME_UNITS];
}

/** One unit's count: a whole number of zero or more, `0` for anything else. */
export function unitCount(value, unit) {
  const count = Number(isRecord(value) ? value[unit] || 0 : 0);
  return Number.isFinite(count) ? Math.max(0, count) : 0;
}

/** Whether every unit a duration may carry counts zero, drawn or not. */
export function isEmptyDuration(value) {
  return DURATION_UNITS.every((unit) => unitCount(value, unit) === 0);
}

/**
 * The value after one drawn unit is set to `count`, or `null` when every unit then counts zero.
 * Keys outside `units` pass through unchanged, and an existing key keeps its place, so the units a
 * value lacks are appended in ascending order, as `Recipe`'s normalizer writes them.
 */
export function withUnit(value, units, unit, count) {
  const next = isRecord(value) ? { ...value } : {};
  for (const drawn of durationUnits(units).toReversed()) next[drawn] = unitCount(value, drawn);
  next[unit] = Math.max(0, Number(count) || 0);
  return isEmptyDuration(next) ? null : next;
}
