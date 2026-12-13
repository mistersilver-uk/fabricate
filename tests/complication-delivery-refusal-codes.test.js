import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COMPLICATION_DELIVERY_REFUSAL_CODES as CODES,
  applyComplicationDelivery,
} from '../src/bootstrap/socketRouter.js';

const SENDER = { id: 'user-player' };

function world(t, { actor }) {
  for (const key of ['game', 'fromUuidSync']) {
    const present = Reflect.has(globalThis, key);
    const prior = globalThis[key];
    t.after(() => {
      if (present) Reflect.set(globalThis, key, prior);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  Reflect.set(globalThis, 'game', { users: { get: (id) => (id === SENDER.id ? SENDER : null) } });
  Reflect.set(globalThis, 'fromUuidSync', (uuid) => (uuid === 'Actor.a' ? actor : null));
}

async function deliver(actorUuid) {
  const calls = [];
  const original = console.warn;
  console.warn = (...args) => {
    calls.push(args);
  };
  try {
    await applyComplicationDelivery({ senderId: SENDER.id, actorUuid, craftingSystemId: 's' });
  } finally {
    console.warn = original;
  }
  return calls;
}

const codesOf = (calls) => calls.map(([, payload]) => payload?.code);

test('an unresolved actor warns with its code', async (t) => {
  world(t, { actor: null });
  assert.deepEqual(codesOf(await deliver('Actor.missing')), [CODES.ACTOR_UNRESOLVED]);
});

test('a sender who does not own the actor warns with its code', async (t) => {
  world(t, { actor: { testUserPermission: () => false } });
  assert.deepEqual(codesOf(await deliver('Actor.a')), [CODES.SENDER_NOT_OWNER]);
});

test('an owning sender raises neither refusal code', async (t) => {
  const permissionChecks = [];
  world(t, {
    actor: {
      testUserPermission: (user, level) => {
        permissionChecks.push([user, level]);
        return true;
      },
    },
  });
  const codes = codesOf(await deliver('Actor.a'));
  assert.deepEqual(permissionChecks, [[SENDER, 'OWNER']]);
  assert.ok(!codes.includes(CODES.ACTOR_UNRESOLVED));
  assert.ok(!codes.includes(CODES.SENDER_NOT_OWNER));
});

test('the refusal codes are frozen', () => {
  assert.ok(Object.isFrozen(CODES));
});
