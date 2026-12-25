/** The engine's reading of a stored task duration, and which stored fields can never be read. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  normalizeTimeRequirement,
  unusableTimeRequirementFields,
} from '../../src/utils/timeRequirement.js';

const ROWS = [
  { stored: null, effective: null, unusable: [] },
  { stored: {}, effective: null, unusable: [] },
  { stored: { weeks: 2 }, effective: null, unusable: [] },
  { stored: { hours: 1.5 }, effective: { hours: 1.5 }, unusable: [] },
  { stored: { hours: 'x' }, effective: null, unusable: ['hours'] },
  { stored: { hours: -1 }, effective: null, unusable: ['hours'] },
  { stored: { minutes: 90 }, effective: { minutes: 90 }, unusable: [] },
  { stored: { hours: '2', days: 0, months: '' }, effective: { hours: 2 }, unusable: [] },
];

describe('timeRequirement', () => {
  for (const { stored, effective, unusable } of ROWS) {
    it(`reads ${JSON.stringify(stored)}`, () => {
      assert.deepEqual(normalizeTimeRequirement(stored), effective);
      assert.deepEqual(unusableTimeRequirementFields(stored), unusable);
    });
  }

  it('never returns the stored object itself', () => {
    const stored = { hours: 2 };
    assert.notEqual(normalizeTimeRequirement(stored), stored);
  });
});
