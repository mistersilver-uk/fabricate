import { fill } from '../../../utils/fillPlaceholders.js';
import { localizeWith } from '../../../utils/localizeWithFallback.js';

/**
 * `localizeOr` over an injected `localize(key)`, the `APP_LOCALIZER` context a root hands its tree,
 * so a component localizes without reading the host: `(key, fallback, data) => text`. A missing
 * localizer, key or translation draws `fallback ?? key`, and `data` fills the `{name}` placeholders.
 *
 * @param {((key: string) => string) | undefined} localize
 * @returns {(key: string, fallback?: string, data?: Record<string, unknown> | null) => string}
 */
export function localizeOrWith(localize) {
  return (key, fallback, data = null) => {
    const template = key
      ? localizeWith(localize, key, undefined, fallback ?? key)
      : (fallback ?? '');
    return data == null ? template : fill(template, data);
  };
}

/**
 * `localizeOrWith` that hands `data` to `localize(key, data)` as well, as the root's localizer
 * formats it, so a localizer that reads `data` and one that does not both draw the filled sentence.
 * The sentence is filled once: what a localizer formatted is drawn as it is, and only an unformatted
 * template is filled, so a value holding `{position}` text is never filled again.
 *
 * @param {((key: string, data?: Record<string, unknown>) => string) | undefined} localize
 * @returns {(key: string, fallback?: string, data?: Record<string, unknown> | null) => string}
 */
export function formatOrWith(localize) {
  return (key, fallback, data = null) => {
    const template = localizeWith(localize, key, undefined, fallback ?? key);
    if (data == null) return template;
    const formatted = localizeWith(localize, key, data, fallback ?? key);
    return formatted === template ? fill(template, data) : formatted;
  };
}

/**
 * A caller's own copy for one string, else the localized one: `labels[member]` when it is a
 * non-empty string, its `{name}` placeholders filled from `data`, else `localizeOr(key, fallback,
 * data)`. A published mount has no localizer, so its caller's `labels` are the only copy it draws.
 */
export function labelOr(labels, localizeOr, member, key, fallback, data = null) {
  const own = labels?.[member];
  if (typeof own !== 'string' || own === '') return localizeOr(key, fallback, data);
  return data == null ? own : fill(own, data);
}
