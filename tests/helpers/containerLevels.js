/**
 * The two container levels as a mounted test reads them: a card on the page, a well inside it,
 * and never a well inside a well.
 */
import assert from 'node:assert/strict';

/**
 * Asserts `element` is one well: no well around it and none inside it, `tone` drawn when given
 * (an empty `tone` asserts none), and a card around it when `inCard` is set.
 */
export function assertWell(element, what, { tone = undefined, inCard = false } = {}) {
  assert.ok(Boolean(element), `${what} renders`);
  assert.ok(element.classList.contains('fab-well'), `${what} is a well`);
  assert.ok(!element.parentElement?.closest('.fab-well'), `${what} sits in no well`);
  assert.ok(!element.querySelector('.fab-well'), `${what} holds no well`);
  if (tone !== undefined) {
    const tones = [...element.classList].filter((name) => name.startsWith('is-tone-'));
    assert.deepEqual(tones, tone ? [`is-tone-${tone}`] : [], `${what} tone`);
  }
  if (inCard) assert.ok(Boolean(element.closest('.fabricate-card')), `${what} sits in a card`);
}

/** Asserts `element` is a card that no card or well contains. */
export function assertPageCard(element, what) {
  assert.ok(Boolean(element), `${what} renders`);
  assert.ok(element.classList.contains('fabricate-card'), `${what} is a card`);
  assert.ok(
    !element.parentElement?.closest('.fabricate-card, .fab-well'),
    `${what} is on the page`
  );
}
