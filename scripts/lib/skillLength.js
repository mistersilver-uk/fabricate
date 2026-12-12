/** The SKILL.md core limit `.agents/skills/README.md` states. */
export const SKILL_LINE_LIMIT = 150;

/**
 * `{ code: 'skill-too-long', path, lines, limit }` when a SKILL.md exceeds the README's limit, else
 * `null`. One trailing newline is not a line, a blank last line is, and CRLF counts as LF.
 */
export function skillLengthViolation(path, text) {
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/).length;
  return lines > SKILL_LINE_LIMIT
    ? { code: 'skill-too-long', path, lines, limit: SKILL_LINE_LIMIT }
    : null;
}
