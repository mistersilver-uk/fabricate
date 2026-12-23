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

test('the create guard registers before the update guard', () => {
  assert.deepEqual(
    [...registeredHandlers().keys()],
    ['preCreateRegionBehavior', 'preUpdateRegionBehavior']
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
