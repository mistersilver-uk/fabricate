/** The focus a settled press leaves (issue 3011, D-3), over the cards it is given. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { iterativeFocusTarget } from '../../src/ui/presenters/iterative/iterativeFocusTarget.js';

const cards = (...enabled) => enabled.map((on, i) => ({ actionId: `c${i}`, enabled: on }));

describe('iterativeFocusTarget', () => {
  test("reads the run's own cards by default", () => {
    const run = { iterative: { cards: cards(false, true) } };
    assert.deepEqual(iterativeFocusTarget(run, 'c0'), { kind: 'card', actionId: 'c1' });
  });

  test("reads the cards it is given in place of the run's", () => {
    const run = { iterative: { cards: cards(true, true) } };
    assert.deepEqual(iterativeFocusTarget(run, 'c0', cards(false, true)), {
      kind: 'card',
      actionId: 'c1',
    });
    assert.deepEqual(iterativeFocusTarget(run, 'c0', cards(false, false)), { kind: 'detail' });
  });
});
