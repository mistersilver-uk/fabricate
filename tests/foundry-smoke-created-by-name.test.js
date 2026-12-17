/**
 * The smoke seeds read a multi-document create by name: Foundry may answer it in any
 * order, so each seed must wire the same documents whichever order the reply holds.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

import { seedChatCardForge } from '../scripts/foundry-smoke/pageOps/chatCardCrafts.mjs';
import {
  CREATED_BY_NAME_CODES,
  installCreatedPicker,
  pickCreatedByName,
} from '../scripts/foundry-smoke/pageOps/createdByName.mjs';
import { setupKnowledgeFixture } from '../scripts/foundry-smoke/scenarios/d0-knowledge.mjs';
import {
  seedRecipeItemBooks,
  seedSmokeCraftingSystem,
} from '../scripts/foundry-smoke/scenarios/phase-c-system-fixture.mjs';
import { seedAwardForge } from '../scripts/foundry-smoke/scenarios/phase-e-award-choice.mjs';

const FORWARD = (created) => created;
const REVERSED = (created) => created.toReversed();
const FORGE = Object.freeze({
  name: 'Smoke Forge',
  description: 'A forge.',
  tokenName: 'Smoke Token',
  charmName: 'Smoke Charm',
  crafts: 2,
});
const GLOBALS = ['game', 'Item', 'foundry', '__fabricateSmokePickCreated'];

const worldId = (name) => `world-${name}`;
const component = (name) => `component:Item.${worldId(name)}`;
const definition = (name) => `definition:Item.${worldId(name)}`;

/** A page that runs string expressions in this realm and functions with their argument. */
const page = {
  evaluate: async (fn, arg) => (typeof fn === 'string' ? vm.runInThisContext(fn) : fn(arg)),
};

function fakeActor(id, role = null) {
  const actor = {
    id,
    name: id,
    type: 'character',
    embedded: [],
    getFlag: (_scope, key) => (key === 'smokeSeedRole' ? role : null),
    update: async () => {},
    items: { get: (itemId) => ({ id: itemId }) },
    createEmbeddedDocuments: async (_type, data) => {
      actor.embedded.push(...data);
      return data.map((entry, index) => ({ ...entry, id: `${id}-held-${index}` }));
    },
  };
  return actor;
}

/** Run `body` against a stubbed world whose `Item.createDocuments` answers `reply(created)`. */
async function inWorld(reply, body) {
  const saved = GLOBALS.map((key) => [key, globalThis[key]]);
  const recipes = [];
  const definitionPatches = [];
  const createdBatches = [];
  const actors = [
    fakeActor('crafter-id'),
    fakeActor('party-id'),
    fakeActor('grant-a', 'access-grant'),
    fakeActor('grant-b', 'access-grant'),
  ];
  const csm = {
    createSystem: async () => ({ id: 'system-id' }),
    getSystem: () => ({ id: 'system-id', features: {}, requirements: {}, craftingCheck: {} }),
    updateSystem: async () => {},
    addItemFromUuid: async (_systemId, uuid) => ({ item: { id: `component:${uuid}` } }),
    addRecipeItemFromUuid: async (_systemId, uuid) => ({ item: { id: `definition:${uuid}` } }),
    updateRecipeItemDefinition: async (_systemId, id, patch) => {
      definitionPatches.push({ id, ...patch });
    },
  };
  const rm = {
    createRecipe: async (data) => {
      recipes.push(data);
      return { ...data, id: `recipe:${data.name}` };
    },
    getRecipe: (id) => ({ id }),
  };
  // `Reflect.set`: the seeds are written to run inside a page, so the test supplies its globals.
  Reflect.set(globalThis, 'game', {
    documentTypes: { Item: ['loot'] },
    items: { find: () => undefined },
    settings: { get: () => ({}), set: async () => {} },
    actors: { get: (id) => actors.find((actor) => actor.id === id), contents: actors },
    fabricate: {
      getCraftingSystemManager: () => csm,
      getRecipeManager: () => rm,
      grantRecipeKnowledge: async () => {},
    },
  });
  Reflect.set(globalThis, 'foundry', {
    utils: { deepClone: structuredClone, getProperty: () => null, randomID: () => 'random' },
  });
  Reflect.set(globalThis, 'Item', {
    createDocuments: async (data) => {
      createdBatches.push(data.length);
      return reply(
        data.map((entry) => ({
          ...entry,
          id: worldId(entry.name),
          uuid: `Item.${worldId(entry.name)}`,
        }))
      );
    },
  });
  try {
    const answer = await body();
    return { answer, recipes, definitionPatches, createdBatches, held: actors[0].embedded, actors };
  } finally {
    for (const [key, value] of saved) Reflect.set(globalThis, key, value);
  }
}

/** What the one-token forge wired: its ingredient, its result, the crafter's copies and cleanup. */
function forgeWiring({ answer, recipes, held }, recipeName) {
  const recipe = recipes.find((entry) => entry.name === recipeName);
  return {
    ingredient: recipe.ingredientSets[0].ingredientGroups[0].options[0].match.componentId,
    result: recipe.resultGroups[0].results[0].componentId,
    held: [...new Set(held.map((item) => item.name))],
    itemIds: answer.itemIds,
  };
}

