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
