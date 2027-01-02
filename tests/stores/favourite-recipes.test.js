import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';

const keyed = createKeyedI18n({ fillSlots: true });
const NOT_SAVED = 'FABRICATE.App.Crafting.Browser.FavouriteNotSaved';

/** A server keeping one list per character, with a scripted answer per write. */
function makeWorld({ lists = { A: [], B: [] }, selected = 'A', editable = () => true } = {}) {
  const world = {
    server: structuredClone(lists),
    selected,
    notices: [],
    calls: [],
    script: [],
  };
  world.services = {
    getFavouriteRecipeIds: (actorId) => [...world.server[actorId]],
    canEditFavouriteRecipes: editable,
    notify: (message) => {
      world.notices.push(message);
    },
    localize: (key) => keyed.format(key),
    writeFavouriteRecipes: (ids, options) => {
      world.calls.push({ replace: [...ids], ...options });
      world.server[options.actorId] = [...ids];
      return Promise.resolve([...ids]);
    },
    toggleFavouriteRecipe: (id, options) => {
      world.calls.push({ id, ...options });
      const step = world.script.shift() ?? {};
      if (step.throws) throw new Error('sync');
      const apply = () => {
        const list = world.server[options.actorId];
        world.server[options.actorId] = options.favourite
          ? [...list, id]
          : list.filter((entry) => entry !== id);
        return step.answer ?? [...world.server[options.actorId]];
      };
      if (step.rejects) return Promise.reject(new Error('async'));
      if (step.gate) return step.gate.then(apply);
      return Promise.resolve().then(apply);
    },
  };
  world.currentActorId = () => world.selected;
  return world;
}

