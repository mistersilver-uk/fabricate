/**
 * The gathering task duration's pure rules: what an edit writes, which stored fields the engine
 * reads otherwise, and the label a duration players cannot start reads.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  INVALID_KEY,
  durationPatch,
  oddDurationDetails,
  readTaskDuration,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskDurationModel.js';

import { installKeyedI18n, localized } from './helpers/localizedCopy.js';

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n?.());

describe('durationPatch', () => {
  it('floors each unit to a whole count and writes null once none counts', () => {
    assert.deepEqual(durationPatch({ hours: 1.9 }, null), { hours: 1 });
    for (const next of [{ hours: 0.9 }, { hours: -1 }, { hours: 'x' }, {}, [], null]) {
      assert.equal(durationPatch(next, null), null, JSON.stringify(next));
    }
    assert.equal(durationPatch({ hours: 0 }, { hours: 2 }), null, 'a zeroed opening value');
    assert.equal(durationPatch({}, undefined), null, 'no stored key writes null, not undefined');
  });

  it('writes the opening value itself only where it was exact and means the same', () => {
    const opening = { hours: 2, minutes: 0 };
    assert.ok(durationPatch({ hours: 2 }, opening) === opening, 'the opening object');
    assert.deepEqual(durationPatch({ hours: 1 }, { hours: 1.5 }), { hours: 1 });
    assert.deepEqual(durationPatch({ weeks: 2, days: 1 }, { weeks: 2, days: 1 }), { days: 1 });
  });
});

describe('readTaskDuration', () => {
  it('reads a duration with an unusable field as invalid, whatever else it holds', () => {
    for (const stored of [{ hours: 'x' }, { days: -1, hours: 2 }]) {
      const reading = readTaskDuration(stored);
      assert.equal(reading.invalid, true, JSON.stringify(stored));
      assert.equal(reading.exact, false);
      assert.equal(reading.label, localized(INVALID_KEY));
    }
    assert.equal(readTaskDuration({ hours: 2 }).invalid, false);
  });

  it('keeps zero-valued extras exact', () => {
    assert.equal(readTaskDuration({ hours: 2, weeks: 0, minutes: 0 }).exact, true);
    assert.equal(oddDurationDetails({ hours: 2, weeks: 0 }), '');
  });
});

describe('oddDurationDetails', () => {
  it('lists the ignored, fractional and unusable fields with their stored values', () => {
    assert.equal(
      oddDurationDetails({ weeks: 2, hours: 1.5, days: -1, minutes: 0 }),
      'weeks: 2, hours: 1.5, days: -1'
    );
  });
});
