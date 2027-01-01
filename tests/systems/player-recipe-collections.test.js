import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  changeCollectionRecipes,
  createCollection,
  deleteCollection,
  orderCollectionRecipes,
  readCollections,
  reorderCollections,
  restoreCollection,
  updateCollection,
} from '../../src/systems/playerRecipeLists.js';
import { MANAGER_COLOR_TOKEN_KEYS } from '../../src/ui/svelte/util/managerColorTokens.js';

const FLAG = 'flags.fabricate.fabricate.recipeLists';
const GM = Object.freeze({ id: 'gm', isGM: true });
const OWNER = Object.freeze({ id: 'owner', isGM: false });
const OBSERVER = Object.freeze({ id: 'observer', isGM: false });

/** A world actor whose `update` applies dotted paths and replaces arrays, as Foundry does. */
function makeActor(lists, owners = ['owner']) {
  const actor = {
    flags: lists === undefined ? {} : { fabricate: { fabricate: { recipeLists: lists } } },
    writes: [],
    getFlag: (scope, key) => {
      let node = actor.flags[scope];
      for (const segment of key.split('.')) node = node?.[segment];
      return node;
    },
    testUserPermission: (user, level) =>
      level === 'OWNER' && (user?.isGM === true || owners.includes(user?.id)),
    update: async (record) => {
      actor.writes.push(record);
      for (const [path, value] of Object.entries(record)) {
        const segments = path.split('.');
        let node = actor;
        for (const segment of segments.slice(0, -1)) node = node[segment] ??= {};
        node[segments.at(-1)] = structuredClone(value);
      }
    },
  };
  return actor;
}

const stored = (actor) => actor.flags.fabricate.fabricate.recipeLists;
const names = (result) => result.collections.map((entry) => entry.name);
const entry = (id, name, extra = {}) => ({ id, name, recipeIds: [], ...extra });

describe('reading collections', () => {
  it('returns safe display copies and drops entries without a string id', () => {
    const actor = makeActor({
      collections: [
        {
          id: 'c1',
          name: `  ${'x'.repeat(60)} `,
          note: 'n'.repeat(120),
          icon: 'bogus',
          colour: 'nope',
        },
        { name: 'no id' },
        'junk',
        { id: 'c1', name: 'duplicate' },
        {
          id: 'c2',
          recipeIds: ['a', 'a', 7, 'b'],
          icon: 'fa-solid fa-anvil',
          colour: '--fab-tag-rose',
        },
      ],
    });
    const [first, second, ...rest] = readCollections(actor);
    assert.equal(rest.length, 0);
    assert.equal(first.name.length, 40);
    assert.equal(first.note.length, 90);
    assert.ok(first.icon.includes('bookmark'));
    assert.ok(MANAGER_COLOR_TOKEN_KEYS.includes(first.colour));
    assert.deepEqual(second.recipeIds, ['a', 'b']);
    assert.equal(second.colour, 'rose');
    assert.ok(second.icon.includes('anvil'));
    assert.deepEqual(readCollections(null), []);
    assert.deepEqual(readCollections(makeActor('garbage')), []);
  });
});

describe('creating collections', () => {
  it('returns the new collection with a generated id and cycles the colour by count', async () => {
    const actor = makeActor({ favourites: ['f'] });
    const first = await createCollection(actor, {
      user: OWNER,
      name: ' Camp ',
      recipeIds: ['a', 'a', 'b'],
    });
    assert.equal(first.ok, true);
    assert.equal(first.collection.name, 'Camp');
    assert.ok(first.collection.id);
    assert.deepEqual(first.collection.recipeIds, ['a', 'b']);
    assert.equal(first.collection.colour, MANAGER_COLOR_TOKEN_KEYS[0]);
    const second = await createCollection(actor, { user: OWNER, name: 'Forge' });
    assert.equal(second.collection.colour, MANAGER_COLOR_TOKEN_KEYS[1]);
    assert.notEqual(second.collection.id, first.collection.id);
    assert.deepEqual(names(second), ['Camp', 'Forge']);
    assert.deepEqual(Object.keys(actor.writes[0]), [`${FLAG}.collections`]);
    assert.deepEqual(stored(actor).favourites, ['f']);
  });

  it('refuses an empty name and a duplicate name, ignoring case and space, with distinct reasons', async () => {
    const actor = makeActor({ collections: [entry('c1', 'Camp')] });
    const empty = await createCollection(actor, { user: OWNER, name: ' '.repeat(3) });
    const duplicate = await createCollection(actor, { user: OWNER, name: ' cAMP ' });
    assert.deepEqual([empty.ok, empty.reason], [false, 'emptyName']);
    assert.deepEqual([duplicate.ok, duplicate.reason], [false, 'duplicateName']);
    assert.equal(actor.writes.length, 0);
  });
});

