import { LEARNED_RECIPES_FLAG_KEY, getFabricateFlag } from '../../config/flags.js';

/**
 * The world time at which the acting character learned a recipe, or `null` with no learned entry or
 * an entry that never recorded one. It is the character's fact, so it reads alike for a player, a
 * GM and a character who still carries the book.
 */
export function learnedWorldOf(actor, recipeId) {
  const value = getFabricateFlag(actor, LEARNED_RECIPES_FLAG_KEY, {})?.[recipeId]?.learnedAtWorld;
  return Number.isFinite(value) ? value : null;
}
