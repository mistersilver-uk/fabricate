/**
 * `DataTable`'s declarative cells: the cell kinds a column names, the chip and action shapes it
 * reads from a row, and the ids it writes on a row's action buttons. Plain data in, plain data out,
 * but for `rowsDrawnReporter`, which schedules the table's drawn callback.
 */

import { isPlainObject, trimString } from '../../../utils/scalars.js';

export const CELL_KINDS = Object.freeze([
  'text',
  'chip',
  'figure',
  'actions',
  'progress',
  'identity',
]);

/** The table widths below which a column's `hideBelow` stops drawing it; any other value is none. */
export const HIDE_BELOW_RUNGS = Object.freeze([480, 640, 900, 1024]);

/** Chip's tones a companion may pass, which a chip cell draws; any other draws the untoned chip. */
export const CHIP_CELL_TONES = Object.freeze([
  'positive',
  'warning',
  'info',
  'danger',
  'neutral',
  'accent',
]);

/** `FillBar`'s semantic tones a progress bar may take; any other draws `FillBar`'s own default. */
export const PROGRESS_CELL_TONES = Object.freeze([
  'success',
  'warning',
  'danger',
  'info',
  'accent',
  'neutral',
]);

/** The bars a progress cell draws before it counts the rest as "+N more". */
export const PROGRESS_CELL_BARS = 3;

const written = (value) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const filled = (value) => written(value).trim() !== '';

/** The kind a column draws: one of `CELL_KINDS`, `text` for anything else. */
export function cellKind(column) {
  return CELL_KINDS.includes(column?.cell) ? column.cell : 'text';
}

/**
 * A column's `hideBelow` rung, or 0 for an unlisted value, for the row header and for the first
 * column at `index` 0, which are never hidden: the first cell draws the row's left padding and its
 * selected or toned bar, and the table always keeps one column.
 */
export function hideBelowOf(column, index) {
  if (index === 0 || column?.rowHeader) return 0;
  return HIDE_BELOW_RUNGS.includes(column?.hideBelow) ? column.hideBelow : 0;
}

/** The class a column's `hideBelow` rung writes on its `col`, header and cells; undefined for none. */
export const hideBelowClass = (column, index) =>
  hideBelowOf(column, index) ? `is-hide-below-${hideBelowOf(column, index)}` : undefined;