describe('editing collections', () => {
  it('patches the named fields, keeps unknown fields and refuses a taken name', async () => {
    const actor = makeActor({
      collections: [entry('c1', 'Camp', { future: { x: 1 }, note: 'keep' }), entry('c2', 'Forge')],
    });
    const done = await updateCollection(actor, {
      user: OWNER,
      id: 'c1',
      patch: { name: 'Hearth', colour: 'aqua' },
    });
    assert.equal(done.collection.name, 'Hearth');
    assert.equal(stored(actor).collections[0].future.x, 1);
    assert.equal(stored(actor).collections[0].note, 'keep');
    const taken = await updateCollection(actor, {
      user: OWNER,
      id: 'c1',
      patch: { name: 'forge' },
    });
    assert.equal(taken.reason, 'duplicateName');
    const blank = await updateCollection(actor, { user: OWNER, id: 'c1', patch: { name: ' ' } });
    assert.equal(blank.reason, 'emptyName');
    assert.equal(actor.writes.length, 1);
  });

  it('allows a collection to keep its own name in another case', async () => {
    const actor = makeActor({ collections: [entry('c1', 'Camp')] });
    const done = await updateCollection(actor, { user: OWNER, id: 'c1', patch: { name: 'CAMP' } });
    assert.equal(done.ok, true);
    assert.equal(done.collection.name, 'CAMP');
  });

  it('writes nothing for an unchanged patch or an unknown id', async () => {
    const actor = makeActor({
      collections: [entry('c1', 'Camp', { note: '', icon: 'fas fa-bookmark', colour: 'sage' })],
    });
    const same = await updateCollection(actor, {
      user: OWNER,
      id: 'c1',
      patch: { name: 'Camp', note: '' },
    });
    assert.deepEqual([same.ok, same.changed], [true, false]);
    const missing = await updateCollection(actor, { user: OWNER, id: 'zz', patch: { name: 'X' } });
    assert.deepEqual([missing.ok, missing.reason], [false, 'notFound']);
    assert.equal(actor.writes.length, 0);
  });
});

describe('recipe order', () => {
  it('orders the recipes, and adds and removes several at once', async () => {
    const actor = makeActor({ collections: [entry('c1', 'Camp', { recipeIds: ['a', 'b'] })] });
    const set = await orderCollectionRecipes(actor, {
      user: OWNER,
      id: 'c1',
      recipeIds: ['b', 'a', 'b', 'c'],
    });
    assert.deepEqual(set.collection.recipeIds, ['b', 'a', 'c']);
    const changed = await changeCollectionRecipes(actor, {
      user: OWNER,
      id: 'c1',
      add: ['d', 'a', 'e'],
      remove: ['b', 'zzz'],
    });
    assert.deepEqual(changed.collection.recipeIds, ['a', 'c', 'd', 'e']);
    const writes = actor.writes.length;
    const noop = await changeCollectionRecipes(actor, {
      user: OWNER,
      id: 'c1',
      add: ['a'],
      remove: ['zzz'],
    });
    assert.equal(noop.changed, false);
    assert.equal(
      (
        await orderCollectionRecipes(actor, {
          user: OWNER,
          id: 'c1',
          recipeIds: ['a', 'c', 'd', 'e'],
        })
      ).changed,
      false
    );
    assert.equal(actor.writes.length, writes);
  });

  it('keeps a recipe the new order does not name, after the ones it does', async () => {
    const actor = makeActor({
      collections: [entry('c1', 'Camp', { recipeIds: ['hidden', 'a', 'b'] })],
    });
    await orderCollectionRecipes(actor, { user: OWNER, id: 'c1', recipeIds: ['b', 'a'] });
    assert.deepEqual(stored(actor).collections[0].recipeIds, ['b', 'a', 'hidden']);
  });

  it('hands back a copy of a deleted collection, apart from the stored one', async () => {
    const original = entry('c1', 'Camp', { recipeIds: ['a'] });
    const actor = makeActor({ collections: [original] });
    const { removed } = await deleteCollection(actor, { user: OWNER, id: 'c1' });
    removed.recipeIds.push('b');
    assert.deepEqual(original.recipeIds, ['a']);
  });

  it('creates beside stored entries it cannot use, and keeps them', async () => {
    const unusable = [null, 'text', { name: 'Camp' }, { id: 'c9', name: 7 }];
    const actor = makeActor({ collections: unusable });
    const made = await createCollection(actor, { user: OWNER, name: 'Camp' });
    assert.equal(made.ok, true);
    assert.deepEqual(stored(actor).collections.slice(0, 4), unusable);
  });

  it('starts from the raw list, so an unresolved id and unknown fields survive', async () => {
    const actor = makeActor({
      collections: [entry('c1', 'Camp', { recipeIds: ['hidden', 'a'], future: 1 })],
    });
    await changeCollectionRecipes(actor, { user: OWNER, id: 'c1', add: ['b'] });
    assert.deepEqual(stored(actor).collections[0].recipeIds, ['hidden', 'a', 'b']);
    assert.equal(stored(actor).collections[0].future, 1);
  });
});

