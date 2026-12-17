import assert from 'node:assert/strict';

/**
 * The issue for `code` names `entityId`, carries a headless message that is not the bare code,
 * and no other code's issue in the same report words its message alike.
 */
export function assertHeadlessIssueMessage(issues, code, entityId) {
  const issue = issues.find((entry) => entry.code === code);
  assert.equal(issue?.entityId, entityId);
  assert.ok(issue.message && issue.message !== code, 'a headless message, not the bare code');
  const others = issues.filter((entry) => entry.code !== code);
  assert.ok(
    others.every(({ message }) => message !== issue.message),
    'no other code words it alike'
  );
}
