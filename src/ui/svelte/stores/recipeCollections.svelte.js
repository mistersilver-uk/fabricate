/**
 * The recipe collections of the character in the top bar, for the crafting store. Writes go one at
 * a time, in the order made. A change of recipes or their order shows at once, for that character
 * only; a dialog's write is awaited instead. When the last write settles the stored list is read
 * again, so a refused or failed write is undone and a remote change shows.
 */

import { moveFavourite } from '../../model/favouriteOrder.js';

/** A write's outcome: the facade's result, or `{ ok: false, reason: 'refused' | 'failed' }`. */
const REFUSED = Object.freeze({ ok: false, reason: 'refused' });
const FAILED = Object.freeze({ ok: false, reason: 'failed' });

/** `list` with the recipes of the collection `id` passed through `change`. */
const changedRecipes = (list, id, change) =>
  list.map((entry) => (entry.id === id ? { ...entry, recipeIds: change(entry.recipeIds) } : entry));

export function createRecipeCollections({ services, currentActorId }) {
  const editable = (actorId) => services?.canEditFavouriteRecipes?.(actorId) !== false;
  let viewedActorId = $state(currentActorId());
  let stored = $state.raw([]);
  let canEdit = $state(editable(currentActorId()));
  let optimistic = $state.raw({});
  const pending = {};
  let queue = Promise.resolve();

  function read() {
    viewedActorId = currentActorId();
    stored = services?.getRecipeCollections?.(viewedActorId) ?? [];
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

  // Queues one write; `preview`, given, is shown at once. A refused or failed previewed write is
  // announced here, and a dialog's write answers its outcome for the dialog to state.
  function write(operation, input, preview = null) {
    if (!canEdit) return Promise.resolve(REFUSED);
    const actorId = viewedActorId;
    if (preview) optimistic = { ...optimistic, [actorId]: preview };
    pending[actorId] = (pending[actorId] ?? 0) + 1;
    const run = async () => {
      const outcome = await Promise.resolve()
        .then(() => services?.writeRecipeCollection?.(operation, input, { actorId }))
        .then(
          (result) => result ?? REFUSED,
          () => FAILED
        );
      if (preview && outcome.ok !== true) {
        services?.notify?.(services?.localize?.('FABRICATE.App.Crafting.Collections.NotSaved'));
      }
      settle(actorId);
      return outcome;
    };
    const next = queue.then(run);
    queue = next;
    return next;
  }

  const withRecipes = (id, change) => changedRecipes(current(viewedActorId), id, change);

  /** Adds `add` and drops `remove` from the collection `id`, shown at once. */
  function changeRecipes(id, { add = [], remove = [] }) {
    const dropped = new Set(remove);
    return write(
      'changeRecipes',
      { id, add, remove },
      withRecipes(id, (ids) => [...new Set([...ids, ...add])].filter((r) => !dropped.has(r)))
    );
  }

  /** Moves a listed recipe one place (`-1` up, `1` down) among `visible`, the ones shown. */
  function move(id, recipeId, visible, step) {
    const entry = current(viewedActorId).find((item) => item.id === id);
    const next = entry ? moveFavourite(entry.recipeIds, visible, recipeId, step) : null;
    return next ? order(id, next) : Promise.resolve(null);
  }

  /** Puts `recipeIds` first in that order, adding any missing, shown at once: an Undo's restore. */
  function order(id, recipeIds) {
    return write(
      'orderRecipes',
      { id, recipeIds },
      withRecipes(id, (ids) => [...new Set([...recipeIds, ...ids])])
    );
  }

  return {
    read,
    changeRecipes,
    move,
    order,
    create: (fields) => write('create', fields),
    update: (id, patch) => write('update', { id, patch }),
    remove: (id) => write('delete', { id }),
    restore: (collection, index) =>
      write('restore', { collection, index }, [...current(viewedActorId)]),
    /** The character the collections belong to, which changes together with `list`. */
    get actorId() {
      return viewedActorId;
    },
    get list() {
      return current(viewedActorId);
    },
    get canEdit() {
      return canEdit;
    },
  };
}
