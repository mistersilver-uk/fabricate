/** `normalizeGrantedBy`, the `grantedBy` rule of `grantRecipeKnowledge`. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COMPANION_OUTCOMES,
  GRANTED_BY_MAX_LENGTH,
  normalizeGrantedBy,
} from '../src/systems/companionContract.js';

const SIXTY_FOUR = 'f'.repeat(GRANTED_BY_MAX_LENGTH);

/** `grantedBy` values the contract ACCEPTS, with the value it persists. */
const ACCEPTED_GRANTED_BY = Object.freeze([
  Object.freeze({ label: 'omitted', input: undefined, value: null }),
  Object.freeze({ label: 'null', input: null, value: null }),
  Object.freeze({ label: 'an empty string', input: '', value: null }),
  Object.freeze({ label: 'whitespace only', input: '   \t\n ', value: null }),
  Object.freeze({
    label: 'a padded label',
    input: '  downtime-companion  ',
    value: 'downtime-companion',
  }),
  Object.freeze({ label: 'exactly the limit', input: SIXTY_FOUR, value: SIXTY_FOUR }),
  Object.freeze({ label: 'the limit, padded', input: `  ${SIXTY_FOUR}  `, value: SIXTY_FOUR }),
]);

/** `grantedBy` values the contract REFUSES, each with the outcome it refuses with. */
const REFUSED_GRANTED_BY = Object.freeze([
  Object.freeze({
    label: 'one character over the limit',
    input: `${SIXTY_FOUR}f`,
    outcome: 'grantedByTooLong',
  }),
  Object.freeze({
    label: 'a long label with padding inside the limit',
    input: `${SIXTY_FOUR} f `,
    outcome: 'grantedByTooLong',
  }),
  Object.freeze({ label: 'a number', input: 12, outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'zero', input: 0, outcome: 'invalidGrantedBy' }),
  // ratchet-exempt(lint): the refusal table probes the NaN value a caller may pass
  Object.freeze({ label: 'NaN', input: Number.NaN, outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'true', input: true, outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'false', input: false, outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'a plain object', input: { id: 'x' }, outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'an empty array', input: [], outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'an array of strings', input: ['x'], outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'a function', input: () => 'x', outcome: 'invalidGrantedBy' }),
  Object.freeze({ label: 'a symbol', input: Symbol('x'), outcome: 'invalidGrantedBy' }),
  // ratchet-exempt(lint): the refusal table probes a boxed String a caller may pass
  Object.freeze({ label: 'a boxed String', input: new String('x'), outcome: 'invalidGrantedBy' }),
]);

test('normalizeGrantedBy accepts, trims and never coerces', () => {
  for (const { label, input, value } of ACCEPTED_GRANTED_BY) {
    const result = normalizeGrantedBy(input);
    assert.ok(Object.isFrozen(result), `${label}: the normalizer answers frozen data`);
    assert.deepEqual({ ...result }, { ok: true, value }, `${label} is accepted as ${value}`);
  }
});

test('normalizeGrantedBy refuses every value it cannot persist as written', () => {
  for (const { label, input, outcome } of REFUSED_GRANTED_BY) {
    const result = normalizeGrantedBy(input);
    assert.ok(Object.isFrozen(result), `${label}: the normalizer answers frozen data`);
    assert.deepEqual({ ...result }, { ok: false, outcome }, `${label} is refused with ${outcome}`);
    assert.equal('value' in result, false, `${label}: a refusal carries no persistable value`);
  }
});

test('the 64-character boundary refuses rather than truncating', () => {
  const accepted = normalizeGrantedBy(SIXTY_FOUR);
  assert.equal(accepted.value, SIXTY_FOUR);
  assert.equal(accepted.value.length, GRANTED_BY_MAX_LENGTH);
  const refused = normalizeGrantedBy(`${SIXTY_FOUR}f`);
  assert.equal(refused.ok, false);
  assert.equal(refused.outcome, COMPANION_OUTCOMES.grantedByTooLong);
  assert.equal('value' in refused, false, 'an over-long label is not silently shortened');
});
