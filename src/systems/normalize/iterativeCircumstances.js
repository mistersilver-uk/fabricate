/**
 * The system's Circumstances, `CraftingSystem.iterative.circumstances` (`data-models` CraftingSystem
 * 37): emitted only when authored. A non-object block, a non-boolean `enabled` or a non-array `list`
 * keeps the block whole as authored, and an entry whose `range`, `next` or `checkBonus` does not
 * parse keeps its known keys, because coercing either could hand a session a bonus nobody authored;
 * both raise `iterativeCircumstancesInvalid`. An entry with a missing or repeated id is dropped.
 */
import { cloneJson, isPlainObject, trimString } from '../../utils/scalars.js';
import {
  isIterativeId,
  keepKnownKeys,
  normalizeAmount,
  optionalText,
  uniqueIdentified,
} from '../iterative/counterRule.js';

export const CIRCUMSTANCE_ROLL_DEFAULT = '1d100';
export const FOLLOW_RANGE_DEFAULT = Object.freeze({ min: 1, max: 100 });

const ENTRY_KEYS = Object.freeze([
  'id',
  'label',
  'description',
  'tint',
  'range',
  'next',
  'checkBonus',
]);

const isRangeEnd = (value) =>
  value == null || (typeof value === 'number' && Number.isFinite(value));
const rangeHolds = (raw) =>
  raw == null || (isPlainObject(raw) && isRangeEnd(raw.min) && isRangeEnd(raw.max));
const optionalBoolean = (value) => value == null || typeof value === 'boolean';

/** `null` for an absent or readable block, else the first unreadable part of it. */
export function circumstancesFault(raw) {
  if (raw == null) return null;
  if (!isPlainObject(raw)) return 'circumstances';
  if (!optionalBoolean(raw.enabled)) return 'enabled';
  return raw.list == null || Array.isArray(raw.list) ? null : 'list';
}

function nextFault(next) {
  if (next == null) return null;
  if (!isPlainObject(next) || !isIterativeId(next.circumstanceId)) return 'next';
  return optionalBoolean(next.always) && rangeHolds(next.range) ? null : 'next';
}

/** `null` for an entry that parses, else `'range'`, `'next'` or `'checkBonus'`. */
export function circumstanceEntryFault(entry) {
  if (!rangeHolds(entry?.range)) return 'range';
  if (nextFault(entry?.next)) return 'next';
  return entry?.checkBonus == null || Number.isSafeInteger(entry.checkBonus) ? null : 'checkBonus';
}

/** `{ min, max }` with an absent end `null`, which is open. */
const rangeEnds = (raw) => ({ min: raw?.min ?? null, max: raw?.max ?? null });

/** An entry's range; both ends `null` is no range, so the circumstance is only ever followed. */
function normalizeRange(raw) {
  const range = rangeEnds(raw);
  return range.min === null && range.max === null ? null : range;
}

/**
 * A trimmed expression, absent or `''` read as the default; a present one that is not an
 * expression, a persisted `null` included, is `null`, so it blocks.
 */
function rollOf(raw) {
  if (raw === null) return null;
  const roll = normalizeAmount(raw);
  return roll === '' ? CIRCUMSTANCE_ROLL_DEFAULT : roll;
}

/** The bare palette key, any `--fab-tag-` prefix stripped, else `null`. */
const tintOf = (raw) => (typeof raw === 'string' && raw.trim().replace(/^--fab-tag-/u, '')) || null;

/** Every key is written, so turning Always back off restores the authored roll and range. */
function normalizeNext(next) {
  if (next == null) return null;
  return {
    circumstanceId: next.circumstanceId,
    always: next.always !== false,
    roll: rollOf(next.roll),
    range: next.range == null ? { ...FOLLOW_RANGE_DEFAULT } : rangeEnds(next.range),
  };
}

function normalizeEntry(raw) {
  if (circumstanceEntryFault(raw)) return keepKnownKeys(raw, ENTRY_KEYS);
  return {
    id: raw.id,
    label: trimString(raw.label),
    ...optionalText('description', raw.description),
    tint: tintOf(raw.tint),
    range: normalizeRange(raw.range),
    next: normalizeNext(raw.next),
    checkBonus: raw.checkBonus ?? 0,
  };
}

/** The block with every key, `null` when none is authored, or an unreadable one kept as authored. */
export function normalizeCircumstances(raw) {
  if (raw == null) return null;
  if (circumstancesFault(raw)) return cloneJson(raw);
  return {
    enabled: raw.enabled === true,
    startId: isIterativeId(raw.startId) ? raw.startId : null,
    roll: rollOf(raw.roll),
    list: uniqueIdentified(raw.list).map(normalizeEntry),
  };
}

/** `{ circumstances }` for the library spread, or `{}`, so an unauthored block persists no key. */
export function circumstancesEntry(raw) {
  const circumstances = normalizeCircumstances(raw);
  return circumstances === null ? {} : { circumstances };
}
