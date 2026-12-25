import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SESSION_USERS,
  electionOrderProblem,
  joinNameClashes,
  waitForActiveGm,
} from '../scripts/lib/foundrySessions.js';
import { BarrierTimeout } from '../scripts/lib/foundryWireGate.js';

const { B, C } = SESSION_USERS;

test('A must sort strictly between C and B in code-unit order', () => {
  assert.equal(electionOrderProblem({ aId: 'mGamemaster00001', bId: B.id, cId: C.id }), null);
  assert.ok(electionOrderProblem({ aId: B.id, bId: B.id, cId: C.id }));
  assert.ok(electionOrderProblem({ aId: C.id, bId: B.id, cId: C.id }));
  assert.ok(electionOrderProblem({ aId: null, bId: B.id, cId: C.id }));
  // Code-unit order puts every upper-case letter before every lower-case one.
  assert.ok(electionOrderProblem({ aId: 'aaaa', bId: 'ZZZZ', cId: C.id }));
});

test('the fixed users give the planned order for any id Foundry generates', () => {
  for (const aId of ['0000000000000001', 'AbCdEfGhIjKlMnOp', 'zzzzzzzzzzzzzzzy']) {
    assert.equal(electionOrderProblem({ aId, bId: B.id, cId: C.id }), null);
  }
});

test('no session user name holds another, so the join form picks the right one', () => {
  const names = Object.values(SESSION_USERS).map((user) => user.name);
  assert.deepEqual(joinNameClashes(names), []);
  assert.deepEqual(joinNameClashes(['Gamemaster', 'Gamemaster B']), [
    ['gamemaster', 'gamemaster b'],
  ]);
});

/** A page whose `waitForFunction` checks once against the active GM it was given. */
function pageElecting(activeId) {
  return {
    page: {
      async waitForFunction(predicate, arg) {
        const previous = globalThis.game;
        Reflect.set(globalThis, 'game', { users: { activeGM: { id: activeId } } });
        try {
          if (!predicate(arg)) throw new Error('page wait timed out');
        } finally {
          Reflect.set(globalThis, 'game', previous);
        }
      },
    },
  };
}

test('an election wait passes only when every page agrees', async () => {
  await waitForActiveGm([pageElecting('A'), pageElecting('A')], 'A');
  await assert.rejects(
    waitForActiveGm([pageElecting('A'), pageElecting('C')], 'A'),
    (error) => error instanceof BarrierTimeout && error.kind === 'infrastructure'
  );
});
