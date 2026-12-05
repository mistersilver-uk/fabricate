/** The Check Name (issue 3210): the crafting routed check's optional display name. */

/** The longest Check Name kept; a longer one is cut, never refused. */
export const CHECK_NAME_MAX_LENGTH = 60;

/** A routed check's display name, trimmed and capped, or `''` when it is not a non-blank string. */
export function normalizeCheckName(value) {
  if (typeof value !== 'string') return '';
  return [...value.trim()].slice(0, CHECK_NAME_MAX_LENGTH).join('').trim();
}
