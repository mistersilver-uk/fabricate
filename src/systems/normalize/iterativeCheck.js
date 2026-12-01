/**
 * The iterative crafting check's switch, `CraftingSystem.iterative.check`, and an Action
 * Difficulty, `{ tierId?, dc?, adjustment?, successes? }`, on an action or a recipe override.
 * A malformed `check` reads "on", which can only make the check roll; a malformed difficulty is
 * kept as authored, because coercing it would move the difficulty silently.
 */
import { cloneJson, isPlainObject, trimString } from '../../utils/scalars.js';
import { keepKnownKeys } from '../iterative/counterRule.js';

import { normalizeNullableAdjustment, normalizeNullableSuccesses } from './checkEvaluation.js';

export const DIFFICULTY_KEYS = Object.freeze(['tierId', 'dc', 'adjustment', 'successes']);

/** `{ enabled, landingOutcomeId }`; `enabled` is off only when it is exactly `false`. */
export function normalizeIterativeCheck(raw) {
  const check = isPlainObject(raw) ? raw : {};
  return {
    enabled: check.enabled !== false,
    landingOutcomeId: trimString(check.landingOutcomeId) || null,
  };
}

/** `{ check }` for an authored object, else `{}`, which reads as the check on. */
export const iterativeCheckEntry = (raw) =>
  isPlainObject(raw) ? { check: normalizeIterativeCheck(raw) } : {};

/** A field's value passes when its shipped normalizer would keep it unchanged. */
const FIELD_HOLDS = Object.freeze({
  tierId: (value) => typeof value === 'string' && value.trim() !== '',
  dc: Number.isSafeInteger,
  adjustment: (value) => normalizeNullableAdjustment(value) === value,
  successes: (value) => normalizeNullableSuccesses(value) === value,
});

/**
 * `null` for an absent or well-formed difficulty, else `'difficulty'` for a non-object or the
 * first field whose value its normalizer would change.
 */
export function difficultyFault(raw) {
  if (raw == null) return null;
  if (!isPlainObject(raw)) return 'difficulty';
  return DIFFICULTY_KEYS.find((key) => raw[key] != null && !FIELD_HOLDS[key](raw[key])) ?? null;
}

/** The difficulty with its known keys, `tierId` trimmed; a malformed one is kept as authored. */
export function normalizeDifficulty(raw) {
  if (difficultyFault(raw)) {
    return isPlainObject(raw) ? keepKnownKeys(raw, DIFFICULTY_KEYS) : cloneJson(raw);
  }
  const present = DIFFICULTY_KEYS.filter((key) => raw?.[key] != null);
  return Object.fromEntries(
    present.map((key) => [key, key === 'tierId' ? raw.tierId.trim() : raw[key]])
  );
}

/** `{ difficulty }` for an action, or `{}` for an absent or empty one. */
export function difficultyEntry(raw) {
  if (raw == null) return {};
  const difficulty = normalizeDifficulty(raw);
  return isPlainObject(difficulty) && Object.keys(difficulty).length === 0 ? {} : { difficulty };
}
