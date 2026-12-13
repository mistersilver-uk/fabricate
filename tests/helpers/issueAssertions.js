import assert from 'node:assert/strict';

/**
 * An `assert.rejects` validator that passes when the thrown error recorded an issue with this
 * `code` whose `params` contain every given entry.
 *
 * @param {string} code
 * @param {object} [params]
 * @returns {(error: any) => true}
 */
export function hasIssue(code, params = {}) {
  return (error) => {
    assert.ok(Array.isArray(error?.issues), 'error carries issues');
    const found = error.issues.some(
      (issue) =>
        issue.code === code &&
        Object.entries(params).every(([k, v]) => deepEq(issue.params?.[k], v))
    );
    assert.ok(found, `expected an issue ${code} ${JSON.stringify(params)}`);
    return true;
  };
}

function deepEq(a, b) {
  try {
    assert.deepStrictEqual(a, b);
    return true;
  } catch {
    return false;
  }
}
