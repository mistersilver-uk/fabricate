import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createShoppingUndo } from '../src/ui/svelte/apps/crafting/shoppingUndo.js';

import { rendered } from './helpers/localizedCopy.js';

const UNDO = 'FABRICATE.App.Crafting.Undo';
const MAX = 99;

/** The real list rules in miniature: bump on repeat, cap at the maximum. */
function fakeStore(entries) {
  const store = {
    shoppingEntries: entries,
    addToShoppingList(recipeId, quantity = 1) {
      const held = store.shoppingEntries.find((entry) => entry.recipeId === recipeId);
      store.shoppingEntries = held
        ? store.shoppingEntries.map((entry) =>
            entry === held
              ? { ...entry, quantity: Math.min(MAX, entry.quantity + quantity) }
              : entry
          )
        : [...store.shoppingEntries, { recipeId, quantity }];
    },
    removeFromShoppingList(recipeId) {
      store.shoppingEntries = store.shoppingEntries.filter((entry) => entry.recipeId !== recipeId);
    },
    clearShoppingList() {
      store.shoppingEntries = [];
    },
  };
  return store;
}

function setup({ entries = [], screen = 'library', aggregate = {} } = {}) {
  const store = Object.assign(fakeStore(entries), { shoppingAggregate: aggregate });
  const shown = [];
  const notice = {
    show: (value) => {
      shown.push(value);
    },
  };
  const opened = [];
  const focused = [];
  const api = createShoppingUndo({
    store,
    notice,
    localize: (key, data) => rendered(key, data),
    read: { screen: () => screen, nameOf: (id) => `name-${id}` },
    showList: () => {
      opened.push('list');
    },
    focusAfter: (id) => {
      focused.push(id);
    },
  });
  return { api, store, shown, opened, focused };
}

const ORDERED = [
  { recipeId: 'a', quantity: 2 },
  { recipeId: 'b', quantity: 1 },
  { recipeId: 'c', quantity: 5 },
];

describe('the shopping list undo', () => {
  it('announces an add with the recipe, what is left, View list and the list it came from', () => {
    const { api, shown, opened } = setup({ entries: ORDERED.slice(0, 1) });
    api.add('b');
    const [notice] = shown;
    assert.equal(notice.title, rendered(`${UNDO}.Added`, { name: 'name-b' }));
    assert.equal(notice.detail, rendered(`${UNDO}.Everything`));
    assert.equal(notice.extra.label, rendered(`${UNDO}.ViewList`));
    notice.extra.onClick();
    assert.deepEqual(opened, ['list']);
  });

  it('opens the list on its own, as On your list does, announcing nothing', () => {
    const { api, shown, opened } = setup({ entries: ORDERED.slice(0, 1) });
    api.showList();
    assert.deepEqual([opened, shown.length], [['list'], 0]);
  });

  const short = (name, missing) => ({
    key: name,
    name,
    totalNeed: missing + 1,
    have: 1,
    satisfied: false,
  });
  const gap = (name, count) => rendered(`${UNDO}.Gap`, { count, name });

  it('names what the whole list still needs: amounts, costs and tools', () => {
    const cost = { key: 'c', name: '5 gp', isCurrency: true, affordable: false, satisfied: false };
    const tools = [{ key: 't', name: 'Oven', available: false }];
    const { api, shown } = setup({ aggregate: { ingredients: [short('Ingot', 2), cost], tools } });
    api.add('a');
    const items = [gap('Ingot', 2), '5 gp', 'Oven'].join(', ');
    assert.equal(shown[0].detail, rendered(`${UNDO}.LeftToFind`, { items }));
  });

  it('gives the number of gaps when there are more than it can name', () => {
    const ingredients = ['Ingot', 'Coal', 'Hide', 'Oil'].map((name) => short(name, 1));
    const { api, shown } = setup({ aggregate: { ingredients } });
    api.add('a');
    assert.equal(shown[0].detail, rendered(`${UNDO}.LeftToFindCount`, { count: 4 }));
  });

  it('offers View list only away from the shopping page', () => {
    const away = setup();
    away.api.add('a');
    assert.equal(away.shown[0].extra.available(), true);
    const onList = setup({ screen: 'shopping' });
    onList.api.add('a');
    assert.equal(onList.shown[0].extra.available(), false);
  });

  it('says nothing for an add the list did not take', () => {
    const { api, shown } = setup({ entries: [{ recipeId: 'a', quantity: MAX }] });
    api.add('a');
    assert.equal(shown.length, 0);
  });

  it('says nothing for a removal of a recipe the list no longer holds', () => {
    const { api, shown } = setup({ entries: ORDERED });
    api.remove('gone');
    assert.equal(shown.length, 0);
  });

  it('restores the exact list after a removal: order and quantities', () => {
    const { api, store, shown } = setup({ entries: ORDERED });
    api.remove('b');
    assert.equal(shown[0].title, rendered(`${UNDO}.Removed`));
    assert.equal(shown[0].detail, 'name-b');
    shown[0].undo();
    assert.deepEqual(store.shoppingEntries, ORDERED);
  });

  it('restores the exact list after a clear, and after an add that bumped a quantity', () => {
    const cleared = setup({ entries: ORDERED });
    cleared.api.clear();
    assert.equal(cleared.shown[0].title, rendered(`${UNDO}.Cleared`));
    cleared.shown[0].undo();
    assert.deepEqual(cleared.store.shoppingEntries, ORDERED);

    const bumped = setup({ entries: ORDERED });
    bumped.api.add('a');
    bumped.shown[0].undo();
    assert.deepEqual(bumped.store.shoppingEntries, ORDERED);
  });

  it('tokens the notice with the list it left, so any later change is another route', () => {
    const { api, store, shown } = setup({ entries: ORDERED });
    api.remove('a');
    assert.equal(shown[0].token, store.shoppingEntries);
  });

  it('names the recipe focus returns to, and the first restored row after a clear', () => {
    const { api, shown, focused } = setup({ entries: ORDERED });
    api.remove('b');
    shown[0].focusAfter();
    api.clear();
    shown[1].focusAfter();
    assert.deepEqual(focused, ['b', 'a']);
  });
});
