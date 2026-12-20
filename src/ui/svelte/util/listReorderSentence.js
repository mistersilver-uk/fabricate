// The "this row moved" sentence over an injected `localize(key)`, so a list localizes it without
// reading the host. `position` is ONE-BASED. A caller's non-empty `template` wins over the key, its
// `{name}`, `{position}` and `{total}` filled; with no localizer or translation the English is drawn,
// because a key read aloud is worse than a wrong tongue.
import { fill } from '../../../utils/fillPlaceholders.js';

import { formatOrWith } from './localizeOrWith.js';

const REORDERED_KEY = 'FABRICATE.Admin.Manager.ListErgonomics.ReorderedAnnouncement';
const REORDERED_FALLBACK = 'Moved {name} to position {position} of {total}.';

export function reorderSentence(localize, name, position, total, template = '') {
  const data = {
    name: String(name || '').trim(),
    position: String(position),
    total: String(total),
  };
  if (typeof template === 'string' && template !== '') return fill(template, data);
  return formatOrWith(localize)(REORDERED_KEY, REORDERED_FALLBACK, data);
}
