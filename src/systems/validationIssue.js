/**
 * One recorded validation finding: a stable `code`, the data the message was built from
 * (`params`), and the English `message` rendered once at the site that found it.
 *
 * @param {string} code
 * @param {object} params
 * @param {string} message
 * @returns {{ code: string, params: object, message: string }}
 */
export function validationIssue(code, params, message) {
  return { code, params, message };
}

/** The `errors[]` rendering of recorded issues, de-duplicated by message in first-seen order. */
export function uniqueIssues(issues) {
  const seen = new Set();
  return issues.filter((issue) => {
    if (seen.has(issue.message)) return false;
    seen.add(issue.message);
    return true;
  });
}
