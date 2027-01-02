/**
 * A mounted Crafting view over the real crafting store and the real recipe-list writes, for the
 * suites that save recipes to collections. `world` records each write, every notice, and lets a
 * test fail one operation, hold writes until released, or switch the character.
 */
import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import {
  changeCollectionRecipes,
  createCollection,
  deleteCollection,
  orderCollectionRecipes,
  readCollections,
  restoreCollection,
  updateCollection,
} from '../../src/systems/playerRecipeLists.js';

const WRITES = {
  create: createCollection,
  update: updateCollection,
  delete: deleteCollection,
  orderRecipes: orderCollectionRecipes,
  changeRecipes: changeCollectionRecipes,
  restore: restoreCollection,
};

/** The rune modules a mounted Crafting view with collections needs. */
export const COLLECTION_VIEW_RUNE_MODULES = Object.freeze([
  'src/ui/svelte/stores/browseListing.svelte.js',
  'src/ui/svelte/stores/playerResultOrder.svelte.js',
  'src/ui/svelte/stores/favouriteRecipes.svelte.js',
  'src/ui/svelte/stores/recipeCollections.svelte.js',
  'src/ui/svelte/stores/recipeScope.svelte.js',
  'src/ui/svelte/stores/componentPicks.svelte.js',
  'src/ui/svelte/stores/craftingStore.svelte.js',
  'src/ui/svelte/stores/undoNotice.svelte.js',
]);

/** A world actor whose `update` applies dotted paths, as Foundry does. */
export function makeActor(collections) {
  const actor = {
    flags: { fabricate: { fabricate: { recipeLists: { collections } } } },
    getFlag: (scope, key) =>
      key.split('.').reduce((node, part) => node?.[part], actor.flags[scope]),
    testUserPermission: () => true,
    update: async (record) => {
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

export const settle = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 10));
  flushSync();
};

/**
 * Mounts `harness`'s Crafting view over `summaries` and `collections`. `hydrate(id)` answers the
 * details model; `favourites` seeds the favourites.
 */
export async function mountCollectionsWorld(
  harness,
  createCraftingStore,
  {
    summaries,
    collections = [],
    canEdit = true,
    fail = null,
    hydrate = () => null,
    favourites = [],
  }
) {
  const actor = makeActor(structuredClone(collections));
  const world = { actor, notices: [], writes: [], fail, actorId: 'actor-1', hold: null };
  const user = { id: 'owner', isGM: false };
  const services = {
    getSelectedCraftingActorId: () => world.actorId,
    setSelectedCraftingActorId: () => {},
    getCraftingComponentSourceIds: () => [],
    getFavouriteRecipeIds: () => [...favourites],
    canEditFavouriteRecipes: () => canEdit,
    writeFavouriteRecipes: async ({ recipeIds }) => {
      world.writes.push('favourites');
      favourites.splice(0, favourites.length, ...recipeIds);
      return { ok: true };
    },
    getRecipeCollections: () => readCollections(actor),
    writeRecipeCollection: async (operation, input) => {
      world.writes.push(operation);
      await new Promise((done) => setTimeout(done, 0));
      if (world.hold) await world.hold;
      if (world.fail === operation) throw new Error('offline');
      return WRITES[operation](actor, { ...input, user });
    },
    notify: (message) => {
      world.notices.push(message);
    },
    localize: (key) => key,
    listCraftingForActor: async () => ({
      selectedActorId: `Actor.${world.actorId}`,
      summaries,
      total: summaries.length,
      counts: { available: 0, total: summaries.length },
    }),
    hydrateCraftingRecipe: hydrate,
    getWorldTime: () => 100,
    getWorldTimeComponents: () => ({ secondsPerDay: 86_400 }),
  };
  services.crafting = createCraftingStore({ services });
  const target = await harness.mount({ services });
  await settle();
  return { target, store: services.crafting, world, stored: () => readCollections(actor) };
}
