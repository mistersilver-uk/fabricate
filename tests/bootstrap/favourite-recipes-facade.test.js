import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { craftingFacade } from '../../src/bootstrap/craftingFacade.js';
import { SETTING_KEYS } from '../../src/config/settings.js';

const FLAG = 'flags.fabricate.fabricate.recipeLists';
const originalGame = globalThis.game;

function setGame(value) {
  Object.defineProperty(globalThis, 'game', { value, configurable: true, writable: true });
}

function makeActor(id, { favourites = [], owners = [] } = {}) {
  const actor = {
    id,
    writes: [],
    flags: { fabricate: { fabricate: { recipeLists: { favourites } } } },
    getFlag: (scope, key) =>
      key.split('.').reduce((node, part) => node?.[part], actor.flags[scope]),
    testUserPermission: (user, level) => level === 'OWNER' && owners.includes(user.id),
    update: async (record) => {
      actor.writes.push(record);
      actor.flags.fabricate.fabricate.recipeLists.favourites = record[`${FLAG}.favourites`];
    },
  };
  return actor;
}

function install({ user, actors, client = [], selected = 'a1' }) {
  const settings = {
    [SETTING_KEYS.FAVOURITE_RECIPES]: client,
  };
  setGame({
    user,
    actors: { get: (id) => actors.find((actor) => actor.id === id) ?? null },
    settings: { get: (_namespace, key) => settings[key] },
  });
  // The selection reader lives on the facade class, so a stand-in answers it here.
  return Object.assign(Object.create(craftingFacade), {
    getSelectedCraftingActorId: () => selected,
  });
}

afterEach(() => {
  setGame(originalGame);
});

describe('favourite recipes through the facade', () => {
  it('reads the selected character by default and a named one on request', () => {
    const actors = [
      makeActor('a1', { favourites: ['r1'] }),
      makeActor('a2', { favourites: ['r2'] }),
    ];
    const facade = install({ user: { id: 'gm', isGM: true }, actors });
    assert.deepEqual(facade.getFavouriteRecipeIds(), ['r1']);
    assert.deepEqual(facade.getFavouriteRecipeIds('a2'), ['r2']);
    assert.deepEqual(facade.getFavouriteRecipeIds('gone'), []);
  });

  it("offers an owner's client list on read without writing, and a GM never", () => {
    const actors = [makeActor('a1', { favourites: ['r1'], owners: ['pc'] })];
    const owner = install({ user: { id: 'pc', isGM: false }, actors, client: ['c1'] });
    assert.deepEqual(owner.getFavouriteRecipeIds(), ['r1', 'c1']);
    assert.equal(actors[0].writes.length, 0);
    const gm = install({ user: { id: 'gm', isGM: true }, actors, client: ['c1'] });
    assert.deepEqual(gm.getFavouriteRecipeIds(), ['r1']);
  });

  it('reports who may edit, and writes to the named character', async () => {
    const actors = [makeActor('a1', { owners: ['pc'] }), makeActor('a2', { owners: [] })];
    const facade = install({ user: { id: 'pc', isGM: false }, actors });
    assert.equal(facade.canEditFavouriteRecipes(), true);
    assert.equal(facade.canEditFavouriteRecipes('a2'), false);
    assert.equal(await facade.toggleFavouriteRecipe('r9', { actorId: 'a2' }), null);
    assert.equal(actors[1].writes.length, 0);
    assert.deepEqual(await facade.toggleFavouriteRecipe('r9', { actorId: 'a1' }), ['r9']);
    assert.equal(actors[0].writes.length, 1);
  });
});

describe('recipe collections through the facade', () => {
  const collectionActor = (id, owners) => {
    const actor = makeActor(id, { owners });
    actor.update = async (record) => {
      actor.writes.push(record);
      actor.flags.fabricate.fabricate.recipeLists.collections = record[`${FLAG}.collections`];
    };
    return actor;
  };

  it('writes to the named character, reads it back and refuses a non-owner', async () => {
    const actors = [collectionActor('a1', ['pc']), collectionActor('a2', [])];
    const facade = install({ user: { id: 'pc', isGM: false }, actors });
    const made = await facade.writeRecipeCollection('create', { name: 'Camp' }, { actorId: 'a1' });
    assert.equal(made.ok, true);
    assert.deepEqual(
      facade.getRecipeCollections().map((entry) => entry.name),
      ['Camp']
    );
    assert.deepEqual(facade.getRecipeCollections('a2'), []);
    assert.equal(
      await facade.writeRecipeCollection('create', { name: 'No' }, { actorId: 'a2' }),
      null
    );
    for (const operation of ['nonsense', 'constructor', undefined]) {
      assert.equal(await facade.writeRecipeCollection(operation, {}), null);
    }
    assert.equal(actors[1].writes.length, 0);
    const refused = await facade.writeRecipeCollection('create', { name: 'camp' });
    assert.equal(refused.reason, 'duplicateName');
  });

  it('saves a whole order on the named character, and refuses a user who may not edit', async () => {
    const actors = [makeActor('a1', { owners: ['pc'] }), makeActor('a2', { owners: [] })];
    const facade = install({ user: { id: 'pc', isGM: false }, actors });
    assert.deepEqual(await facade.writeFavouriteRecipes(['r2', 'r1']), ['r2', 'r1']);
    assert.deepEqual(actors[0].writes[0][`${FLAG}.favourites`], ['r2', 'r1']);
    assert.equal(await facade.writeFavouriteRecipes(['r1'], { actorId: 'a2' }), null);
    assert.equal(actors[1].writes.length, 0);
  });
});
