// DurationField's value rules, apart from the component so a node suite can drive the recipe save
// path with exactly what the field emits. A value is a calendar-unit breakdown that is never
// converted between units: what a count of one unit means is the caller's.
import { DURATION_UNITS, TIME_UNITS } from '../util/recipeDuration.js';

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** A count as the field holds it: a whole, finite number of zero or more, else `0`. */
export function wholeCount(count) {
  const number = Number(count);
  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
}

/** The units drawn, in descending order: the known ones `units` names, else core's five. */
export function durationUnits(units) {
  const named = Array.isArray(units) ? DURATION_UNITS.filter((unit) => units.includes(unit)) : [];
  return named.length > 0 ? named : [...TIME_UNITS];
}

/** One unit's count in `value`, as `wholeCount` reads it. */
export function unitCount(value, unit) {
  return isRecord(value) ? wholeCount(value[unit]) : 0;
}

/** Whether every unit a duration may carry counts zero, drawn or not. */
export function isEmptyDuration(value) {
  return DURATION_UNITS.every((unit) => unitCount(value, unit) === 0);
}

/** `next`, or `null` once every unit counts zero and no key outside the duration units remains. */
function settled(next) {
  const foreign = Object.keys(next).some((key) => !DURATION_UNITS.includes(key));
  return isEmptyDuration(next) && !foreign ? null : next;
}

/**
 * The value after one drawn unit is set to `count`. Every other key passes through unchanged and
 * keeps its place, and a drawn unit the value lacks is added in ascending order.
 */
export function withUnit(value, units, unit, count) {
  const next = isRecord(value) ? { ...value } : {};
  for (const drawn of durationUnits(units).toReversed()) next[drawn] = unitCount(value, drawn);
  next[unit] = wholeCount(count);
  return settled(next);
}

/** Whether any drawn unit counts, so a right-click on the trigger has something to clear. */
export function countsDrawn(value, units) {
  return durationUnits(units).some((unit) => unitCount(value, unit) > 0);
}

/**
 * The value with every drawn unit at zero, as a right-click on the trigger clears it; a unit not
 * drawn and a key outside the duration units are kept.
 */
export function withoutUnits(value, units) {
  const next = isRecord(value) ? { ...value } : {};
  for (const unit of durationUnits(units)) next[unit] = 0;
  return settled(next);
}
