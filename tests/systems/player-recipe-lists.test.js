import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  canEditRecipeLists,
  normalizeRecipeLists,
  readFavouriteRecipeIds,
  setFavouriteRecipe,
  writeFavouriteRecipes,
} from '../../src/systems/playerRecipeLists.js';

const FLAG = 'flags.fabricate.fabricate.recipeLists';

const GM = Object.freeze({ id: 'gm', isGM: true });
const OWNER = Object.freeze({ id: 'owner', isGM: false });
const OBSERVER = Object.freeze({ id: 'observer', isGM: false });

/** A world actor whose `update` applies dotted paths and replaces arrays, as Foundry does. */
function makeActor({ lists, owners = ['owner'] } = {}) {
  const writes = [];
  const actor = {
    flags: {},
    writes,
    getFlag: (scope, key) => {
      let node = actor.flags[scope];
      for (const segment of key.split('.')) node = node?.[segment];
      return node;
    },
    // Foundry reports OWNER for a GM on every document.
    testUserPermission: (user, level) =>
      level === 'OWNER' && (user.isGM === true || owners.includes(user.id)),
    update: async (record) => {
      writes.push(record);
      for (const [path, value] of Object.entries(record)) {
        const segments = path.split('.');
        let node = actor;
        for (const segment of segments.slice(0, -1)) node = node[segment] ??= {};
        node[segments.at(-1)] = Array.isArray(value) ? [...value] : value;
      }
    },
  };
  if (lists !== undefined) actor.flags = { fabricate: { fabricate: { recipeLists: lists } } };
  return actor;
}

const storedLists = (actor) => actor.flags.fabricate.fabricate.recipeLists;

describe('normalizeRecipeLists', () => {
  it('returns empty lists for anything that is not an object', () => {
    for (const raw of [undefined, null, 'x', 4, []]) {
      assert.deepEqual(normalizeRecipeLists(raw), {
        favourites: [],
        collections: [],
        favouritesSeeded: false,
      });
    }
  });

  it('keeps ordered unique string ids and only a strict true seeded flag', () => {
    const lists = normalizeRecipeLists({
      favourites: ['b', 'a', 'b', '', 7, null, 'c'],
      favouritesSeeded: 'yes',
    });
    assert.deepEqual(lists.favourites, ['b', 'a', 'c']);
    assert.equal(lists.favouritesSeeded, false);
    assert.equal(normalizeRecipeLists({ favouritesSeeded: true }).favouritesSeeded, true);
  });

  it('preserves collection entries with an id, extra fields included, and drops the rest', () => {
    const kept = { id: 'c1', name: 'Camp', recipeIds: ['a'], future: { x: 1 } };
    const { collections } = normalizeRecipeLists({ collections: [kept, { name: 'no id' }, 'x'] });
    assert.deepEqual(collections, [kept]);
  });
});

describe('reading favourites', () => {
  it("offers a non-GM owner's client list after the actor's own until seeded", () => {
    const actor = makeActor({ lists: { favourites: ['a', 'b'] } });
    const ids = readFavouriteRecipeIds(actor, { user: OWNER, clientIds: ['b', 'c'] });
    assert.deepEqual(ids, ['a', 'b', 'c']);
  });

  it('stops offering the client list once seeded', () => {
    const actor = makeActor({ lists: { favourites: ['a'], favouritesSeeded: true } });
    assert.deepEqual(readFavouriteRecipeIds(actor, { user: OWNER, clientIds: ['c'] }), ['a']);
  });

  it('never offers a GM or a non-owner their own client list', () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    assert.deepEqual(readFavouriteRecipeIds(actor, { user: GM, clientIds: ['c'] }), ['a']);
    assert.deepEqual(readFavouriteRecipeIds(actor, { user: OBSERVER, clientIds: ['c'] }), ['a']);
  });

  it('reads an actor with no flag, and no actor, as empty, and never writes', () => {
    const actor = makeActor();
    assert.deepEqual(readFavouriteRecipeIds(actor, { user: OWNER, clientIds: [] }), []);
    assert.deepEqual(readFavouriteRecipeIds(null, { user: OWNER, clientIds: ['c'] }), []);
    assert.equal(actor.writes.length, 0);
  });
});

