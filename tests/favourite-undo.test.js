import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createFavouriteUndo, favouriteKey } from '../src/ui/svelte/apps/crafting/favouriteUndo.js';

import { createKeyedI18n } from './helpers/localizedCopy.js';

const keyed = createKeyedI18n({ fillSlots: true });

function setup({ ids = ['a', 'b'], canEdit = true } = {}) {
  const state = { ids: [...ids], shown: [], replaced: [], focused: [] };
  const store = {
    canEditFavourites: canEdit,
    get favouriteIds() {
      return state.ids;
    },
    toggleFavourite: (id) => {
      state.ids = state.ids.includes(id) ? state.ids.filter((x) => x !== id) : [...state.ids, id];
    },
    favourites: {
      replace: (list) => {
        state.replaced.push(list);
      },
    },
  };
  const notice = {
    show: (value) => {
      state.shown.push(value);
    },
  };
  const undo = createFavouriteUndo({
    store,
    notice,
    localize: (key) => keyed.format(key),
    read: { nameOf: (id) => `name-${id}` },
    focusAfter: (id, options) => {
      state.focused.push([id, options]);
    },
  });
  return { state, undo };
}

describe('the favourites undo', () => {
  it('announces a star with the recipe name, and Undo puts the whole list back', () => {
    const { state, undo } = setup();
    undo.toggle('c');
    const [notice] = state.shown;
    assert.equal(notice.detail, 'name-c');
    assert.equal(notice.list, 'favourites');
    assert.equal(notice.token, favouriteKey(['a', 'b', 'c']));
    notice.undo();
    assert.deepEqual(state.replaced, [['a', 'b']]);
  });

  it('restores the position of an unstarred recipe', () => {
    const { state, undo } = setup({ ids: ['a', 'b', 'c'] });
    undo.toggle('a');
    state.shown[0].undo();
    assert.deepEqual(state.replaced, [['a', 'b', 'c']]);
  });

  it('says added for a star and removed for an unstar', () => {
    const { state, undo } = setup();
    undo.toggle('c');
    undo.toggle('a');
    assert.notEqual(state.shown[0].title, state.shown[1].title);
  });

  it("says nothing when the character is not the player's to change", () => {
    const { state, undo } = setup({ canEdit: false });
    undo.toggle('c');
    assert.equal(state.shown.length, 0);
    assert.deepEqual(state.ids, ['a', 'b']);
  });
});
