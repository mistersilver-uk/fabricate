/**
 * The parity seeds' stubbed Foundry world, shared by the seed suites: the real crafting managers
 * over recorded Item, Actor and uuid globals.
 */
import { installFoundryEnv } from './foundryEnv.js';

/**
 * Install the managers and the Item, Actor and uuid globals `seedOtherSystems` reaches. Every create
 * is recorded on `calls` as `{ type, list, options }`; an item keeps its `_id`, and with `reversed`
 * each create answers in reverse order, as Foundry may.
 */
export async function seedWorld({ reversed = false } = {}) {
  installFoundryEnv();
  const { CraftingSystemManager } = await import('../../src/systems/CraftingSystemManager.js');
  const { RecipeManager } = await import('../../src/systems/RecipeManager.js');
  const pair = { calls: [] };
  pair.recipeManager = new RecipeManager({ getCraftingSystemManager: () => pair.systemManager });
  pair.systemManager = new CraftingSystemManager(pair.recipeManager);
  const items = new Map();
  const item = (data) => {
    const uuid = `Item.${data._id ?? `parity${items.size + 1}`}`;
    const made = {
      ...data,
      id: uuid.slice(5),
      uuid,
      documentName: 'Item',
      toObject: () => structuredClone(data),
    };
    items.set(uuid, made);
    return made;
  };
  pair.recorded =
    (type, make = (data) => ({ ...data, id: data._id })) =>
    async (list, options = {}) => {
      pair.calls.push({ type, list, options });
      const made = list.map(make);
      return reversed ? made.toReversed() : made;
    };
  Object.assign(globalThis, {
    Item: { createDocuments: pair.recorded('Item', item) },
    fromUuid: async (uuid) => items.get(uuid) ?? null,
    fromUuidSync: (uuid) => items.get(uuid) ?? null,
  });
  Object.assign(globalThis.game, {
    documentTypes: { Item: ['base', 'loot'] },
    actors: Object.assign([], {
      get: (id) => ({
        createEmbeddedDocuments: (_, ...rest) => pair.recorded(`Item@${id}`)(...rest),
      }),
    }),
    items: { get: (id) => items.get(`Item.${id}`) },
  });
  Object.assign(globalThis.game.fabricate, {
    getCraftingSystemManager: () => pair.systemManager,
    getRecipeManager: () => pair.recipeManager,
  });
  return pair;
}
