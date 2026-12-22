import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { findObserverHolders, observerServices } from '../src/ui/managerObserverServices.js';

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
      { testUserPermission: (user) => user.testUserPermission() }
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
      { testUserPermission: (user) => user.testUserPermission() }
    );
    assert.deepEqual(await findObserverHolders('Item.x'), ['Ok']);
  });

  it('reads a compendium Item through its pack’s level', async () => {
    world([player('Ann', false), player('Bo', false)], {
      compendium: { getUserLevel: (user) => (user.name === 'Bo' ? 2 : 1) },
    });
    assert.deepEqual(await findObserverHolders('Compendium.p.Item.x'), ['Bo']);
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

  it('is offered as a manager service', () => {
    assert.equal(observerServices().findObserverHolders, findObserverHolders);
  });
});
