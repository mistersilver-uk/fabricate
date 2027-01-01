/**
 * The favourite recipes of the character in the top bar, for the crafting store. A toggle changes
 * the list at once, as do a reorder and an undo, and each write is queued behind any earlier one.
 * Pending writes are counted per character: their optimistic list shows only for that character,
 * and a later result never lands on another. When a character's last write settles, the stored list is read again, so a remote
 * change that arrived meanwhile shows and a refused or failed write is undone.
 */

import { moveFavourite } from '../../model/favouriteOrder.js';

export function createFavouriteRecipes({ services, currentActorId }) {
  const editable = (actorId) => services?.canEditFavouriteRecipes?.(actorId) !== false;
  let viewedActorId = $state(currentActorId());
  let stored = $state([]);
  let canEdit = $state(editable(currentActorId()));
  // Per character while writes are pending: the optimistic list and how many writes are open.
  let optimistic = $state({});
  const pending = {};
  let queue = Promise.resolve();

  function read() {
    viewedActorId = currentActorId();
    stored = services?.getFavouriteRecipeIds?.(viewedActorId) ?? [];
    canEdit = editable(viewedActorId);
  }

  const current = (actorId) => optimistic[actorId] ?? stored;

  function settle(actorId) {
    pending[actorId] -= 1;
    if (pending[actorId] > 0) return;
    delete pending[actorId];
    optimistic = Object.fromEntries(Object.entries(optimistic).filter(([id]) => id !== actorId));
    if (actorId === viewedActorId) read();
  }

  // Shows `list` for the character at once and queues `send`, whose answer is the saved list.
  function commit(actorId, list, send) {
    optimistic = { ...optimistic, [actorId]: list };
    pending[actorId] = (pending[actorId] ?? 0) + 1;
    const write = async () => {
      const ok = await Promise.resolve()
        .then(send)
        .then(Array.isArray, () => false);
      if (!ok) {
        services?.notify?.(
          services?.localize?.('FABRICATE.App.Crafting.Browser.FavouriteNotSaved')
        );
      }
      settle(actorId);
    };
    queue = queue.then(write);
    return queue;
  }

  function toggle(recipeId) {
    if (!recipeId || !canEdit) return Promise.resolve();
    const actorId = viewedActorId;
    const list = current(actorId);
    const favourite = !list.includes(recipeId);
    return commit(
      actorId,
      favourite ? [...list, recipeId] : list.filter((id) => id !== recipeId),
      () => services?.toggleFavouriteRecipe?.(recipeId, { actorId, favourite })
    );
  }

  /** Saves `recipeIds` as the whole list, in that order: a reorder, or an undo. */
  function replace(recipeIds) {
    if (!canEdit || !Array.isArray(recipeIds)) return Promise.resolve();
    const actorId = viewedActorId;
    const list = [...new Set(recipeIds)];
    return commit(actorId, list, () => services?.writeFavouriteRecipes?.(list, { actorId }));
  }

  /** Moves a listed favourite one place (`-1` up, `1` down) among `visible`, the ones shown. */
  function move(recipeId, visible, step) {
    const next = moveFavourite(current(viewedActorId), visible, recipeId, step);
    return next ? replace(next) : Promise.resolve();
  }

  return {
    read,
    toggle,
    replace,
    move,
    /** The character the list belongs to, which changes together with `ids`. */
    get actorId() {
      return viewedActorId;
    },
    get ids() {
      return current(viewedActorId);
    },
    get canEdit() {
      return canEdit;
    },
  };
}
