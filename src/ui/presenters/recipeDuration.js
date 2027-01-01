/**
 * A recipe's time to make before crafting, read from its authored time requirements: the one source
 * the detail model's `duration` and the summary's `durationMinutes` share. Minutes are converted
 * with the same arithmetic the time gate arms with, so a recipe is banded by the wait it imposes.
 */
import { stringOrEmpty } from '../../utils/scalars.js';
import { durationToSeconds } from '../../utils/timeRequirementSeconds.js';

const TIME_REQUIREMENT_FIELDS = ['minutes', 'hours', 'days', 'months', 'years'];

/** A positive authored requirement in the five-field shape; zero-only and absent ones are null. */
export function durationOrNull(timeRequirement) {
  if (!timeRequirement || typeof timeRequirement !== 'object') return null;
  const duration = Object.fromEntries(
    TIME_REQUIREMENT_FIELDS.map((field) => [
      field,
      Math.max(0, Number(timeRequirement[field] || 0) || 0),
    ])
  );
  return TIME_REQUIREMENT_FIELDS.some((field) => duration[field] > 0) ? duration : null;
}

/**
 * The recipe-level duration as `{ known, duration }`, where a null `duration` is instant. An
 * implicit recipe uses its own requirement and an explicit simple-mode sequence sums its steps;
 * an iterative recipe and every other explicit shape have no safe recipe-level answer.
 */
export function recipeDuration({ recipe, system, mode = stringOrEmpty(system?.resolutionMode) }) {
  const resolution = mode || 'simple';
  if (system?.requirements?.time?.enabled === false) return { known: true, duration: null };
  if (resolution === 'iterative') return { known: false, duration: null };
  const steps = Array.isArray(recipe?.steps) ? recipe.steps : [];
  if (steps.length === 0) return { known: true, duration: durationOrNull(recipe?.timeRequirement) };
  if (resolution !== 'simple' || steps.length <= 1) return { known: false, duration: null };
  const total = Object.fromEntries(TIME_REQUIREMENT_FIELDS.map((field) => [field, 0]));
  for (const step of steps) {
    const duration = durationOrNull(step?.timeRequirement);
    for (const field of TIME_REQUIREMENT_FIELDS) total[field] += duration?.[field] ?? 0;
  }
  return { known: true, duration: durationOrNull(total) };
}

/** The recipe's time to make in minutes, 0 when instant, or null when it has no safe answer. */
export function recipeDurationMinutes(input) {
  const { known, duration } = recipeDuration(input);
  return known ? durationToSeconds(duration) / 60 : null;
}

/**
 * The detail model's time fields: `duration`, and `instant` for a recipe known to take no time. A
 * system with time switched off says nothing about time, so its recipes are never instant.
 */
export function recipeDurationFields(input) {
  const { known, duration } = recipeDuration(input);
  const timed = input.system?.requirements?.time?.enabled !== false;
  return { duration, instant: known && timed && duration === null };
}
