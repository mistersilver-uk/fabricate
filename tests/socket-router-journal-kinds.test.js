import assert from 'node:assert/strict';
import test from 'node:test';

import { installSocketRouter } from '../src/bootstrap/socketRouter.js';
import { JOURNAL_RUN_SOCKET_KIND } from '../src/systems/journalRunCommands.js';

/** Install the router against a fake socket and answer the journal payloads it forwarded. */
function routeThroughRouter(payloads) {
  const previousGame = globalThis.game;
  let listener = null;
  const forwarded = [];
  Object.assign(globalThis, {
    game: {
      socket: { on: (_name, callback) => (listener = callback), emit: () => {} },
      user: { id: 'player', isGM: false },
      users: { activeGM: { id: 'gm' }, get: () => null },
    },
  });
  try {
    installSocketRouter({
      fabricate: {
        journalRunCommands: {
          handleSocketMessage: (payload, senderId) => {
            forwarded.push({ kind: payload.kind, senderId });
          },
        },
      },
    });
    for (const payload of payloads) listener(payload, 'gm');
  } finally {
    Object.assign(globalThis, { game: previousGame });
  }
  return forwarded;
}

test('the router forwards every Journal run kind, progress included, with the attested sender', () => {
  const kinds = Object.values(JOURNAL_RUN_SOCKET_KIND);
  assert.ok(kinds.includes(JOURNAL_RUN_SOCKET_KIND.PROGRESS));
  const forwarded = routeThroughRouter(kinds.map((kind) => ({ kind })));
  assert.deepEqual(
    forwarded,
    kinds.map((kind) => ({ kind, senderId: 'gm' }))
  );
});

test('the router forwards no other kind to the Journal run service', () => {
  assert.deepEqual(routeThroughRouter([{ kind: 'fabricate.other' }, {}, null]), []);
});