describe('deleting, reordering and restoring', () => {
  const three = () =>
    makeActor({
      collections: [entry('c1', 'One'), entry('c2', 'Two', { future: 5 }), entry('c3', 'Three')],
    });

  it('reorders the named collections first and keeps the rest in order', async () => {
    const actor = three();
    const done = await reorderCollections(actor, { user: OWNER, ids: ['c3', 'nope', 'c1'] });
    assert.deepEqual(names(done), ['Three', 'One', 'Two']);
    const writes = actor.writes.length;
    assert.equal(
      (await reorderCollections(actor, { user: OWNER, ids: ['c3', 'c1', 'c2'] })).changed,
      false
    );
    assert.equal(actor.writes.length, writes);
  });

  it('restores a deleted collection at its old position with the same id', async () => {
    const actor = three();
    const removed = await deleteCollection(actor, { user: OWNER, id: 'c2' });
    assert.deepEqual(names(removed), ['One', 'Three']);
    assert.equal(removed.removedIndex, 1);
    const back = await restoreCollection(actor, {
      user: OWNER,
      collection: removed.removed,
      index: removed.removedIndex,
    });
    assert.deepEqual(
      back.collections.map((item) => item.id),
      ['c1', 'c2', 'c3']
    );
    assert.equal(stored(actor).collections[1].future, 5);
    const again = await restoreCollection(actor, {
      user: OWNER,
      collection: removed.removed,
      index: 0,
    });
    assert.equal(again.changed, false);
  });

  it('restores under a name another collection took meanwhile, and never over a present id', async () => {
    const actor = three();
    const removed = await deleteCollection(actor, { user: OWNER, id: 'c2' });
    await createCollection(actor, { user: OWNER, name: 'Two' });
    const back = await restoreCollection(actor, {
      user: OWNER,
      collection: removed.removed,
      index: 1,
    });
    assert.equal(back.ok, true);
    assert.equal(back.collections.filter((item) => item.name === 'Two').length, 2);
    assert.equal(back.collections[1].id, 'c2');
    const fresh = await deleteCollection(actor, { user: OWNER, id: 'zz' });
    assert.equal(fresh.reason, 'notFound');
  });
});

describe('every collection write', () => {
  it('refuses a non-owner, a missing actor and a bad user with null and no write', async () => {
    const actor = makeActor({ collections: [entry('c1', 'Camp')] });
    for (const user of [OBSERVER, undefined]) {
      assert.equal(await createCollection(actor, { user, name: 'X' }), null);
      assert.equal(await deleteCollection(actor, { user, id: 'c1' }), null);
    }
    assert.equal(await createCollection(null, { user: GM, name: 'X' }), null);
    assert.equal(actor.writes.length, 0);
  });

  it('lets a GM write, and leaves favourites and the seeded flag alone', async () => {
    const actor = makeActor({ favourites: ['f'], favouritesSeeded: false, extra: 1 });
    await createCollection(actor, { user: GM, name: 'Camp' });
    assert.deepEqual(Object.keys(actor.writes[0]), [`${FLAG}.collections`]);
    assert.deepEqual(stored(actor).favourites, ['f']);
    assert.equal(stored(actor).favouritesSeeded, false);
    assert.equal(stored(actor).extra, 1);
  });

  it('keeps unusable stored entries and survives a malformed flag', async () => {
    const odd = { name: 'no id' };
    const actor = makeActor({ collections: [odd, 'junk', entry('c1', 'Camp')] });
    await deleteCollection(actor, { user: OWNER, id: 'c1' });
    assert.deepEqual(stored(actor).collections, [odd, 'junk']);
    const broken = makeActor({ collections: 'oops' });
    const made = await createCollection(broken, { user: OWNER, name: 'Camp' });
    assert.deepEqual(names(made), ['Camp']);
    const none = makeActor(undefined);
    assert.equal((await createCollection(none, { user: OWNER, name: 'Camp' })).ok, true);
  });

  it('lets two writes in a row see each other', async () => {
    const actor = makeActor({});
    const a = await createCollection(actor, { user: OWNER, name: 'One' });
    await createCollection(actor, { user: OWNER, name: 'Two' });
    await changeCollectionRecipes(actor, { user: OWNER, id: a.collection.id, add: ['r1'] });
    const last = await updateCollection(actor, {
      user: OWNER,
      id: a.collection.id,
      patch: { note: 'hi' },
    });
    assert.deepEqual(names(last), ['One', 'Two']);
    assert.deepEqual(last.collection.recipeIds, ['r1']);
    assert.equal(last.collection.note, 'hi');
  });
});
