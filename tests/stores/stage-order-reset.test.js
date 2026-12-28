/**
 * The player's stage order as a craft reads it: a reset writes no preference at once, a craft
 * pressed while an order write is still landing waits for it, so the engine reads the order just
 * set, and a refused write crafts nothing. The seams are a fake user setting that the late write
 * updates only when it lands, and a `craftRecipe` that reads that setting when it is called, as
 * the engine does at resolve.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

const KEY = 'recipe:r1';
const STAGES = [
  { id: 's1', name: 'Rough', difficulty: 2, threshold: 2 },
  { id: 's2', name: 'Fine', difficulty: 3, threshold: 5 },
  { id: 's3', name: 'Master', difficulty: 4, threshold: 9 },
];
const RECIPE = {
  id: 'r1',
  name: 'Blade',
  ingredientSets: [{ id: 'r1-set', craftability: {} }],
  defaultSetId: 'r1-set',
  progressiveStages: STAGES,
  allowPlayerResultReorder: true,
};
const REVERT = 'reverted';

/**
 * Services over one fake setting. Each write is held until `land()` lets it through, or refused
 * when `refuse` is set; `crafted` records the order the setting held when each craft resolved.
 */
function orderWorld({ stored = {}, refuse = false } = {}) {
  const setting = { ...stored };
  const held = [];
  const writes = [];
  const crafted = [];
  const services = {
    listCraftingForActor: async () => ({ summaries: [RECIPE] }),
    hydrateCraftingRecipe: ({ recipeId }) => (recipeId === 'r1' ? RECIPE : null),
    craftRecipe: async () => {
      crafted.push(setting[KEY] ?? null);
      return { success: true, results: [] };
    },
    notify: () => {},
    craftErrorMessage: () => 'failed',
    localize: (key) => key,
    evaluateSelectedSet: () => null,
    getRecipeManager: () => null,
    getCraftingSourceActors: () => [],
    getSelectedCraftingActorId: () => 'actor-1',
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [],
    toggleFavouriteRecipe: () => [],
    getProgressiveResultOrder: () => ({ ...setting }),
    setProgressiveResultOrder: (key, ids) => {
      writes.push([key, [...ids]]);
      return new Promise((done, fail) => {
        held.push(() => {
          if (refuse) return fail(new Error('refused'));
          setting[key] = [...ids];
          return done({});
        });
      });
    },
    progressiveOrderRevertMessage: () => REVERT,
  };
  const land = () => {
    const releases = [...held];
    held.length = 0;
    for (const release of releases) release();
  };
  return { services, setting, writes, crafted, land };
}

const tick = () => new Promise((done) => setTimeout(done, 0));

describe("a craft and the player's stage order", () => {
  let compiler;
  let createCraftingStore;
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-stage-order-reset-');
    ({ createCraftingStore } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/craftingStore.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  async function storeOver(world) {
    const store = createCraftingStore({ services: world.services });
    await store.load();
    store.select('r1');
    flushSync();
    return store;
  }

  it('writes no preference at once on a reset, with no debounce to wait out', async () => {
    const world = orderWorld({ stored: { [KEY]: ['s3', 's1', 's2'] } });
    const store = await storeOver(world);
    assert.equal(store.stageOrder.isCustom, true, 'the stored order is the player’s');
    void store.stageOrder.reset('announced');
    assert.deepEqual(world.writes, [[KEY, []]], 'written in the same turn as the press');
    flushSync();
    assert.deepEqual(
      store.orderedProgressiveStages.map((stage) => stage.id),
      ['s1', 's2', 's3']
    );
    assert.equal(store.stageOrder.isCustom, false);
    assert.equal(store.orderAnnouncement, 'announced', 'the list speaks the reset');
    world.land();
  });

  it('crafts on the reset order when Craft is pressed while its write is still landing', async () => {
    const world = orderWorld({ stored: { [KEY]: ['s3', 's1', 's2'] } });
    const store = await storeOver(world);
    void store.stageOrder.reset('announced');
    const crafting = store.craft(RECIPE);
    await tick();
    assert.deepEqual(world.crafted, [], 'the craft waits for the write');
    world.land();
    await crafting;
    assert.deepEqual(world.crafted, [[]], "the engine read no preference: the GM's order");
  });

  it('crafts on a moved order when Craft is pressed inside the debounce', async () => {
    const world = orderWorld();
    const store = await storeOver(world);
    store.reorderProgressiveStage(2, 0);
    const crafting = store.craft(RECIPE);
    await tick();
    assert.deepEqual(world.writes, [[KEY, ['s3', 's1', 's2']]], 'the craft committed the move');
    assert.deepEqual(world.crafted, []);
    world.land();
    await crafting;
    assert.deepEqual(world.crafted, [['s3', 's1', 's2']]);
  });

  it('crafts nothing when the pending write is refused, which is reverted and announced', async () => {
    const world = orderWorld({ refuse: true });
    const store = await storeOver(world);
    store.reorderProgressiveStage(2, 0);
    const crafting = store.craft(RECIPE);
    await tick();
    world.land();
    assert.equal(await crafting, null);
    assert.deepEqual(world.crafted, [], 'no craft started');
    flushSync();
    assert.equal(store.orderAnnouncement, REVERT);
    assert.equal(store.craftInFlight, false);
  });
});
