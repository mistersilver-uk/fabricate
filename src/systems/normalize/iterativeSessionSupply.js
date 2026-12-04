/**
 * The system's Session Supply policy, `CraftingSystem.iterative.sessionSupply` (`data-models`
 * CraftingSystem 37): emitted only when authored, each absent field at its default. A policy with
 * a present field outside its range is kept whole as authored, because coercing it would hand out
 * sessions the GM never granted; it raises `iterativeSessionSupplyInvalid`.
 */
import { cloneJson, isPlainObject } from '../../utils/scalars.js';

export const SESSION_SUPPLY_MODES = Object.freeze(['none', 'time', 'gm', 'both']);
/**
 * The modes in which a GM adjustment accrues to a character's Session Supply, so the table's rows
 * are editable.
 */
export const GRANTED_SESSION_MODES = Object.freeze(['gm', 'both']);
/** The modes whose characters gain sessions from game time, so the Game time well is live. */
export const TIMED_SESSION_MODES = Object.freeze(['time', 'both']);
export const SESSION_SUPPLY_UNITS = Object.freeze(['hours', 'days']);
export const SESSION_SUPPLY_DEFAULTS = Object.freeze({
  mode: 'none',
  start: 3,
  every: 8,
  unit: 'hours',
  bankLimited: true,
  bankLimit: 5,
});

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const isPositiveCount = (value) => Number.isSafeInteger(value) && value > 0;

/** Each field's check; a field is judged only when present. */
const FIELD_HOLDS = Object.freeze({
  mode: (value) => SESSION_SUPPLY_MODES.includes(value),
  start: isCount,
  every: isPositiveCount,
  unit: (value) => SESSION_SUPPLY_UNITS.includes(value),
  bankLimited: (value) => typeof value === 'boolean',
  bankLimit: isPositiveCount,
});

/**
 * `null` for an absent or readable policy, `'sessionSupply'` for a present non-object one, else
 * the first present field outside its range.
 */
export function sessionSupplyFault(raw) {
  if (raw == null) return null;
  if (!isPlainObject(raw)) return 'sessionSupply';
  const fields = Object.keys(FIELD_HOLDS);
  return fields.find((key) => raw[key] !== undefined && !FIELD_HOLDS[key](raw[key])) ?? null;
}

/** The policy with every field, `null` when none is authored, or a faulted one kept as authored. */
export function normalizeSessionSupply(raw) {
  if (raw == null) return null;
  if (sessionSupplyFault(raw) !== null) return cloneJson(raw);
  const fields = Object.keys(SESSION_SUPPLY_DEFAULTS);
  return Object.fromEntries(fields.map((key) => [key, raw[key] ?? SESSION_SUPPLY_DEFAULTS[key]]));
}

/** `{ sessionSupply }` for the library spread, or `{}`, so an unauthored policy persists no key. */
export function sessionSupplyEntry(raw) {
  const sessionSupply = normalizeSessionSupply(raw);
  return sessionSupply === null ? {} : { sessionSupply };
}