describe('writing favourites', () => {
  it('lets a GM or an owner edit and a non-owner not', () => {
    const actor = makeActor();
    assert.equal(canEditRecipeLists(actor, GM), true);
    assert.equal(canEditRecipeLists(actor, OWNER), true);
    assert.equal(canEditRecipeLists(actor, OBSERVER), false);
    assert.equal(canEditRecipeLists(null, GM), false);
  });

  it("writes the owner's combined list with the change and marks it seeded", async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    const next = await setFavouriteRecipe(actor, {
      user: OWNER,
      clientIds: ['c'],
      recipeId: 'd',
      favourite: true,
    });
    assert.deepEqual(next, ['a', 'c', 'd']);
    assert.deepEqual(storedLists(actor).favourites, ['a', 'c', 'd']);
    assert.equal(storedLists(actor).favouritesSeeded, true);
  });

  it('applies a removal to the combined list, so a client-only id can be unstarred', async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    const next = await setFavouriteRecipe(actor, {
      user: OWNER,
      clientIds: ['c'],
      recipeId: 'c',
      favourite: false,
    });
    assert.deepEqual(next, ['a']);
    assert.equal(storedLists(actor).favouritesSeeded, true);
  });

  it('toggles when no wanted state is given', async () => {
    const actor = makeActor({ lists: { favourites: ['a'], favouritesSeeded: true } });
    const args = { user: OWNER, clientIds: [], recipeId: 'a' };
    assert.deepEqual(await setFavouriteRecipe(actor, args), []);
    assert.deepEqual(await setFavouriteRecipe(actor, args), ['a']);
  });

  it('leaves the seeded flag and the client list alone for a GM', async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    const next = await setFavouriteRecipe(actor, {
      user: GM,
      clientIds: ['c'],
      recipeId: 'b',
      favourite: true,
    });
    assert.deepEqual(next, ['a', 'b']);
    assert.equal(storedLists(actor).favouritesSeeded, undefined);
    assert.ok(!Object.hasOwn(actor.writes[0], `${FLAG}.favouritesSeeded`));
  });

  it('refuses a non-owner, and a missing actor, without writing', async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    const args = { user: OBSERVER, clientIds: [], recipeId: 'b', favourite: true };
    assert.equal(await setFavouriteRecipe(actor, args), null);
    assert.equal(await setFavouriteRecipe(null, { ...args, user: GM }), null);
    assert.equal(actor.writes.length, 0);
  });

  it('starts from the raw stored list, so a hidden recipe is never lost', async () => {
    const actor = makeActor({ lists: { favourites: ['hidden', 'a'], favouritesSeeded: true } });
    const next = await setFavouriteRecipe(actor, {
      user: OWNER,
      clientIds: [],
      recipeId: 'b',
      favourite: true,
    });
    assert.deepEqual(next, ['hidden', 'a', 'b']);
  });

  it('writes only the favourites array and leaves collections and other keys untouched', async () => {
    const collection = { id: 'c1', name: 'Camp', recipeIds: ['a'], future: true };
    const actor = makeActor({
      lists: { favourites: ['a'], favouritesSeeded: true, collections: [collection] },
    });
    await setFavouriteRecipe(actor, { user: OWNER, clientIds: [], recipeId: 'b', favourite: true });
    assert.deepEqual(Object.keys(actor.writes[0]), [`${FLAG}.favourites`]);
    assert.deepEqual(storedLists(actor).collections, [collection]);
  });

  it('re-reads the flag at write time, so the last write wins per array', async () => {
    const actor = makeActor({ lists: { favourites: ['a'], favouritesSeeded: true } });
    const args = { user: OWNER, clientIds: [] };
    const first = setFavouriteRecipe(actor, { ...args, recipeId: 'b', favourite: true });
    await first;
    actor.flags.fabricate.fabricate.recipeLists.favourites = ['a', 'b', 'remote'];
    const next = await setFavouriteRecipe(actor, { ...args, recipeId: 'c', favourite: true });
    assert.deepEqual(next, ['a', 'b', 'remote', 'c']);
  });

  it('writes nothing when the wanted state already holds, except an unseeded owner first change', async () => {
    const seeded = makeActor({ lists: { favourites: ['a'], favouritesSeeded: true } });
    const same = { user: OWNER, clientIds: [] };
    assert.deepEqual(
      await setFavouriteRecipe(seeded, { ...same, recipeId: 'a', favourite: true }),
      ['a']
    );
    assert.deepEqual(
      await setFavouriteRecipe(seeded, { ...same, recipeId: 'x', favourite: false }),
      ['a']
    );
    assert.equal(seeded.writes.length, 0);
    const gm = makeActor({ lists: { favourites: ['a'] } });
    await setFavouriteRecipe(gm, { user: GM, clientIds: [], recipeId: 'a', favourite: true });
    assert.equal(gm.writes.length, 0);
    const unseeded = makeActor({ lists: { favourites: ['a'] } });
    await setFavouriteRecipe(unseeded, { ...same, recipeId: 'a', favourite: true });
    assert.equal(unseeded.writes.length, 1);
    assert.equal(storedLists(unseeded).favouritesSeeded, true);
  });

  it('writes nothing for an empty recipe id', async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    for (const recipeId of ['', undefined, null]) {
      assert.equal(await setFavouriteRecipe(actor, { user: GM, clientIds: [], recipeId }), null);
    }
    assert.equal(actor.writes.length, 0);
  });

  it('keeps an id a GM removed visible to an owner who has not changed anything, through their client list', async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    await setFavouriteRecipe(actor, {
      user: GM,
      clientIds: ['a'],
      recipeId: 'a',
      favourite: false,
    });
    assert.deepEqual(storedLists(actor).favourites, []);
    assert.deepEqual(readFavouriteRecipeIds(actor, { user: OWNER, clientIds: ['a'] }), ['a']);
  });

  it("stops offering a second owner's client list once any owner has seeded", async () => {
    const actor = makeActor({ lists: { favourites: [] }, owners: ['owner', 'other'] });
    await setFavouriteRecipe(actor, { user: OWNER, clientIds: [], recipeId: 'a', favourite: true });
    const other = { id: 'other', isGM: false };
    assert.deepEqual(readFavouriteRecipeIds(actor, { user: other, clientIds: ['z'] }), ['a']);
  });

  it('carries client ids it cannot resolve into the raw list', async () => {
    const actor = makeActor({ lists: { favourites: [] } });
    const next = await setFavouriteRecipe(actor, {
      user: OWNER,
      clientIds: ['ghost'],
      recipeId: 'a',
      favourite: true,
    });
    assert.deepEqual(next, ['ghost', 'a']);
    assert.deepEqual(storedLists(actor).favourites, ['ghost', 'a']);
  });
});

