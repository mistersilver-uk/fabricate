import assert from 'node:assert/strict';
import test from 'node:test';

import { HISTORY_EFFECT_CODES } from '../src/systems/runHistoryEvidence.js';
import {
  VERSIONED_REFUSAL_CODES,
  versionedErrorFailure,
} from '../src/systems/versionedCommandResults.js';

const failing = (code) => Object.assign(new Error('It broke'), { code, reason: 'why' });

test('versionedErrorFailure keeps a declared code with the reason and message', () => {
  const declared = [
    ...Object.values(VERSIONED_REFUSAL_CODES),
    ...Object.values(HISTORY_EFFECT_CODES),
  ];
  for (const code of declared) {
    const failure = versionedErrorFailure(failing(code), 'fallback');
    assert.equal(failure.code, code);
    assert.equal(failure.reason, 'why');
    assert.equal(failure.message, 'It broke');
  }
});

test('versionedErrorFailure drops a code that is not declared, keeping the reason and message', () => {
  const failure = versionedErrorFailure(failing('SOME_OTHER_CODE'), 'fallback');
  assert.ok(!('code' in failure));
  assert.equal(failure.reason, 'why');
  assert.equal(failure.message, 'It broke');
  assert.equal(failure.success, false);
});

test('the versioned refusal codes keep their stable values', () => {
  assert.deepEqual(
    { ...VERSIONED_REFUSAL_CODES },
    {
      ALCHEMY_SYSTEM_UNAVAILABLE: 'ALCHEMY_SYSTEM_UNAVAILABLE',
      COMPONENT_SOURCES_CHANGED: 'COMPONENT_SOURCES_CHANGED',
      RESTORE_SOURCE_OUT_OF_REACH: 'RESTORE_SOURCE_OUT_OF_REACH',
      STAGE_ALREADY_STARTED: 'STAGE_ALREADY_STARTED',
      STAGE_NOT_STARTED: 'STAGE_NOT_STARTED',
      STALE_ALCHEMY_SUBMISSION: 'STALE_ALCHEMY_SUBMISSION',
    }
  );
});
