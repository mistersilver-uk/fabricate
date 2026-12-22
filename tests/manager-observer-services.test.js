import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { findObserverHolders } from '../src/ui/managerObserverServices.js';
import { mayOpenItemSheet } from '../src/ui/svelte/util/itemSheetAccess.js';

const setGlobal = (name, value) =>
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });

const KEPT = { game: globalThis.game, fromUuid: globalThis.fromUuid, CONST: globalThis.CONST };

afterEach(() => {
  for (const [key, value] of Object.entries(KEPT)) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
});

const player = (name, holds, extra = {}) => ({
  name,
  role: 1,
  isGM: false,
  testUserPermission: () => holds,
  ...extra,
});

function world(users, doc) {
  setGlobal('CONST', { USER_ROLES: { PLAYER: 1 }, DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 } });
  setGlobal('game', { users: { contents: users } });
  setGlobal('fromUuid', async () => doc);
}

describe('findObserverHolders', () => {
  it('names each player holding Observer, by character else by user', async () => {
    world(
      [
        player('Ann', true, { character: { name: 'Thorn' } }),
        player('Bo', true),
        player('Cy', false),
      ],
      { sheet: {}, testUserPermission: (user) => user.testUserPermission() }
    );
    assert.deepEqual(await findObserverHolders('Item.x'), ['Thorn', 'Bo']);
  });

  it('skips game masters and users below the Player role', async () => {
    world(
      [
        player('Gm', true, { isGM: true, role: 4 }),
        player('Banned', true, { role: 0 }),
        player('Ok', true),
      ],
      { sheet: {}, testUserPermission: (user) => user.testUserPermission() }
    );
    assert.deepEqual(await findObserverHolders('Item.x'), ['Ok']);
  });

  it('reads a compendium Item through its pack, for the user it names', async () => {
    const asked = [];
    world([player('Ann', false), player('Bo', false)], {
      sheet: {},
      compendium: {
        testUserPermission: (user, level) => {
          asked.push([user.name, level]);
          return user.name === 'Bo';
        },
      },
    });
    assert.deepEqual(await findObserverHolders('Compendium.p.Item.x'), ['Bo']);
    assert.deepEqual(asked, [
      ['Ann', 'OBSERVER'],
      ['Bo', 'OBSERVER'],
    ]);
  });

  it('names exactly the players the sheet button would show for', async () => {
    const users = [player('Ann', true), player('Bo', false)];
    const doc = { sheet: {}, testUserPermission: (user) => user.testUserPermission() };
    world(users, doc);
    const named = await findObserverHolders('Item.x');
    assert.deepEqual(
      users.filter((user) => mayOpenItemSheet(doc, user)).map((user) => user.name),
      named
    );
    world(users, { sheet: null, testUserPermission: () => true });
    assert.deepEqual(await findObserverHolders('Item.x'), [], 'no sheet, no one to name');
  });

  it('answers none for a blank, unresolved or rejecting uuid', async () => {
    world([player('Ann', true)], null);
    assert.deepEqual(await findObserverHolders(''), []);
    assert.deepEqual(await findObserverHolders('Item.gone'), []);
    setGlobal('fromUuid', async () => {
      throw new Error('bad');
    });
    assert.deepEqual(await findObserverHolders('Item.bad'), []);
  });
});
