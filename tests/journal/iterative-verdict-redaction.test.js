/** `iterativeVerdict`: a redacted run's verdict never carries the hidden set's name. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { iterativeVerdict } from '../../src/ui/presenters/iterative/iterativeVerdict.js';

const HIDDEN_SET = Object.freeze({ name: 'Veiled Ember', yields: [] });
const STEP = 'Temper';

/** A localizer whose every translation would print `{set}` when it is given one. */
function setHungryLocalizer() {
  const calls = [];
  const localize = (key, data = {}) => {
    calls.push({ key, data });
    return `${key} ${data.step ?? ''} ${data.set ?? ''}`.trim();
  };
  return { calls, localize };
}

describe('a redacted iterative verdict', () => {
  for (const end of ['success', 'failure']) {
    it(`hands no set name to the localizer for a ${end}`, () => {
      const { calls, localize } = setHungryLocalizer();
      const verdict = iterativeVerdict({
        end,
        step: STEP,
        redacted: true,
        set: HIDDEN_SET,
        localize,
      });

      for (const { key, data } of calls) {
        assert.equal(Object.hasOwn(data, 'set'), false, `${key} is given no set slot`);
      }
      assert.equal(
        JSON.stringify(verdict).includes(HIDDEN_SET.name),
        false,
        'the verdict never shows it'
      );
      // The title is localized first.
      assert.equal(calls[0].data.step, STEP, 'the step still reaches the title');
    });
  }

  it('gives an unnamed set no slot either, even when the run is visible', () => {
    const { calls, localize } = setHungryLocalizer();
    iterativeVerdict({
      end: 'failure',
      step: STEP,
      redacted: false,
      set: { yields: [] },
      localize,
    });
    assert.deepEqual(calls[0].data, { step: STEP });
  });

  it('still names the set for a run the viewer may see', () => {
    const { calls, localize } = setHungryLocalizer();
    iterativeVerdict({ end: 'success', step: STEP, redacted: false, set: HIDDEN_SET, localize });
    assert.deepEqual(calls[0].data, { step: STEP, set: HIDDEN_SET.name });
  });
});
