/** The Check Name (issue 3210): the crafting routed check's optional display name. */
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

/** `draft` with `name` as typed as its first key, matching the clone, or without it when blank. */
export function withCheckName(draft, name) {
  const { name: _previous, ...rest } = draft ?? {};
  return typeof name === 'string' && name.trim() ? { name, ...rest } : rest;
}
