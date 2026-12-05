/** The Check Name (issue 3210): the crafting routed check's optional display name, at most this many code points. */
export const CHECK_NAME_MAX_LENGTH = 60;

/**
 * The name with format characters (`\p{Cf}`) removed, whitespace runs collapsed and trimmed, cut
 * to 60 code points so an astral character stays whole; `''` when nothing visible is left.
 */
export function normalizeCheckName(value) {
  if (typeof value !== 'string') return '';
  const visible = value
    .replaceAll(/\p{Cf}/gu, '')
    .replaceAll(/\s+/gu, ' ')
    .trim();
  return [...visible].slice(0, CHECK_NAME_MAX_LENGTH).join('').trim();
}

/**
 * `draft` with `name` stored exactly as typed (so a space mid-word survives editing) as its first
 * key, matching the clone, or with no `name` key at all when it is blank. Never mutates `draft`.
 * Persistence normalizes the name through `normalizeCheckName`.
 */
export function withCheckName(draft, name) {
  const { name: _previous, ...rest } = draft ?? {};
  return typeof name === 'string' && name.trim() ? { name, ...rest } : rest;
}
