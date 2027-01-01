import { LEARNED_RECIPES_FLAG_KEY, getFabricateFlag } from '../../config/flags.js';

/**
 * The acting character's `learnedAtWorld` for a recipe that is visible only because it was
 * learned: a GM viewer, a recipe reached through an owned book, or one with no learned entry
 * reads `null`, so an entry written without it stays never new.
 */
export function learnedWorldOf(actor, recipeId, isGM = false, knowledge = null) {
  if (isGM || knowledge?.hasLearned !== true || knowledge.hasMatchedItem === true) return null;
  const entry = getFabricateFlag(actor, LEARNED_RECIPES_FLAG_KEY, {})?.[recipeId];
  const value = entry?.learnedAtWorld;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
