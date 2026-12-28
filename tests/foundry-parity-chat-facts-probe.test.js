/**
 * The chat facts probe GA65, GA96, GA106 and GA129 read the newest gathering card with (#3883):
 * a message that names the card's class only in its text holds no card, and the probe says so
 * rather than throwing, while a real card still reads.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Window } from 'happy-dom';

import { chatFactsOf } from '../scripts/foundry-smoke/parity/chatFactsProbe.mjs';

/** Run the in-page probe against `contents`, each one chat message's markup. */
function probe(contents) {
  const window = new Window();
  const previous = { game: globalThis.game, DOMParser: globalThis.DOMParser };
  Reflect.set(globalThis, 'DOMParser', window.DOMParser);
  Reflect.set(globalThis, 'game', {
    messages: { contents: contents.map((content, index) => ({ id: `m-${index}`, content })) },
  });
  try {
    return chatFactsOf({ messageIds: [] });
  } finally {
    Reflect.set(globalThis, 'game', previous.game);
    Reflect.set(globalThis, 'DOMParser', previous.DOMParser);
    window.close();
  }
}

test('a message naming the card class only in its text holds no card', () => {
  const result = probe(['<p>We talked about fabricate-gather-chat today.</p>']);
  assert.equal(result.found, false);
  assert.equal(result.cards, 1);
});

test('a real gathering card still reads its reason', () => {
  const card =
    '<div class="fabricate-gather-chat fabricate-gather-chat--failure">' +
    '<div class="fabricate-gather-chat__notice" data-gather-chat-reason="check">x</div></div>';
  const result = probe([card]);
  assert.equal(result.found, true);
  assert.equal(result.reason, 'check');
  assert.equal(result.failed, true);
});

test('a card whose text holds "undefined" or an unfilled slot is reported, a whole one is not', () => {
  const card = (text) =>
    '<div class="fabricate-gather-chat fabricate-gather-chat--success">' +
    `<div class="fabricate-gather-chat__steps" data-gather-chat-steps>${text}</div></div>`;
  assert.equal(probe([card('Awarded undefined of undefined steps')]).unfilled, true);
  assert.equal(probe([card('Awarded {n} of {m} steps')]).unfilled, true);
  assert.equal(probe([card('Awarded 1 of 2 steps')]).unfilled, false);
});
