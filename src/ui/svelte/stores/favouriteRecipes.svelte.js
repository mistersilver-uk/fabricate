/**
 * The favourite recipes of the character in the top bar, for the crafting store. A toggle changes
 * the list at once, the write is queued behind any earlier one, and a refused or failed write
 * restores the stored list and says so. A reload while writes are pending keeps the local list.
 */

export function createFavouriteRecipes({ services, currentActorId }) {
  let ids = $state([]);
  let canEdit = $state(true);
  let queue = Promise.resolve();
  let pending = 0;

  function read() {
    const actorId = currentActorId();
    if (pending === 0) ids = services?.getFavouriteRecipeIds?.(actorId) ?? [];
    canEdit = services?.canEditFavouriteRecipes?.(actorId) !== false;
  }

  function toggle(recipeId) {
    if (!recipeId || !canEdit) return Promise.resolve();
    const actorId = currentActorId();
    const favourite = !ids.includes(recipeId);
    ids = favourite ? [...ids, recipeId] : ids.filter((id) => id !== recipeId);
    pending += 1;
    const write = async () => {
      const next = await Promise.resolve(
        services?.toggleFavouriteRecipe?.(recipeId, { actorId, favourite })
      ).catch(() => null);
      pending -= 1;
      if (Array.isArray(next)) {
        if (pending === 0 && actorId === currentActorId()) ids = next;
        return;
      }
      read();
      services?.notify?.(services?.localize?.('FABRICATE.App.Crafting.Browser.FavouriteNotSaved'));
    };
    queue = queue.then(write);
    return queue;
  }

  return {
    read,
    toggle,
    get ids() {
      return ids;
    },
    get canEdit() {
      return canEdit;
    },
  };
}
