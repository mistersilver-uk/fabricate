// What "Save to a collection" does beyond the write: the notice that announces a tick or a new
// collection, its Undo, and Open collection. Every verb resumes after a write, so one that settles
// after a change of character neither announces nor undoes anything there.

import { collectionIdOf } from '../../../model/craftingScreens.js';
import { collectionContentKey } from '../../../model/recipeCollectionView.js';

/**
 * `collections()` is the crafting store's collections, `read.screen()` the open page and
 * `read.nameOf(id)` a recipe's listed name; `openCollection(id)` opens a collection's page and
 * `focusAfter(options)` puts focus back once the notice's button is used.
 */
export function createCollectionSaves({
  collections,
  notice,
  localize,
  read,
  openCollection,
  focusAfter,
}) {
  const named = (ids) =>
    ids.length === 1
      ? read.nameOf(ids[0])
      : localize('FABRICATE.App.Crafting.Browser.Count', { count: ids.length });

  function announce({ title, ids, undo, extra = null }) {
    notice.show({
      title,
      detail: named(ids),
      icon: 'fas fa-bookmark',
      list: 'collectionRecipes',
      token: collectionContentKey(collections().list),
      undo,
      extra,
      focusAfter,
    });
  }

  /**
   * A collection's tick in "Save to a collection": takes every one of `ids` out when it holds
   * them all, else adds the ones it lacks, in one write, with an Undo that puts it back as it was.
   */
  function tick(id, ids) {
    const entry = collections().list.find((item) => item.id === id);
    if (!entry || ids.length === 0) return Promise.resolve(null);
    const before = [...entry.recipeIds];
    const holdsAll = ids.every((recipeId) => before.includes(recipeId));
    const added = ids.filter((recipeId) => !before.includes(recipeId));
    const write = collections().changeRecipes(id, holdsAll ? { remove: ids } : { add: ids });
    const actorId = collections().actorId;
    announce({
      title: localize(`FABRICATE.App.Crafting.Collections.${holdsAll ? 'RemovedFrom' : 'Saved'}`, {
        name: entry.name,
      }),
      ids,
      undo: () => {
        if (collections().actorId !== actorId) return;
        if (holdsAll) collections().order(id, before);
        else collections().changeRecipes(id, { remove: added });
      },
    });
    return write;
  }

  /**
   * The inline New collection field: a collection named `name` holding `ids`, in one write. The
   * notice offers Open collection and an Undo that deletes it. Answers the write's outcome.
   */
  async function quickCreate(name, ids) {
    const actorId = collections().actorId;
    const outcome = await collections().create({ name, recipeIds: ids });
    if (!outcome.ok || !outcome.collection || collections().actorId !== actorId) return outcome;
    const created = outcome.collection;
    announce({
      title: localize('FABRICATE.App.Crafting.Collections.Saved', { name: created.name }),
      ids,
      undo: () => {
        if (collections().actorId === actorId) collections().remove(created.id);
      },
      extra: {
        label: localize('FABRICATE.App.Crafting.Collections.OpenCollection'),
        available: () => collectionIdOf(read.screen()) !== created.id,
        onClick: () => openCollection(created.id),
      },
    });
    return outcome;
  }

  return { tick, quickCreate };
}
