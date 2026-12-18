import { optionParts } from './ingredientOptionLeaves.js';

/**
 * Whether a recipe references an essence — the one predicate behind the essence delete cascade
 * and the essence library's recipe-usage count.
 */

/**
 * Whether a recipe references the given essence in any ingredient set — via EITHER the legacy
 * per-set `essences` map (back-compat read) OR a first-class essence ingredient OPTION (`match.type
 * === 'essence'`) inside an ingredient group, an All-of Alternative's parts included.
 */
export function recipeReferencesEssence(recipe, essenceId) {
  const data = typeof recipe?.toJSON === 'function' ? recipe.toJSON() : recipe;
  const sets = [
    ...(data?.ingredientSets || []),
    ...(data?.steps || []).flatMap((step) => step?.ingredientSets || []),
  ];
  return sets.some((set) => {
    if (set?.essences && essenceId in set.essences) return true;
    return (set?.ingredientGroups || []).some((group) =>
      (group?.options || [])
        .flatMap(optionParts)
        .some((part) => part?.match?.type === 'essence' && part.match.essenceId === essenceId)
    );
  });
}
