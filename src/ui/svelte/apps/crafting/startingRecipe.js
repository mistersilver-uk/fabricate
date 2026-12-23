// The recipe a `show('crafting', { recipeId })` request opens on, read from the player's own
// listing so a recipe the listing does not carry is never selected and never hinted at.
// Returns `{ recipeId, page }`, where `page` is the browser page holding its row under the
// current filters, or null when the filters hide it. Returns null for a recipe not listed.
export function resolveStartingRecipe({ recipeId, summaries, visibleRecipes, pageSize }) {
  const listed = Array.isArray(summaries) && summaries.some((recipe) => recipe?.id === recipeId);
  if (!recipeId || !listed) return null;
  const index = Array.isArray(visibleRecipes)
    ? visibleRecipes.findIndex((recipe) => recipe?.id === recipeId)
    : -1;
  const size = Number(pageSize) > 0 ? Number(pageSize) : 1;
  return { recipeId, page: index < 0 ? null : Math.floor(index / size) };
}
