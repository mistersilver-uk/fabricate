/**
 * Internals shared by `GatheringRichStateService`, `GatheringStaminaService`,
 * `GatheringNodeService` and the Journal's d100 preview, defined once so they cannot drift.
 */

import { arrayOrEmpty, cloneJson, numberOrNull } from '../utils/scalars.js';

/** Foundry flag namespace + key the actor-scoped gathering state persists under. */
export const FLAG_NAMESPACE = 'fabricate';
export const STATE_FLAG_KEY = 'gatheringState';

/** Hardcoded Earth-calendar seconds-per-unit fallback for `durationToSeconds`. */
const SECONDS_PER_UNIT = Object.freeze({
  minutes: 60,
  hours: 3600,
  days: 86_400,
  weeks: 604_800,
});

export function nonNegativeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : Number(fallback || 0);
}

export function nonNegativeInteger(value, fallback = 0) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : Number(fallback || 0);
}

/** A task's or event's flat modifier: its `value` or `formula` when numeric, else `fallback`. */
export function numericModifier(provider = null, fallback = 0) {
  if (provider && typeof provider === 'object') {
    // A missing (null) value falls through to the formula; `Number(null)` is 0, so it must be skipped.
    for (const value of [provider.value, provider.formula]) {
      if (value == null) continue;
      const number = Number(value);
      if (Number.isFinite(number)) return number;
    }
  }
  const direct = Number(provider);
  if (Number.isFinite(direct)) return direct;
  const fallbackNumber = Number(fallback);
  return Number.isFinite(fallbackNumber) ? fallbackNumber : 0;
}

/** A stored modifier provider in its whole shape, or null. An object is kept whole; a bare number
 * is kept as its `value`, so a library task reads it the way an embedded one does. */
export function normalizeModifierProvider(provider = null) {
  if (provider && typeof provider !== 'object') {
    const bare = numberOrNull(provider);
    return bare === null ? null : { provider: '', value: bare, formula: '', macroUuid: '' };
  }
  if (!provider) return null;
  return {
    provider: stringOrFallback(provider.provider, ''),
    value: numberOrNull(provider.value),
    formula: stringOrFallback(provider.formula, ''),
    macroUuid: stringOrFallback(provider.macroUuid, ''),
  };
}

/** A task's flat modifier as a library task's attempt reads it: through the normalized provider, so
 * a bare number, or a formula with no value, reads 0. */
export function taskModifierOf(task) {
  return numericModifier(normalizeModifierProvider(task?.gatheringModifier ?? task?.modifier));
}

/** The library character modifiers an environment carries, else an empty map. */
export function libraryModifiersOf(environment) {
  const library = environment?.__libraryCharacterModifiers;
  return library instanceof Map ? library : new Map();
}

/** An authored drop chance as a whole 0–100 percentage; an unreadable one reads as 1. */
export function clampDropRate(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(100, Math.max(0, Math.floor(number)));
}

/** The least effective d100 roll a row with this final chance drops on; the preview states it too. */
export function dropThreshold(finalDropRate) {
  return 101 - finalDropRate;
}

/** A deep clone of the actor's gathering state, or `{}`; never throws. */
export function readState(actor) {
  try {
    const state = actor?.getFlag?.(FLAG_NAMESPACE, STATE_FLAG_KEY);
    return state && typeof state === 'object' ? cloneJson(state) : {};
  } catch {
    return {};
  }
}

/** `history` with `event` prepended, capped at its 50 most recent entries. */
export function withHistory(state, event) {
  return [event, ...arrayOrEmpty(state?.history)].slice(0, 50);
}

/** Whole units to seconds through the calendar-aware `secondsPerUnit` seam; never negative. */
export function durationToSeconds(secondsPerUnit, count, unit) {
  const seconds = Number(secondsPerUnit(unit));
  const safe = seconds > 0 ? seconds : SECONDS_PER_UNIT.hours;
  return Math.max(0, Number(count || 0) * safe);
}

export { arrayOrEmpty, cloneJson, numberOrNull } from '../utils/scalars.js';

export function stringOrFallback(value, fallback) {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
}
