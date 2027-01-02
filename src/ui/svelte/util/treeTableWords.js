/**
 * `TreeTable`'s own words over an injected `localizeOr(key, fallback, data)`: a caller's non-blank
 * template wins, filled with the same data, else the localized default.
 */
import { fill } from '../../../utils/fillPlaceholders.js';

import { countTemplateFor } from './treeTableRows.js';

/** `value` when it is a non-blank string, else `''`. */
export const ownText = (value) => (typeof value === 'string' && value.trim() !== '' ? value : '');

/** Each word's complete key and its English default, by name. */
const WORDS = Object.freeze({
  Check: ['FABRICATE.Common.TreeTable.Check', 'Included'],
  Locked: ['FABRICATE.Common.TreeTable.Locked', 'Locked'],
  ChildCount: ['FABRICATE.Common.TreeTable.ChildCount', '{count} children'],
  ChildCountOne: ['FABRICATE.Common.TreeTable.ChildCountOne', '{count} child'],
  Expand: ['FABRICATE.Common.TreeTable.Expand', 'Show the children of {name}'],
  Collapse: ['FABRICATE.Common.TreeTable.Collapse', 'Hide the children of {name}'],
  InParent: ['FABRICATE.Common.TreeTable.InParent', 'In {parent}'],
  DropTop: [
    'FABRICATE.Common.TreeTable.DropTop',
    'Drop here to make {name} the last top-level row',
  ],
  DropTopHead: [
    'FABRICATE.Common.TreeTable.DropTopHead',
    'Drop here to make {name} a top-level row',
  ],
  DropTopRefused: [
    'FABRICATE.Common.TreeTable.DropTopRefused',
    '{name} is already the last top-level row',
  ],
  Grip: ['FABRICATE.Common.TreeTable.Grip', 'Drag to move'],
});

export function treeTableWords(localizeOr) {
  const word = (name, template = '', data = null) => {
    const own = ownText(template);
    if (own) return data ? fill(own, data) : own;
    const [key, fallback] = WORDS[name];
    return localizeOr(key, fallback, data);
  };
  return {
    word,
    /** A parent's child count: the caller's `{count}` or `{ one, other }` template, else localized. */
    childCount(total, template) {
      const own = countTemplateFor(template, total);
      return fill(own || word(total === 1 ? 'ChildCountOne' : 'ChildCount'), { count: total });
    },
    chevronName: (name, open) => word(open ? 'Collapse' : 'Expand', '', { name }),
  };
}

/**
 * A figure's reading from its column's `cellLabel` by the figure's count: `{count}` the drawn
 * figure with the words around it hidden, or a bare template read after it; a blank figure reads
 * none. A function `(value, row)` gives the whole reading, with `spoken` set so the drawn figure is
 * hidden from assistive technology.
 */
export function figureWords(cellLabel, value, row = {}) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { before: '', after: '' };
  }
  if (typeof cellLabel === 'function') {
    const spoken = ownText(cellLabel(value, row));
    return spoken ? { before: '', after: spoken, spoken: true } : { before: '', after: '' };
  }
  const template = ownText(countTemplateFor(cellLabel, Number(value)));
  if (!template) return { before: '', after: '' };
  const at = template.indexOf('{count}');
  if (at === -1) return { before: '', after: ` ${template}` };
  return { before: template.slice(0, at), after: template.slice(at + '{count}'.length) };
}
