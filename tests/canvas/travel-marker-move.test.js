/**
 * `subscribeTravelMarkerMove`: the marker test runs before any wait, the move waits for V14's
 * `movementAnimationPromise` or V13's `CanvasAnimation`, and a failing handler is caught.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';

import { subscribeTravelMarkerMove } from '../../src/canvas/travelMarkerMove.js';

const SAVED = ['Hooks', 'CanvasAnimation', 'requestAnimationFrame'];
let saved;
let handlers;
beforeEach(() => {
  saved = Object.fromEntries(SAVED.map((key) => [key, globalThis[key]]));
  handlers = new Map();
  Object.assign(globalThis, {
    Hooks: { on: (hook, handler) => handlers.set(hook, handler), off: () => {} },
    requestAnimationFrame: (run) => setImmediate(run),
  });
});
afterEach(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
});

/** A promise and the function that settles it. */
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const turns = async (count = 5) => {
  for (let turn = 0; turn < count; turn += 1) await new Promise((done) => setImmediate(done));
};

it('asks isMarker before waiting, so a token that is no marker never reads its animation', async () => {
  const heard = [];
  let reads = 0;
  const object = {
    get movementAnimationPromise() {
      reads += 1;
      return null;
    },
  };
  subscribeTravelMarkerMove(
    (uuid) => {
      heard.push(uuid);
    },
    { isMarker: (uuid) => uuid === 'Actor.m' }
  );
  handlers.get('updateToken')({ actorId: 'other', object });
  await turns();
  assert.deepEqual([heard, reads], [[], 0]);
  handlers.get('updateToken')({ actorId: 'm', object });
  await turns();
  assert.deepEqual([heard, reads], [['Actor.m'], 1]);
});

it("waits for V14's movementAnimationPromise before notifying", async () => {
  const heard = [];
  const move = deferred();
  Object.assign(globalThis, {
    CanvasAnimation: {
      getAnimation: () => {
        throw new Error('V14 has its own promise');
      },
    },
  });
  subscribeTravelMarkerMove(
    (uuid) => {
      heard.push(uuid);
    },
    { isMarker: () => true }
  );
  handlers.get('updateToken')({ actorId: 'm', object: { movementAnimationPromise: move.promise } });
  await turns();
  assert.deepEqual(heard, [], 'still moving');
  move.resolve();
  await turns();
  assert.deepEqual(heard, ['Actor.m']);
});

it('falls back to the V13 CanvasAnimation lookup, and a rejected animation still ends the move', async () => {
  const heard = [];
  const move = deferred();
  Object.assign(globalThis, {
    CanvasAnimation: {
      getAnimation: (name) => (name === 'Token.t.animate' ? { promise: move.promise } : null),
    },
  });
  subscribeTravelMarkerMove((uuid) => {
    heard.push(uuid);
  });
  handlers.get('updateToken')({ actorId: 'm', object: { animationName: 'Token.t.animate' } });
  await turns();
  assert.deepEqual(heard, []);
  move.resolve(Promise.reject(new Error('cancelled')));
  await turns();
  assert.deepEqual(heard, ['Actor.m']);
});

it('catches a handler that throws, so no promise is left rejected', async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => {
    errors.push(args[0]);
  };
  try {
    subscribeTravelMarkerMove(() => {
      throw new Error('handler failed');
    });
    handlers.get('deleteToken')({ actorId: 'm' });
    await turns();
  } finally {
    console.error = original;
  }
  assert.deepEqual(errors, ['Fabricate | A travel-marker move handler failed']);
});
