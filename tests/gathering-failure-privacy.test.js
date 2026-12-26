/**
 * Two blind worlds that differ only in failure policy, stamina cost and node timing, each with a
 * failed timed run and a disabled place. Before and after maturity a player receives the same
 * listing, run records, Journal rows and hooks, apart from the player's own stamina, and chat
 * differs only by the net stamina.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { assertSameView, playerView } from './helpers/gatheringPlayerView.js';

afterEach(() => {
  delete globalThis.ChatMessage;
});

const WORLDS = [
  { policy: { failureStamina: 'half', failureDepletesNode: true }, cost: 3 },
  {
    policy: { failureStamina: 'none', failureDepletesNode: false },
    cost: 4,
    depletionTiming: 'onSuccess',
  },
  // At maturity the first world takes its reserved unit and this one releases it.
  { policy: { failureStamina: 'none', failureDepletesNode: false }, cost: 4 },
];

test('a player receives the same from worlds that differ only in policy, cost and timing', async () => {
  const [first, second] = [await playerView(WORLDS[0]), await playerView(WORLDS[1])];
  assertSameView(first, second);
  assert.equal(first.after.chat.length, 1, 'each failed run posted its card');
  assert.notEqual(first.after.chat[0], second.after.chat[0], 'the net stamina does differ');
});

test('a player cannot tell a unit taken at maturity from a reservation released', async () => {
  const [taken, released] = [await playerView(WORLDS[0]), await playerView(WORLDS[2])];
  assertSameView(taken, released);
});
