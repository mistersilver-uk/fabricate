/**
 * The blind start and node depletion socket actions are retired: a start runs on the active GM
 * under the Journal run claim, so an older tab's message applies nothing and the GM warns.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GATHERING_NODE_DEPLETE } from '../src/systems/gatheringNodeSocket.js';
import {
  GATHERING_BLIND_START,
  RETIRED_ACTION_WARNING_WINDOW_MS,
  RETIRED_GATHERING_ACTIONS,
  createRetiredActionWarningLimiter,
  routeRetiredGatheringMessage,
} from '../src/systems/retiredGatheringSocket.js';

const MESSAGES = {
  [GATHERING_BLIND_START]: {
    action: GATHERING_BLIND_START,
    environmentId: 'env-a',
    actorUuid: 'Actor.a',
  },
  [GATHERING_NODE_DEPLETE]: { action: GATHERING_NODE_DEPLETE, environmentId: 'env-a', taskId: 't' },
};

function route(payload, { gm = true, senderId = 'user-1', allowWarning = null } = {}) {
  const warnings = [];
  const handled = routeRetiredGatheringMessage(payload, {
    isActiveGM: () => gm,
    senderId,
    allowWarning,
    warn: (...args) => {
      warnings.push(args);
    },
  });
  return { handled, warnings };
}

test('both old gathering actions are retired', () => {
  assert.deepEqual(new Set(RETIRED_GATHERING_ACTIONS), new Set(Object.keys(MESSAGES)));
});

test('the active GM applies a retired action never, and warns with its name and sender', () => {
  for (const [action, payload] of Object.entries(MESSAGES)) {
    const { handled, warnings } = route(payload);
    assert.equal(handled, true, action);
    assert.equal(warnings.length, 1, action);
    assert.deepEqual(warnings[0][1], { action, senderId: 'user-1' });
  }
});

test('another client ignores a retired action without a warning', () => {
  for (const payload of Object.values(MESSAGES)) {
    assert.deepEqual(route(payload, { gm: false }), { handled: true, warnings: [] });
  }
});

test('an unrelated or malformed message is not a retired action', () => {
  for (const payload of [null, 'gatheringBlindStart', { action: 'unrelated' }, {}]) {
    assert.deepEqual(route(payload), { handled: false, warnings: [] });
  }
});

test('an unattested sender is still warned about, never applied', () => {
  const { handled, warnings } = route(MESSAGES[GATHERING_BLIND_START], { senderId: null });
  assert.equal(handled, true);
  assert.equal(warnings[0][1].senderId, null);
});

test('one sender is warned about once per window, and each sender separately', () => {
  let clock = 0;
  const allowWarning = createRetiredActionWarningLimiter({ now: () => clock });
  const warned = (senderId) =>
    route(MESSAGES[GATHERING_NODE_DEPLETE], { senderId, allowWarning }).warnings.length;
  assert.equal(warned('user-1'), 1);
  assert.equal(warned('user-1'), 0, 'a stale tab cannot flood the console');
  assert.equal(warned('user-2'), 1, 'the budget is per sender');
  clock = RETIRED_ACTION_WARNING_WINDOW_MS;
  assert.equal(warned('user-1'), 1, 'the window slides');
});
