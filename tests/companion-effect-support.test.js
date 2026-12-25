/** The text a durable operation keeps for a value a foreign seam threw. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { thrownText } from '../src/systems/companionEffectSupport.js';

import { HOSTILE_THROWS, THROWN_TEXT_MAX, isThrownText } from './helpers/hostileThrows.js';

describe('thrownText', () => {
  for (const [label, make] of HOSTILE_THROWS) {
    it(`answers capped text for ${label}`, () => {
      assert.ok(isThrownText(thrownText(make())));
    });
  }

  it('keeps the message of an error, and the text of a thrown string', () => {
    assert.equal(thrownText(new Error('socket closed')), 'socket closed');
    assert.equal(thrownText('plain'), 'plain');
    assert.equal(thrownText({ message: '' }), '');
    const objectMessage = { message: { nested: true } };
    assert.equal(thrownText(objectMessage), String(objectMessage));
  });

  it('cuts a long message at the cap and gives a value it cannot read a fixed text', () => {
    assert.equal(thrownText(new Error('x'.repeat(THROWN_TEXT_MAX + 10))).length, THROWN_TEXT_MAX);
    for (const [, make] of HOSTILE_THROWS.slice(0, 2)) assert.ok(thrownText(make()).length > 0);
  });

  it('never ends in half a surrogate pair', () => {
    const cut = `${'x'.repeat(THROWN_TEXT_MAX - 1)}\u{1F600}`;
    const text = thrownText(new Error(cut));
    assert.equal(text, 'x'.repeat(THROWN_TEXT_MAX - 1));
    const whole = `${'x'.repeat(THROWN_TEXT_MAX - 2)}\u{1F600}`;
    assert.equal(thrownText(new Error(whole)), whole);
  });
});
