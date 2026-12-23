/**
 * The stable codes the Foundry smoke's Tool Studio refusals and the published-component exclusion
 * ratchet carry keep their values, and every exclusion code renders a failure naming its path, so
 * a rename or a broken template fails here rather than reading `undefined` in a real run.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TOOL_STUDIO_REFUSAL_CODES } from '../scripts/foundry-smoke/pageOps/toolStudioCodes.mjs';

import {
  EXCLUSION_FAILURE_CODES,
  renderExclusionIssue,
} from './helpers/publishedComponentExclusionIssues.js';

test('each Tool Studio refusal code is its own name', () => {
  const entries = Object.entries(TOOL_STUDIO_REFUSAL_CODES);
  assert.ok(entries.length > 0);
  for (const [key, value] of entries) assert.equal(value, key);
  assert.ok(Object.isFrozen(TOOL_STUDIO_REFUSAL_CODES));
});

test('the exclusion failure codes keep their stable values', () => {
  assert.deepEqual(
    { ...EXCLUSION_FAILURE_CODES },
    {
      EXCLUSIONS_MISSING: 'EXCLUSIONS_MISSING',
      REASON_MALFORMED: 'REASON_MALFORMED',
      PART_OF_NOT_A_ROW: 'PART_OF_NOT_A_ROW',
      LISTED_TWICE: 'LISTED_TWICE',
      LISTED_AND_PUBLISHED: 'LISTED_AND_PUBLISHED',
      LISTED_NOT_A_CANDIDATE: 'LISTED_NOT_A_CANDIDATE',
      LISTED_FAILS_STATIC_RULE: 'LISTED_FAILS_STATIC_RULE',
      PUBLISHABLE_UNACCOUNTED: 'PUBLISHABLE_UNACCOUNTED',
    }
  );
});

test('every exclusion code renders a failure naming its path and what it carries', () => {
  const issue = { path: 'path-sample', part: 'part-sample', rule: 'rule-sample' };
  for (const code of Object.values(EXCLUSION_FAILURE_CODES)) {
    const failure = renderExclusionIssue({ ...issue, code });
    assert.ok(failure.includes(issue.path), `${code} names its path`);
    assert.doesNotMatch(failure, /undefined|\[object/, `${code} renders every field it reads`);
  }
  const partOf = renderExclusionIssue({
    ...issue,
    code: EXCLUSION_FAILURE_CODES.PART_OF_NOT_A_ROW,
  });
  assert.ok(partOf.includes(issue.part));
  const rule = renderExclusionIssue({
    ...issue,
    code: EXCLUSION_FAILURE_CODES.LISTED_FAILS_STATIC_RULE,
  });
  assert.ok(rule.includes(issue.rule));
});
