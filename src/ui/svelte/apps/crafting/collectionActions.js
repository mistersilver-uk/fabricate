// What the collection dialog's verbs do beyond the write: where a new collection opens, where a
// deleted one's page goes, and the Undo that puts it back. The crafting store's collections stay
// the one owner of the list; the notice store only holds the message.

import { collectionIdOf } from '../../../model/craftingScreens.js';

/** The collections as one comparable value, so a notice stands while the list is as it left it. */
export const collectionKey = (list) =>
  (Array.isArray(list) ? list : []).map((entry) => entry.id).join('\u{0}');

/**
 * `read.screen()` is the open page; `openCollection(id)` opens a collection's page, `leave()` the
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

  /** Saves the dialog's draft: a new collection when `id` is null. Answers the outcome. */
  async function save(id, draft) {
    const outcome = id ? await collections().update(id, draft) : await collections().create(draft);
    if (!id && outcome.ok && outcome.collection) openCollection(outcome.collection.id);
    return outcome;
  }

  /** Deletes the collection, leaves its page, and offers an Undo that restores it there. */
  async function remove(id) {
    const outcome = await collections().remove(id);
    if (!outcome.ok || !outcome.removed) return outcome;
    if (collectionIdOf(read.screen()) === id) leave();
    notice.show({
      title: localize('FABRICATE.App.Crafting.Collections.Deleted', {
        name: outcome.collection.name,
      }),
      detail: localize('FABRICATE.App.Crafting.Collections.DeletedDetail'),
      icon: 'fas fa-bookmark',
      list: 'collections',
      token: collectionKey(collections().list),
      undo: async () => {
        const restored = await collections().restore(outcome.removed, outcome.removedIndex);
        if (restored.ok) openCollection(id);
      },
      extra: null,
      focusAfter,
    });
    return outcome;
  }

  return { save, remove };
}