/** Foundry's video extensions: an actor's art may be one, which no image tile can draw. */
const VIDEO_ART = /\.(?:webm|mp4|m4v|ogv|ogg|mov)$/iu;
const drawableArt = (art) => (VIDEO_ART.test(art.replace(/[?#].*$/u, '')) ? '' : art);

/**
 * An identity cell's value, `{ label, sub, art, icon }`, each a trimmed string, '' when blank or not
 * text, and `art` '' for a video, which draws the fallback; `null` when it is not a plain object with
 * a label, so it draws nothing.
 */
export function identityCell(value) {
  if (!isPlainObject(value) || !filled(value.label)) return null;
  return {
    label: written(value.label).trim(),
    sub: filled(value.sub) ? written(value.sub).trim() : '',
    art: drawableArt(trimString(value.art)),
    icon: trimString(value.icon),
  };
}

/**
 * A chip cell's value as `{ text, tone, icon }`, a bare string or number as its text; `null` when
 * its text is blank, so it draws nothing, a glyph alone included, which would name nothing.
 */
export function chipCell(value) {
  const chip = isPlainObject(value) ? value : { text: value };
  const label = filled(chip.text) ? written(chip.text) : '';
  const icon = typeof chip.icon === 'string' ? chip.icon.trim() : '';
  if (!label) return null;
  return { text: label, tone: CHIP_CELL_TONES.includes(chip.tone) ? chip.tone : '', icon };
}

/**
 * A chip cell's value, or a text cell's `chip`, as the chips it draws in order: an array read item by
 * item, anything else as one chip, each as `chipCell` reads it and a chip that draws nothing dropped.
 */
export function chipsCell(value) {
  return (Array.isArray(value) ? value : [value]).map(chipCell).filter(Boolean);
}

/**
 * A text cell's value as `{ text, chips, sub }`: a plain object's `text` as written, '' when it is not
 * text, its `chip` read by `chipsCell` and its `sub` trimmed, '' when blank; any other value is the
 * text itself, with no chip and no second line.
 */
export function textCell(value) {
  if (!isPlainObject(value)) return { text: value ?? '', chips: [], sub: '' };
  const sub = filled(value.sub) ? written(value.sub).trim() : '';
  return { text: written(value.text), chips: chipsCell(value.chip), sub };
}

const ALIGN_CLASSES = Object.freeze({ center: 'is-align-center', end: 'is-align-end' });
/** A figure and an actions cell sit at the column's end unless the column says otherwise. */
const END_KINDS = new Set(['figure', 'actions']);

/** The classes a column writes on its header and cells: `base`, its alignment, face, kind and rung. */
export function cellClass(base, column, at) {
  const kind = cellKind(column);
  const align = column.align ?? (END_KINDS.has(kind) ? 'end' : '');
  const mono = column.mono || kind === 'figure';
  const muted = kind === 'text' && column.muted === true;
  const flags = [mono && 'is-mono', kind === 'actions' && 'is-actions', muted && 'is-muted'];
  return [base, ALIGN_CLASSES[align], ...flags, hideBelowClass(column, at)]
    .filter(Boolean)
    .join(' ');
}

/** A figure cell's text: a string or a number as written, anything else blank. */
export const figureCell = written;

/**
 * An actions cell's value as the actions it draws, each `{ id, label, ariaLabel, icon, role,
 * disabled, disabledReason, description }`, `ariaLabel` the name that replaces `label` when it is text, else '': an item that is not a plain object, or has a blank `id` or `label`, is dropped,
 * and so is a later action whose id's text form, `String(id)`, an earlier one already holds.
 * `description` is the action's own description, '' when blank, which an unavailable action's reason replaces.
 */
export function actionsCell(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter((action) => isPlainObject(action) && filled(action.id) && filled(action.label))
    .filter((action) => {
      const key = String(action.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((action) => ({
      id: action.id,
      label: written(action.label),
      ariaLabel: typeof action.ariaLabel === 'string' ? action.ariaLabel.trim() : '',
      icon: typeof action.icon === 'string' ? action.icon : '',
      role: typeof action.role === 'string' ? action.role : '',
      disabled: action.disabled === true,
      disabledReason: action.disabled === true ? written(action.disabledReason) : '',
      description: filled(action.description) ? written(action.description) : '',
    }));
}

const unit = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/**
 * A bar's `tag`, `{ label, title, tone }`: null when its `label` is blank, a blank `title` is '',
 * and a `tone` outside the chip cell's tones is `neutral`.
 */
const tagOf = (tag) =>
  isPlainObject(tag) && filled(tag.label)
    ? {
        label: written(tag.label),
        title: filled(tag.title) ? written(tag.title) : '',
        tone: CHIP_CELL_TONES.includes(tag.tone) ? tag.tone : 'neutral',
      }
    : null;

const barsOf = (value) =>
  (Array.isArray(value?.bars) ? value.bars : [])
    .filter((bar) => isPlainObject(bar) && filled(bar.label))
    .map((bar) => ({
      label: written(bar.label),
      value: unit(bar.value),
      tone: PROGRESS_CELL_TONES.includes(bar.tone) ? bar.tone : '',
      tag: tagOf(bar.tag),
    }));

/**
 * A progress cell's value, `{ bars: [{ label, value, tone, tag }], more, empty }`, as the bars it draws and the
 * count it leaves to "+N more". Each bar's `value` is clamped to 0..1 and drawn as `percent`, 0..100,
 * a bar with a blank `label` is dropped because it would name nothing, a `tag` is
 * `{ label, title, tone }` or null, `empty` is the caller's text for a cell with no bar ('' when
 * blank), and only the first three are drawn, so `more` is the caller's own `more` (a whole
 * number, else 0) plus the bars left undrawn.
 */
export function progressCell(value) {
  const bars = barsOf(value);
  const own = Number.isSafeInteger(value?.more) && value.more > 0 ? value.more : 0;
  return {
    bars: bars
      .slice(0, PROGRESS_CELL_BARS)
      .map((bar) => ({ ...bar, percent: Math.round(bar.value * 100) })),
    more: own + Math.max(0, bars.length - PROGRESS_CELL_BARS),
    empty: filled(value?.empty) ? written(value.empty) : '',
  };
}

const SAFE = /[A-Za-z0-9]/;
const encoder = new TextEncoder();

/**
 * One id part, each UTF-8 byte of a character outside `[A-Za-z0-9]` written `_XX` in upper hex, the
 * underscore included, so two distinct parts never encode alike and the result needs no escaping
 * in a CSS selector.
 */
export function encodeIdPart(value) {
  let encoded = '';
  for (const character of String(value)) {
    if (SAFE.test(character)) {
      encoded += character;
      continue;
    }
    for (const byte of encoder.encode(character)) {
      encoded += `_${byte.toString(16).toUpperCase().padStart(2, '0')}`;
    }
  }
  return encoded;
}

/** The id of one row's action button: `<stem>-<row key>-<action id>`, both parts encoded. */
export function actionElementId(stem, rowKey, actionId) {
  return `${stem}-${encodeIdPart(rowKey)}-${encodeIdPart(actionId)}`;
}

/**
 * `rows` with each row's `data`, the attributes `DataTable` spreads on its `<tr>`, set from
 * `attributes(row, index)` over any the row already holds; each row is a shallow copy.
 */
export function withRowData(rows, attributes) {
  return rows.map((row, index) => ({ ...row, data: { ...row?.data, ...attributes(row, index) } }));
}

const sameKeys = (a, b) => a.length === b.length && a.every((key, at) => Object.is(key, b[at]));

/**
 * A table's drawn-callback reporter, `(callback, keysOf) => cancel`. With no function in `callback`
 * it does no work and forgets what it reported, so a callback given later hears the rows then drawn.
 * Otherwise it reads `keysOf()` and queues `callback(keys)` on the microtask queue, after the flush
 * that drew them and outside any effect, unless those keys, in order, are the ones last reported; the
 * cancel it returns, which an effect hands back, drops a call a redraw or a destroy overtakes.
 */
export function rowsDrawnReporter() {
  let reported = null;
  return (callback, keysOf) => {
    if (typeof callback !== 'function') {
      reported = null;
      return;
    }
    const keys = keysOf();
    if (reported && sameKeys(reported, keys)) return;
    let pending = true;
    queueMicrotask(() => {
      if (!pending) return;
      reported = keys;
      callback(keys);
    });
    return () => {
      pending = false;
    };
  };
}
