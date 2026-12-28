import assert from 'node:assert/strict';
import test from 'node:test';

import {
  normalizeModifierProvider,
  numericModifier,
} from '../src/systems/gatheringRichStateInternals.js';

// How a library row reads its stored flat modifier: the normaliser, then the numeric reader.
const readStored = (provider) => numericModifier(normalizeModifierProvider(provider));

// A library task must read its flat modifier the same way an embedded task does (#3870).
test('a library task reads a bare-number or formula-only gatheringModifier as the embedded task does', () => {
  assert.equal(readStored(5), 5);
  assert.equal(readStored({ value: 5 }), 5);
  assert.equal(readStored({ formula: '5' }), 5);
});

// Events store eventModifier through the same normaliser, so they must read it the same way (#3870).
test('a library event reads a bare-number or formula-only eventModifier the same way', () => {
  assert.equal(readStored(-3), -3);
  assert.equal(readStored({ value: -3 }), -3);
  assert.equal(readStored({ formula: '-3' }), -3);
});
