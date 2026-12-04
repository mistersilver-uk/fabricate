/** The iterative id rule and the record primitives the iterative normalizers share. */
import {
  arrayOrEmpty,
  cloneJson,
  isPlainObject,
  numberOrNull,
  trimString,
} from '../../utils/scalars.js';

export const ITERATIVE_ID_PATTERN = /^[a-z][A-Za-z0-9]*$/u;

export function isIterativeId(value) {
  return typeof value === 'string' && ITERATIVE_ID_PATTERN.test(value);
}

/** A finite number from a number or a numeric string, else `null`; a blank string is `null`. */
export function iterativeNumber(value) {
  if (typeof value === 'number') return numberOrNull(value);
  return typeof value === 'string' ? numberOrNull(trimString(value)) : null;
}

/** `raw`'s present `keys`, cloned as authored: the shape of an entry that does not parse. */
export function keepKnownKeys(raw, keys) {
  if (!isPlainObject(raw)) return {};
  const present = keys.filter((key) => raw[key] !== undefined);
  return Object.fromEntries(present.map((key) => [key, cloneJson(raw[key])]));
}

/** An absent enum value takes `fallback`; a present one is kept as authored, in the enum or not. */
export function enumOrDefault(raw, fallback) {
  return raw == null ? fallback : cloneJson(raw);
}

export function optionalText(key, value) {
  const trimmed = trimString(value);
  return trimmed ? { [key]: trimmed } : {};
}

/** An authored optional number, `null` when it is not finite; an absent one stays absent. */
export function optionalNumber(key, value) {
  return value === undefined ? {} : { [key]: iterativeNumber(value) };
}

/** A trimmed expression (a finite number becomes its string), `''` when absent, else `null`. */
export function normalizeAmount(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : null;
}

/** The entries whose `idKey` is a valid id not seen earlier in the list; the first one wins. */
export function uniqueIdentified(raw, idKey = 'id') {
  const seen = new Set();
  return arrayOrEmpty(raw).filter((entry) => {
    const id = entry?.[idKey];
    if (!isIterativeId(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * Each entry with its fault: `'id'` for a missing, malformed or repeated id, else `fault(entry)`,
 * which is `null` for an entry that parses. No entry is dropped.
 */
export function entryFaults(raw, fault) {
  const seen = new Set();
  return arrayOrEmpty(raw).map((entry) => {
    const id = entry?.id;
    const fresh = isIterativeId(id) && !seen.has(id);
    if (isIterativeId(id)) seen.add(id);
    return { entry, fault: fresh ? fault(entry) : 'id' };
  });
}
