/** The behaviour hooks' update edge: it cancels a refused update and never throws. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { registerInteractableBehaviorHooks } from '../../src/bootstrap/interactableBehaviorHooks.js';

function registeredHandlers() {
  const handlers = new Map();
  const previous = { Hooks: globalThis.Hooks };
  Object.assign(globalThis, { Hooks: { on: (event, handler) => handlers.set(event, handler) } });
  try {
    registerInteractableBehaviorHooks();
  } finally {
    Object.assign(globalThis, previous);
  }
  return handlers;
}

const toolRow = () => ({
  type: 'fabricate.interactable',
  _source: { system: { interactableType: 'tool' } },
});

test('the create guard registers before the update guard, then the copy repair', () => {
  assert.deepEqual(
    [...registeredHandlers().keys()],
    ['preCreateRegionBehavior', 'preUpdateRegionBehavior', 'createScene', 'createRegion']
  );
});

test('the update edge cancels a move to extension and lets any other update through', () => {
  const preUpdate = registeredHandlers().get('preUpdateRegionBehavior');
  assert.equal(preUpdate(toolRow(), { system: { interactableType: 'extension' } }), false);
  assert.equal(preUpdate(toolRow(), { system: { name: 'Anvil' } }), undefined);
});

test('a throwing update read never blocks the update', () => {
  const preUpdate = registeredHandlers().get('preUpdateRegionBehavior');
  const hostile = {
    get type() {
      throw new Error('unreadable');
    },
  };
  assert.equal(preUpdate(hostile, { system: { interactableType: 'extension' } }), undefined);
});

test('the copy repair writes only on the active GM', async () => {
  const previous = { game: globalThis.game };
  const writes = [];
  const scene = {
    uuid: 'Scene.copy',
    tiles: { get: () => null },
    regions: {
      contents: [
        {
          id: 'r1',
          uuid: 'Scene.copy.Region.r1',
          updateEmbeddedDocuments: async () => {
            writes.push('write');
          },
          behaviors: {
            contents: [
              {
                id: 'b1',
                type: 'fabricate.interactable',
                system: { linkedVisual: { documentName: 'Tile', uuid: 'Scene.orig.Tile.m1' } },
              },
            ],
          },
        },
      ],
    },
  };
  const gm = { id: 'gm-1' };
  try {
    for (const activeGM of [{ id: 'gm-2' }, null, gm]) {
      Object.assign(globalThis, { game: { user: gm, users: { activeGM } } });
      await registeredHandlers().get('createScene')(scene);
    }
  } finally {
    Object.assign(globalThis, previous);
  }
  assert.deepEqual(writes, ['write']);
});
