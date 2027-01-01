// The recipe a `show('crafting', { recipeId })` request opens on, read from the player's own
// listing so a recipe the listing does not carry is never selected and never hinted at.
// Returns `{ recipeId, index }`, where `index` is its place in the visible list under the
// current filters, or null when the filters hide it. Returns null for a recipe not listed.
export function resolveStartingRecipe({ recipeId, summaries, visibleRecipes }) {
  const listed = Array.isArray(summaries) && summaries.some((recipe) => recipe?.id === recipeId);
  if (!recipeId || !listed) return null;
  const index = Array.isArray(visibleRecipes)
    ? visibleRecipes.findIndex((recipe) => recipe?.id === recipeId)
    : -1;
  return { recipeId, index: index < 0 ? null : index };
}

// The browser's filters are session state the store does not save, so clearing them changes
// nothing the player stored.
function clearRecipeFilters(store) {
  store.setSearch('');
  store.setFavouritesOnly(false);
  store.setCraftableOnly(false);
  store.setSystemFilter(null);
  store.setCategoryFilter(null);
}

/**
 * Open the crafting store on a starting recipe: clear the filters when they hide its row, select
 * it unless it is selected already, and report its place in the visible list.
 *
 * @returns {{ recipeId: string, index: number|null }|null} Null when the listing does not carry it.
 */
export function openStartingRecipe(store, { recipeId, summaries }) {
  const resolve = () =>
    resolveStartingRecipe({
      recipeId,
      summaries,
      visibleRecipes: store.visibleRecipes,
    });
  let start = resolve();
  if (!start) return null;
  if (start.index === null) {
    clearRecipeFilters(store);
    start = resolve();
  }
  if (start.recipeId !== store.selectedRecipeId) store.select(start.recipeId);
  return start;
}
