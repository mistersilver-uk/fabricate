/** The Landing Outcome of an iterative attempt while the check is off (D-3). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { landedCheckSummary } from '../src/systems/iterative/checkLanding.js';

/** Authored best first, so the ranking, not the list order, picks the least demanding success. */
const RELATIVE = {
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  relativeOutcomes: [
    { id: 'great', name: 'Great', success: true, dc: 5 },
    { id: 'pass', name: 'Pass', success: true, dc: 0 },
    { id: 'miss', name: 'Miss', success: false, dc: -100 },
  ],
};
const FIXED = {
  type: 'fixed',
  rollFormula: '1d20',
  fixedOutcomes: [
    { id: 'crit', name: 'Crit', success: true, start: 20, end: 20 },
    { id: 'hit', name: 'Hit', success: true, start: 10, end: 19 },
    { id: 'fumble', name: 'Fumble', success: false, start: 1, end: 9 },
  ],
};
const landed = (outcomeId) => ({ success: true, outcomeId, value: null, landed: true });
const off = (landingOutcomeId = null) => ({ enabled: false, landingOutcomeId });

describe('landedCheckSummary', () => {
  it('lands on the named success tier', () => {
    assert.deepEqual(landedCheckSummary(off('great'), RELATIVE), landed('great'));
    assert.deepEqual(landedCheckSummary(off('crit'), FIXED), landed('crit'));
  });

  it('lands on the least demanding success tier when none is named', () => {
    assert.deepEqual(landedCheckSummary(off(), RELATIVE), landed('pass'));
    assert.deepEqual(landedCheckSummary(off(), FIXED), landed('hit'));
    assert.deepEqual(landedCheckSummary(undefined, FIXED), landed('hit'));
  });

  it('lands on the first authored success tier when no success tier can be ranked', () => {
    const unbanded = {
      type: 'fixed',
      fixedOutcomes: [
        { id: 'miss', success: false, start: 1, end: 9 },
        { id: 'fine', success: true },
        { id: 'grand', success: true },
      ],
    };
    assert.deepEqual(landedCheckSummary(off(), unbanded), landed('fine'));
    const mixed = {
      ...unbanded,
      fixedOutcomes: [...unbanded.fixedOutcomes, FIXED.fixedOutcomes[1]],
    };
    assert.deepEqual(landedCheckSummary(off(), mixed), landed('hit'), 'a ranked tier first');
  });

  it('answers null for an unknown id, a failing tier, or no success tier', () => {
    assert.equal(landedCheckSummary(off('ghost'), RELATIVE), null);
    assert.equal(landedCheckSummary(off('miss'), RELATIVE), null);
    const failsOnly = { ...FIXED, fixedOutcomes: [FIXED.fixedOutcomes[2]] };
    assert.equal(landedCheckSummary(off(), failsOnly), null);
    assert.equal(landedCheckSummary(off(), null), null);
  });

  it('reads only the active outcome list', () => {
    const relativeIds = { ...FIXED, relativeOutcomes: RELATIVE.relativeOutcomes };
    assert.equal(landedCheckSummary(off('great'), relativeIds), null);
  });
});