describe('writeFavouriteRecipes', () => {
  it('replaces the favourites with the list it is given, in that order', async () => {
    const actor = makeActor({ lists: { favourites: ['a', 'b', 'c'], favouritesSeeded: true } });
    const next = await writeFavouriteRecipes(actor, {
      user: OWNER,
      recipeIds: ['c', 'a', 'a', 'b', '', 7],
    });
    assert.deepEqual(next, ['c', 'a', 'b']);
    assert.deepEqual(storedLists(actor).favourites, ['c', 'a', 'b']);
  });

  it('marks an owner seeded, and leaves a GM alone', async () => {
    const owned = makeActor({ lists: { favourites: ['a'] } });
    await writeFavouriteRecipes(owned, { user: OWNER, recipeIds: ['b', 'a'] });
    assert.equal(storedLists(owned).favouritesSeeded, true);
    const gmActor = makeActor({ lists: { favourites: ['a'] } });
    await writeFavouriteRecipes(gmActor, { user: GM, recipeIds: ['b', 'a'] });
    assert.ok(!Object.hasOwn(gmActor.writes[0], `${FLAG}.favouritesSeeded`));
  });

  it('writes nothing for a user who may not edit the character', async () => {
    const actor = makeActor({ lists: { favourites: ['a'] } });
    assert.equal(await writeFavouriteRecipes(actor, { user: OBSERVER, recipeIds: [] }), null);
    assert.equal(actor.writes.length, 0);
  });
});
