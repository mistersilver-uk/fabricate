/**
 * The stored favourites after a recipe moves one place among the ones the player can see.
 * `stored` is the whole raw list, which may hold recipes hidden for a while; only the visible
 * recipes change places, so each hidden one keeps its own slot.
 *
 * @param {string[]} stored
 * @param {string[]} visible The listed favourites, in the order shown.
 * @param {string} recipeId
 * @param {-1|1} step `-1` moves it up, `1` down.
 * @returns {string[]|null} The new list, or `null` when the recipe cannot move that way.
 */
export function moveFavourite(stored, visible, recipeId, step) {
  const from = visible.indexOf(recipeId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= visible.length) return null;
  const reordered = [...visible];
  const moved = reordered[from];
  reordered[from] = reordered[to];
  reordered[to] = moved;
  const shown = new Set(visible);
  let next = 0;
  return stored.map((id) => (shown.has(id) ? reordered[next++] : id));
}
