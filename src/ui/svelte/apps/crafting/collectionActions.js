// What the collection dialog's verbs do beyond the write: where a new collection opens, where a
// deleted one's page goes, and the Undo that puts it back. The crafting store's collections stay
// the one owner of the list; the notice store only holds the message. What a save to a collection
// announces is `collectionSaves.js`'s.

import { collectionIdOf } from '../../../model/craftingScreens.js';

import { createCollectionSaves } from './collectionSaves.js';

/** The collections as one comparable value, so a notice stands while the list is as it left it. */
export const collectionKey = (list) =>
  (Array.isArray(list) ? list : []).map((entry) => entry.id).join('\u{0}');

/**
 * `read.screen()` is the open page and `read.nameOf(id)` a recipe's listed name; `openCollection(id)` opens a collection's page, `leave()` the
 * page a deleted collection's page gives way to, and `focusAfter(options)` puts focus on the page
 * a notice's button leaves the player on.
 */
export function createCollectionActions({
  store,
  notice,
  localize,
  read,
  openCollection,
  leave,
  focusAfter,
}) {
  const collections = () => store.collections;
  // Every verb resumes after a write. A character changed meanwhile owns the screen now, so the
  // verb neither opens, leaves nor offers anything there.
  const viewed = () => collections().actorId;

  /** Saves the dialog's fields: a new collection when `id` is null. Answers the outcome. */
  async function save(id, fields) {
    const actorId = viewed();
    const outcome = id
      ? await collections().update(id, fields)
      : await collections().create(fields);
    if (!id && outcome.ok && outcome.collection && viewed() === actorId) {
      openCollection(outcome.collection.id);
    }
    return outcome;
  }

  /** Deletes the collection, leaves its page, and offers an Undo that restores it there. */
  async function remove(id) {
    const actorId = viewed();
    // Read before the write: the list that drops the collection can already have moved the page.
    const onPage = collectionIdOf(read.screen()) === id;
    const outcome = await collections().remove(id);
    if (!outcome.ok || !outcome.removed || viewed() !== actorId) return outcome;
    if (onPage) leave();
    notice.show({
      title: localize('FABRICATE.App.Crafting.Collections.Deleted', {
        name: outcome.collection.name,
      }),
      detail: localize('FABRICATE.App.Crafting.Collections.DeletedDetail'),
      icon: 'fas fa-bookmark',
      list: 'collections',
      token: collectionKey(collections().list),
      undo: async () => {
        // The notice stands only while the list is as the delete left it, but the restore is
        // itself a write another character change can overtake.
        if (viewed() !== actorId) return;
        const restored = await collections().restore(outcome.removed, outcome.removedIndex);
        if (restored.ok && viewed() === actorId) openCollection(id);
      },
      extra: null,
      focusAfter,
    });
    return outcome;
  }

  const saves = createCollectionSaves({
    collections,
    notice,
    localize,
    read,
    openCollection,
    focusAfter,
  });

  return { save, remove, ...saves };
}
