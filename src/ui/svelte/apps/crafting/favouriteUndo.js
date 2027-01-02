// What the favourites say about their own changes, and how each is taken back. The store it drives
// stays the one owner of the list; the notice store only holds the message.

/** The favourites as one comparable value, so a notice stands while the list is as it left it. */
export const favouriteKey = (ids) => (Array.isArray(ids) ? ids.join('\u{0}') : '');

/**
 * Starring or unstarring a recipe, announced with an Undo that puts the whole list back, order
 * included. `read.nameOf(id)` names the recipe; `focusAfter(id, options)` lands focus on its row.
 */
export function createFavouriteUndo({ store, notice, localize, read, focusAfter }) {
  return {
    toggle(recipeId) {
      if (store.canEditFavourites === false) return;
      const before = [...store.favouriteIds];
      const adding = !before.includes(recipeId);
      store.toggleFavourite(recipeId);
      notice.show({
        title: localize(
          adding
            ? 'FABRICATE.App.Crafting.Undo.FavouriteAdded'
            : 'FABRICATE.App.Crafting.Undo.FavouriteRemoved'
        ),
        detail: read.nameOf(recipeId),
        icon: 'fas fa-star',
        list: 'favourites',
        token: favouriteKey(store.favouriteIds),
        undo: () => store.favourites.replace(before),
        extra: null,
        focusAfter: (options) => focusAfter(recipeId, options),
      });
    },
  };
}