const EXPECTED_FORGE = Object.freeze({
  ingredient: component(FORGE.tokenName),
  result: component(FORGE.charmName),
  held: [FORGE.tokenName],
  itemIds: [worldId(FORGE.tokenName), worldId(FORGE.charmName)],
});

test('the picker answers the one document carrying the name, in either order', () => {
  const created = [{ name: 'a' }, { name: 'b' }];
  assert.equal(pickCreatedByName(created, 'b'), created[1]);
  assert.equal(pickCreatedByName(created.toReversed(), 'b'), created[1]);
});

test('the picker fails naming the count when the name is missing or repeated', () => {
  assert.throws(() => pickCreatedByName([{ name: 'a' }], 'b'), {
    code: CREATED_BY_NAME_CODES.CREATED_NOT_ONE,
  });
  assert.throws(() => pickCreatedByName([{ name: 'b' }, { name: 'b' }], 'b'), {
    code: CREATED_BY_NAME_CODES.CREATED_NOT_ONE,
  });
});

test('the installed picker runs in a page realm that cannot reach this module', async () => {
  const realm = vm.createContext({});
  await installCreatedPicker({
    evaluate: async (expression) => vm.runInContext(expression, realm),
  });
  const pick = realm.__fabricateSmokePickCreated;
  assert.deepEqual(pick([{ name: 'a' }, { name: 'b' }], 'a'), { name: 'a' });
  assert.throws(() => pick([], 'a'), { code: CREATED_BY_NAME_CODES.CREATED_NOT_ONE });
});

for (const [order, reply] of [
  ['request order', FORWARD],
  ['reversed order', REVERSED],
]) {
  test(`the chat card forge wires the token and charm from a reply in ${order}`, async () => {
    const world = await inWorld(reply, () =>
      seedChatCardForge(page, 'crafter-id', FORGE, () => {})
    );
    assert.deepEqual(forgeWiring(world, FORGE.charmName), EXPECTED_FORGE);
  });

  test(`the award forge wires the token and charm from a reply in ${order}`, async () => {
    const world = await inWorld(reply, () => seedAwardForge(page, 'crafter-id', FORGE, () => {}));
    assert.deepEqual(forgeWiring(world, 'Smoke award choice'), EXPECTED_FORGE);
  });

  test(`the recipe-item books link the tome and the scroll from a reply in ${order}`, async () => {
    const world = await inWorld(reply, () =>
      seedRecipeItemBooks(page, { systemId: 'system-id', recipeId: 'recipe-2' })
    );
    assert.deepEqual(world.answer, {
      clear: definition('Tome of Brewing'),
      mixed: definition('Torn Recipe Scroll'),
    });
    assert.deepEqual(world.definitionPatches, [
      { id: definition('Tome of Brewing'), recipeIds: ['recipe-2'] },
    ]);
  });

  test(`each knowledge copy claims its own source's definition from a reply in ${order}`, async () => {
    const world = await inWorld(reply, () =>
      setupKnowledgeFixture(page, {
        systemId: 'system-id',
        recipeId: 'recipe-2',
        chipStatesActorId: 'crafter-id',
        partyPoolActorId: 'party-id',
      })
    );
    const copies = world.actors.flatMap((actor) => actor.embedded);
    const claims = copies.map((copy) => [
      copy.name,
      copy.flags.fabricate.fabricate.roles['system-id'].recipeItemDefinitionId,
    ]);
    assert.deepEqual(world.createdBatches, [claims.length], 'one copy granted per plan entry');
    assert.deepEqual(
      claims,
      claims.map(([name]) => [name, definition(name)])
    );
  });
}

test('the crafting-system seed merges the recipe-item books wired to the healing potion recipe', async () => {
  const seeded = { systemId: 'system-9', healingPotionRecipeId: 'heal-1', recipeIds: ['other-0'] };
  const evaluated = [];
  const stub = {
    evaluate: async (fn, arg) => {
      evaluated.push(arg);
      if (evaluated.length === 1) return seeded;
      return typeof fn === 'string' ? undefined : { clear: 'clear-id', mixed: 'mixed-id' };
    },
  };
  const result = await seedSmokeCraftingSystem(stub, {
    gathererUserId: 'g',
    crafterId: 'c',
    travelMemberId: 't',
  });
  assert.deepEqual(result, { ...seeded, recipeItemIds: { clear: 'clear-id', mixed: 'mixed-id' } });
  assert.deepEqual(evaluated.at(-1), { systemId: 'system-9', recipeId: 'heal-1' });
});

test('a seed whose reply lost a document fails naming it', async () => {
  await assert.rejects(
    inWorld(
      (created) => created.filter((item) => item.name !== FORGE.charmName),
      () => seedChatCardForge(page, 'crafter-id', FORGE, () => {})
    ),
    { code: CREATED_BY_NAME_CODES.CREATED_NOT_ONE }
  );
});

test('a seed whose reply repeats a document fails naming the count', async () => {
  await assert.rejects(
    inWorld(
      (created) => [...created, created[0]],
      () => seedAwardForge(page, 'crafter-id', FORGE, () => {})
    ),
    { code: CREATED_BY_NAME_CODES.CREATED_NOT_ONE }
  );
});
