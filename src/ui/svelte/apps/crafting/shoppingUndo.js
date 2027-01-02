// What the shopping list says about its own changes, and how each is taken back. The store it
// drives stays the one owner of the list; the notice store only holds the message.

import { buildShoppingPlan } from './shoppingRows.js';

/** The most things the notice names; past it, the list itself is the place to read them. */
const MOST_NAMED = 3;

const copy = (entries) => (entries ?? []).map(({ recipeId, quantity }) => ({ recipeId, quantity }));

const sameList = (before, after) =>
  before.length === after.length &&
  before.every(
    (entry, index) =>
      entry.recipeId === after[index].recipeId && entry.quantity === after[index].quantity
  );

/**
 * The shopping list's mutations, each announcing itself with an Undo.
 * `read` answers the view's facts: `screen()` and `nameOf(id)`; `showList()` opens the
 * list page, which the returned `showList` also does, and `focusAfter(id, options)` lands focus on the best row for a recipe.
 */
export function createShoppingUndo({ store, notice, localize, read, showList, focusAfter }) {
  const restore = (before) => () => {
    store.clearShoppingList();
    for (const { recipeId, quantity } of before) store.addToShoppingList(recipeId, quantity);
  };

  function announce({ title, detail, before, recipeId, extra = null }) {
    notice.show({
      title,
      detail,
      token: store.shoppingEntries,
      undo: restore(before),
      extra,
      focusAfter: (options) => focusAfter(recipeId, options),
    });
  }

  // Read from the whole list's totals, not the one recipe's: two recipes can need the same item, and
  // a second copy can need what the first would spend.
  function leftToFind() {
    const plan = buildShoppingPlan(store.shoppingAggregate);
    const gaps = [
      ...plan.still.map((row) =>
        row.isCurrency
          ? row.name
          : localize('FABRICATE.App.Crafting.Undo.Gap', { count: row.missing, name: row.name })
      ),
      ...plan.tools.map((tool) => tool.name),
    ];
    if (gaps.length === 0) return localize('FABRICATE.App.Crafting.Undo.Everything');
    if (gaps.length > MOST_NAMED) {
      return localize('FABRICATE.App.Crafting.Undo.LeftToFindCount', { count: gaps.length });
    }
    return localize('FABRICATE.App.Crafting.Undo.LeftToFind', { items: gaps.join(', ') });
  }

  const viewList = () => ({
    label: localize('FABRICATE.App.Crafting.Undo.ViewList'),
    available: () => read.screen() !== 'shopping',
    onClick: showList,
  });

  return {
    showList,
    add(recipeId) {
      const before = copy(store.shoppingEntries);
      store.addToShoppingList(recipeId, 1);
      if (sameList(before, store.shoppingEntries)) return;
      announce({
        title: localize('FABRICATE.App.Crafting.Undo.Added', { name: read.nameOf(recipeId) }),
        detail: leftToFind(),
        before,
        recipeId,
        extra: viewList(),
      });
    },
    /** Adds each recipe not already on the list, announced as one change with one Undo. */
    addAll(recipeIds) {
      const before = copy(store.shoppingEntries);
      const adding = recipeIds.filter((id) => before.every((entry) => entry.recipeId !== id));
      for (const id of adding) store.addToShoppingList(id, 1);
      if (sameList(before, store.shoppingEntries)) return;
      announce({
        title:
          adding.length > MOST_NAMED
            ? localize('FABRICATE.App.Crafting.Undo.AddedCount', { count: adding.length })
            : localize('FABRICATE.App.Crafting.Undo.Added', {
                name: adding.map((id) => read.nameOf(id)).join(', '),
              }),
        detail: leftToFind(),
        before,
        recipeId: adding[0],
        extra: viewList(),
      });
    },
    remove(recipeId) {
      const before = copy(store.shoppingEntries);
      store.removeFromShoppingList(recipeId);
      if (sameList(before, store.shoppingEntries)) return;
      announce({
        title: localize('FABRICATE.App.Crafting.Undo.Removed'),
        detail: read.nameOf(recipeId),
        before,
        recipeId,
      });
    },
    clear() {
      const before = copy(store.shoppingEntries);
      store.clearShoppingList();
      announce({
        title: localize('FABRICATE.App.Crafting.Undo.Cleared'),
        detail: '',
        before,
        recipeId: before[0]?.recipeId ?? null,
      });
    },
  };
}
