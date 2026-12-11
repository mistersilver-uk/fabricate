import { isPlainObject } from './scalars.js';

/** Code-point order of two strings, locale-independent. */
export function compareCodePoints(left, right) {
  return left < right ? -1 : Number(left > right);
}

/** A JSON-like serialization with object keys in code-point order, so key order cannot decide equality. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort(compareCodePoints);
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}
