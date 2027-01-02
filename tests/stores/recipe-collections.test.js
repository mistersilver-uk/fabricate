/** The crafting store's collections: one write at a time, shown at once, and true to what is stored. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

const NOT_SAVED = 'FABRICATE.App.Crafting.Collections.NotSaved';

/** A server holding one character's collections; `answer` scripts each write's reply. */
function makeWorld({ editable = true } = {}) {
  const world = {
    stored: [{ id: 'kit', name: 'Kit', recipeIds: ['a', 'b', 'c'] }],
    open: 0,
    most: 0,
    calls: [],
    notices: [],
    answer: null,
  };
  world.services = {
    getRecipeCollections: () => structuredClone(world.stored),
    canEditFavouriteRecipes: () => editable,
    localize: (key) => key,
    notify: (message) => {
      world.notices.push(message);
    },
    writeRecipeCollection: async (operation, input, options) => {
      world.calls.push({ operation, input, options });
      world.open += 1;
      world.most = Math.max(world.most, world.open);
      await new Promise((done) => setTimeout(done, 1));
      world.open -= 1;
      const scripted = world.answer?.(operation);
      if (scripted !== undefined) return scripted;
      const kit = world.stored[0];
      if (operation === 'changeRecipes') {
        const gone = new Set(input.remove);
        kit.recipeIds = [...new Set([...kit.recipeIds, ...(input.add ?? [])])].filter(
          (id) => !gone.has(id)
        );
      }
      if (operation === 'orderRecipes') kit.recipeIds = [...input.recipeIds];
      return { ok: true, reason: null, collection: kit, collections: world.stored };
    },
  };
  return world;
}

describe('recipe collections of the viewed character', () => {
  let compiler;
  let create;
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-recipe-collections-');
    ({ createRecipeCollections: create } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/recipeCollections.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  const build = (world) => {
    const collections = create({ services: world.services, currentActorId: () => 'A' });
    collections.read();
    return collections;
  };
  const idsOf = (collections) => collections.list[0].recipeIds;

  it('shows a change at once and sends the writes one at a time, in the order made', async () => {
    const world = makeWorld();
    const collections = build(world);
    const first = collections.changeRecipes('kit', { add: ['d'] });
    const second = collections.move('kit', 'd', ['a', 'b', 'c', 'd'], -1);
    assert.deepEqual(idsOf(collections), ['a', 'b', 'd', 'c']);
    await Promise.all([first, second]);
    assert.equal(world.most, 1, 'never two writes at once');
    assert.deepEqual(
      world.calls.map((call) => call.operation),
      ['changeRecipes', 'orderRecipes']
    );
    assert.deepEqual(idsOf(collections), ['a', 'b', 'd', 'c']);
    assert.equal(world.calls[0].options.actorId, 'A');
  });

  it('puts the stored list back and says so when a write is refused', async () => {
    const world = makeWorld();
    world.answer = () => null;
    const collections = build(world);
    const outcome = await collections.changeRecipes('kit', { remove: ['a'] });
    assert.equal(outcome.reason, 'refused');
    assert.deepEqual(idsOf(collections), ['a', 'b', 'c']);
    assert.deepEqual(world.notices, [NOT_SAVED]);
  });

  it('puts the stored list back and says so when a write fails', async () => {
    const world = makeWorld();
    world.answer = () => {
      throw new Error('offline');
    };
    const collections = build(world);
    const outcome = await collections.move('kit', 'a', ['a', 'b', 'c'], 1);
    assert.equal(outcome.reason, 'failed');
    assert.deepEqual(idsOf(collections), ['a', 'b', 'c']);
    assert.deepEqual(world.notices, [NOT_SAVED]);
  });

  it('answers a dialog write with its reason and announces nothing itself', async () => {
    const world = makeWorld();
    world.answer = () => ({ ok: false, reason: 'duplicateName', collections: world.stored });
    const collections = build(world);
    const outcome = await collections.create({ name: 'Kit' });
    assert.equal(outcome.reason, 'duplicateName');
    assert.deepEqual(world.notices, []);
  });

  it('sends nothing for a user who may not edit the character', async () => {
    const world = makeWorld({ editable: false });
    const collections = build(world);
    assert.equal(collections.canEdit, false);
    const outcome = await collections.changeRecipes('kit', { add: ['d'] });
    assert.equal(outcome.ok, false);
    assert.equal(world.calls.length, 0);
    assert.deepEqual(idsOf(collections), ['a', 'b', 'c']);
  });
});
