/**
 * A row's structure: one outline line per element of its recorded window, with what varies between
 * two captures of the same head (document ids, Svelte scope hashes, timestamps, id references)
 * normalised away, and a digest two captures compare. `structureOutline` is a `page.evaluate` body.
 */

import { createHash } from 'node:crypto';

/**
 * In-page: the window `root` in DOM order, one line per element: depth, tag, sorted classes, role,
 * `data-*`, labelling and interactive-state attributes with their values, own collapsed text and a
 * control's value. 16-character id tokens read `<id>`, timestamp text `<time>`, and the values of
 * id references are dropped.
 */
export function structureOutline(root) {
  const STATES = new Set([
    'disabled',
    'hidden',
    'checked',
    'selected',
    'type',
    'placeholder',
    'aria-label',
    'aria-hidden',
    'aria-selected',
    'aria-expanded',
    'aria-pressed',
    'aria-current',
    'aria-disabled',
  ]);
  const REFERENCES = new Set(['id', 'for', 'aria-controls', 'aria-labelledby', 'aria-describedby']);
  const TIMESTAMP = 'time, [datetime], [class*="timestamp"]';
  const ids = (text) => text.replaceAll(/\b[A-Za-z0-9]{16}\b/g, '<id>');
  const collapse = (text) => text.replaceAll(/\s+/g, ' ').trim();
  const top = document.querySelector(root);
  if (!top) return [];
  const lines = [];
  const visit = (element, depth) => {
    const parts = [String(depth), element.localName];
    const classes = [...element.classList]
      .map((name) => name.replace(/^svelte-[a-z0-9]+$/, 'svelte-<hash>'))
      .sort((left, right) => left.localeCompare(right));
    if (classes.length > 0) parts.push(`.${classes.join('.')}`);
    const names = element.getAttributeNames().sort((left, right) => left.localeCompare(right));
    for (const name of names) {
      const value = element.getAttribute(name);
      if (REFERENCES.has(name)) parts.push(name);
      else if (name === 'role' || name.startsWith('data-') || STATES.has(name)) {
        parts.push(`${name}=${JSON.stringify(ids(value))}`);
      }
    }
    if (['input', 'textarea', 'select'].includes(element.localName)) {
      parts.push(`value=${JSON.stringify(ids(String(element.value ?? '')))}`);
    }
    const inTimestamp = element.parentElement?.closest(TIMESTAMP);
    const own = [...element.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent)
      .join(' ');
    let text = collapse(own);
    if (element.matches(TIMESTAMP)) text = '<time>';
    else if (inTimestamp && top.contains(inTimestamp)) text = '';
    if (text) parts.push(JSON.stringify(ids(text)));
    lines.push(parts.join(' '));
    for (const child of element.children) visit(child, depth + 1);
  };
  visit(top, 0);
  return lines;
}

/** The structure file's text: the outline, then each recorded dialog with its ids read `<id>`. */
export function structureText(lines, dialogs = []) {
  const shown = dialogs.map((text) => String(text).replaceAll(/\b[A-Za-z0-9]{16}\b/g, '<id>'));
  return [...lines, ...shown.map((text) => `dialog ${JSON.stringify(text)}`), ''].join('\n');
}

/** sha256 hex over the outline and the row's recorded dialogs. */
export function structureDigest(lines, dialogs = []) {
  return createHash('sha256').update(structureText(lines, dialogs)).digest('hex');
}

/**
 * What separates two captures, each `{ [rowId]: digest }` over its reached rows: a row reached on
 * one side only (`side` `'left'` or `'right'`), or a row whose digests differ (`side` `'both'`).
 */
export function structureDifferences(left, right) {
  const differences = [];
  const ids = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort((a, b) =>
    a.localeCompare(b)
  );
  for (const id of ids) {
    if (!(id in right)) differences.push({ id, side: 'left' });
    else if (!(id in left)) differences.push({ id, side: 'right' });
    else if (left[id] !== right[id]) differences.push({ id, side: 'both' });
  }
  return differences;
}
