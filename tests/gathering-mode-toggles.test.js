/**
 * What the Rules tab's mode switches read and write: the failure switch over every stored policy,
 * `always` kept when it goes on, and the complications and events switches off only for a literal
 * `false`.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  complicationsOn,
  complicationsPatch,
  failurePolicyAfter,
  failureResultsOn,
  progressiveEventsOn,
  progressiveEventsPatch,
} from '../src/ui/svelte/apps/manager/gathering-settings/gatheringModeToggles.js';

test('the failure switch is on unless the policy is never, junk reading as perRecord', () => {
  const readings = ['never', 'perRecord', 'always', 'junk', undefined].map(failureResultsOn);
  assert.deepEqual(readings, [false, true, true, true, true]);
});

test('turning the failure switch on writes perRecord only from never, and off writes never', () => {
  const on = ['never', 'perRecord', 'always', 'junk', undefined].map((p) =>
    failurePolicyAfter(p, true)
  );
  assert.deepEqual(on, ['perRecord', 'perRecord', 'always', 'perRecord', 'perRecord']);
  for (const policy of ['never', 'perRecord', 'always', 'junk']) {
    assert.equal(failurePolicyAfter(policy, false), 'never', policy);
  }
});

test('the complications switch is off only for a literal false, and writes a boolean', () => {
  const rules = [{}, null, { progressiveComplications: 0 }, { progressiveComplications: false }];
  assert.deepEqual(rules.map(complicationsOn), [true, true, true, false]);
  assert.deepEqual(complicationsPatch(true), { progressiveComplications: true });
  assert.deepEqual(complicationsPatch(false), { progressiveComplications: false });
});

test('the events switch is off only for a literal false, and writes a boolean', () => {
  const rules = [{}, null, { progressiveEvents: 0 }, { progressiveEvents: false }];
  assert.deepEqual(rules.map(progressiveEventsOn), [true, true, true, false]);
  assert.deepEqual(progressiveEventsPatch(true), { progressiveEvents: true });
  assert.deepEqual(progressiveEventsPatch(false), { progressiveEvents: false });
});
