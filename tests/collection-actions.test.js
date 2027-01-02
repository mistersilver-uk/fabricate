/** The collection dialog's verbs never open, leave or restore anything for another character. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCollectionActions } from '../src/ui/svelte/apps/crafting/collectionActions.js';

const KIT = { id: 'kit', name: 'Ruins kit', recipeIds: [] };

/**
 * A crafting store whose writes wait for `release()`, so a test can change the viewed character
 * while one is in flight.
 */
function makeWorld() {
  const world = { actorId: 'A', screen: 'collection:kit', opened: [], left: 0, notices: [] };
  const held = [];
  const pending = (answer) =>
    new Promise((done) => {
      held.push(() => done(answer));
    });
  world.release = async () => {
    while (held.length > 0) held.shift()();
    await new Promise((done) => setTimeout(done, 0));
  };
  world.writes = [];
  const collections = {
    get actorId() {
      return world.actorId;
    },
    list: [],
    create: (fields) => {
      world.writes.push(['create', world.actorId]);
      return pending({ ok: true, collection: { ...KIT, ...fields } });
    },
    update: () => pending({ ok: true }),
    remove: () => {
      world.writes.push(['delete', world.actorId]);
      return pending({ ok: true, collection: KIT, removed: KIT, removedIndex: 0 });
    },
    restore: () => {
      world.writes.push(['restore', world.actorId]);
      return pending({ ok: true, collection: KIT });
    },
  };
  world.actions = createCollectionActions({
    store: { collections },
    notice: {
      show: (notice) => {
        world.notices.push(notice);
      },
    },
    localize: (key) => key,
    read: { screen: () => world.screen },
    openCollection: (id) => {
      world.opened.push([id, world.actorId]);
    },
    leave: () => {
      world.left += 1;
    },
    focusAfter: null,
  });
  return world;
}

describe('collection verbs across a change of character', () => {
  it('leaves the page and offers Undo when the character stays', async () => {
    const world = makeWorld();
    const removing = world.actions.remove('kit');
    await world.release();
    await removing;
    assert.equal(world.left, 1);
    assert.equal(world.notices.length, 1);
    const undoing = world.notices[0].undo();
    await world.release();
    await undoing;
    assert.deepEqual(world.opened, [['kit', 'A']]);
  });

  it('neither leaves nor offers Undo once another character is viewed', async () => {
    const world = makeWorld();
    const removing = world.actions.remove('kit');
    world.actorId = 'B';
    world.screen = 'workshop';
    await world.release();
    await removing;
    assert.equal(world.left, 0);
    assert.equal(world.notices.length, 0);
  });

  it('restores nothing when Undo is pressed for another character', async () => {
    const world = makeWorld();
    const removing = world.actions.remove('kit');
    await world.release();
    await removing;
    world.actorId = 'B';
    await world.notices[0].undo();
    assert.deepEqual(
      world.writes.map(([operation]) => operation),
      ['delete']
    );
    assert.deepEqual(world.opened, []);
  });

  it('opens nothing when the character changes while Undo restores', async () => {
    const world = makeWorld();
    const removing = world.actions.remove('kit');
    await world.release();
    await removing;
    const undoing = world.notices[0].undo();
    world.actorId = 'B';
    await world.release();
    await undoing;
    assert.deepEqual(world.writes.at(-1), ['restore', 'A']);
    assert.deepEqual(world.opened, []);
  });

  it('opens a new collection only for the character it was made for', async () => {
    const world = makeWorld();
    const kept = world.actions.save(null, { name: 'Camp' });
    await world.release();
    await kept;
    assert.deepEqual(world.opened, [['kit', 'A']]);
    const moved = world.actions.save(null, { name: 'Trail' });
    world.actorId = 'B';
    await world.release();
    await moved;
    assert.equal(world.opened.length, 1);
  });
});