function gate() {
  let open;
  const promise = new Promise((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

describe('favourite recipes of the viewed character', () => {
  let compiler;
  let create;
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-favourite-recipes-');
    ({ createFavouriteRecipes: create } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/favouriteRecipes.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  const build = (world) => {
    const favourites = create({ services: world.services, currentActorId: world.currentActorId });
    favourites.read();
    return favourites;
  };

  it('keeps pending writes per character across a switch and a return', async () => {
    const world = makeWorld({ lists: { A: ['a0'], B: ['b0'] } });
    const favourites = build(world);
    const open = gate();
    world.script.push({ gate: open.promise });
    const pending = favourites.toggle('a1');
    assert.deepEqual(favourites.ids, ['a0', 'a1']);

    world.selected = 'B';
    favourites.read();
    assert.deepEqual(favourites.ids, ['b0'], "B's list shows at once");

    world.selected = 'A';
    favourites.read();
    assert.deepEqual(favourites.ids, ['a0', 'a1'], "A's optimistic list returns");

    world.selected = 'B';
    favourites.read();
    open.open();
    await pending;
    assert.deepEqual(favourites.ids, ['b0'], "A's result never lands on B");
    world.selected = 'A';
    favourites.read();
    assert.deepEqual(favourites.ids, world.server.A);
  });

  for (const [name, step] of [
    ['throws synchronously', { throws: true }],
    ['rejects', { rejects: true }],
  ]) {
    it(`survives a service that ${name}, and the next toggle still writes`, async () => {
      const world = makeWorld({ lists: { A: ['a0'], B: [] } });
      const favourites = build(world);
      world.script.push(step);
      await favourites.toggle('a1');
      assert.deepEqual(world.notices, [keyed.format(NOT_SAVED)]);
      assert.deepEqual(favourites.ids, world.server.A);
      await favourites.toggle('a2');
      assert.equal(world.calls.length, 2);
      assert.deepEqual(world.notices.length, 1);
      assert.deepEqual(favourites.ids, world.server.A);
      assert.ok(favourites.ids.includes('a2'));
    });
  }

  it('ends equal to the server when the first of two writes answers a stale list', async () => {
    const world = makeWorld();
    const favourites = build(world);
    world.script.push({ answer: ['stale'] });
    await Promise.all([favourites.toggle('a1'), favourites.toggle('a2')]);
    assert.deepEqual(favourites.ids, world.server.A);
    assert.deepEqual(favourites.ids, ['a1', 'a2']);
  });

  it('ignores a remote change while writes are pending and shows it once they settle', async () => {
    const world = makeWorld({ lists: { A: ['a0'], B: [] } });
    const favourites = build(world);
    const open = gate();
    world.script.push({ gate: open.promise });
    const pending = favourites.toggle('a1');
    world.server.A = [...world.server.A, 'remote'];
    favourites.read();
    assert.deepEqual(favourites.ids, ['a0', 'a1'], 'the local list holds while pending');
    open.open();
    await pending;
    assert.deepEqual(favourites.ids, world.server.A);
    assert.ok(favourites.ids.includes('remote'));
  });

  it('ends equal to the server after a failure in the middle of three toggles', async () => {
    const world = makeWorld();
    const favourites = build(world);
    world.script.push({}, { rejects: true }, {});
    await Promise.all([favourites.toggle('a1'), favourites.toggle('a2'), favourites.toggle('a3')]);
    assert.deepEqual(favourites.ids, world.server.A);
    assert.deepEqual(world.server.A, ['a1', 'a3']);
    assert.equal(world.notices.length, 1);
  });

  it('writes one change at a time and holds the local list until the last one settles', async () => {
    const world = makeWorld();
    const favourites = build(world);
    const [first, second, third] = [gate(), gate(), gate()];
    world.script.push({ gate: first.promise }, { gate: second.promise }, { gate: third.promise });
    const writes = ['a1', 'a2', 'a3'].map((id) => favourites.toggle(id));
    await Promise.resolve().then(() => {});
    assert.equal(world.calls.length, 1, 'the second write waits for the first');
    first.open();
    await writes[0];
    assert.deepEqual(favourites.ids, ['a1', 'a2', 'a3'], 'two writes are still open');
    second.open();
    await writes[1];
    assert.deepEqual(favourites.ids, ['a1', 'a2', 'a3'], 'one write is still open');
    third.open();
    await writes[2];
    assert.deepEqual(favourites.ids, world.server.A);
  });

  it('changes the character on screen when the selection has moved but not been read', async () => {
    const world = makeWorld();
    const favourites = build(world);
    world.selected = 'B';
    await favourites.toggle('a1');
    assert.equal(world.calls[0].actorId, 'A');
    assert.deepEqual(world.server, { A: ['a1'], B: [] });
  });

  it('shows and saves a rewritten list without repeats', async () => {
    const world = makeWorld();
    const favourites = create({ services: world.services, currentActorId: world.currentActorId });
    const saved = favourites.replace(['a', 'a', 'b']);
    assert.deepEqual(favourites.ids, ['a', 'b'], 'at once');
    await saved;
    assert.deepEqual(world.server.A, ['a', 'b']);
  });

  it('reads an unanswered permission as editable, and a refusal as locked', () => {
    const open = makeWorld();
    delete open.services.canEditFavouriteRecipes;
    assert.equal(
      create({ services: open.services, currentActorId: open.currentActorId }).canEdit,
      true
    );
    const locked = makeWorld({ editable: () => false });
    const favourites = build(locked);
    assert.equal(favourites.canEdit, false);
    favourites.replace(['a', 'b']);
    favourites.move('a', ['a', 'b'], 1);
    assert.deepEqual([locked.calls, favourites.ids], [[], []], 'a locked list cannot be rewritten');
    return favourites.toggle('a1').then(() => assert.equal(locked.calls.length, 0));
  });

  it('moves a recipe one place among the shown ones, saving the whole raw list', async () => {
    const world = makeWorld({ lists: { A: ['a', 'hidden', 'b', 'c'], B: [] } });
    const favourites = build(world);
    const done = favourites.move('c', ['a', 'b', 'c'], -1);
    assert.deepEqual(favourites.ids, ['a', 'hidden', 'c', 'b'], 'shown at once');
    await done;
    assert.deepEqual(world.calls.at(-1).replace, ['a', 'hidden', 'c', 'b']);
    assert.deepEqual(favourites.ids, world.server.A);
  });

  it('writes nothing for a move past either end, and replaces the list for an undo', async () => {
    const world = makeWorld({ lists: { A: ['a', 'b'], B: [] } });
    const favourites = build(world);
    await favourites.move('a', ['a', 'b'], -1);
    await favourites.move('b', ['a', 'b'], 1);
    assert.equal(world.calls.length, 0);
    await favourites.replace(['b', 'a']);
    assert.deepEqual(world.server.A, ['b', 'a']);
  });

  it('queues a move behind a toggle, so the writes land in the order made', async () => {
    const world = makeWorld({ lists: { A: ['a', 'b'], B: [] } });
    const favourites = build(world);
    const open = gate();
    world.script.push({ gate: open.promise });
    const toggled = favourites.toggle('c');
    const moved = favourites.move('c', ['a', 'b', 'c'], -1);
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(world.calls.length, 1, 'the move waits');
    open.open();
    await Promise.all([toggled, moved]);
    assert.deepEqual(world.server.A, ['a', 'c', 'b']);
  });
});
