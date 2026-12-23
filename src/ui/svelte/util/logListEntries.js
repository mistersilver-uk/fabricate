/**
 * `LogList`'s readings of an entry's members: its actions, chip runs, tag, detail lines and
 * glyphs, each built from the shared `dataTableCells.js` readers so the list and the table read a
 * chip or an action alike. Pure: nothing here touches the DOM or the localizer.
 */
import { trimString } from '../../../utils/scalars.js';

import { actionsCell, chipCell } from './dataTableCells.js';

/** The outcome chip's tone for each outcome `tone`; any other draws the secondary chip. */
export const OUTCOME_TONES = Object.freeze({
  success: 'positive',
  danger: 'danger',
  warning: 'warning',
  info: 'info',
});

/** The outcome's glyph class, or none for an icon that is not a non-blank string. */
export const glyphOf = (icon) =>
  typeof icon === 'string' && icon.trim() !== '' ? `fas ${icon.trim()}` : undefined;

/** Font Awesome classes for a glyph named bare, as `fa-eye`, or in full; blank draws none. */
export const classesOf = (icon) => {
  const glyph = typeof icon === 'string' ? icon.trim() : '';
  return /\s/u.test(glyph) || glyph === '' ? glyph : `fas ${glyph}`;
};

/** An entry's data actions, its own `actions` over the list's; `null` where neither is a list. */
export function actionsOf(entry, rowActions) {
  const source = Array.isArray(entry.actions) ? entry.actions : rowActions;
  return Array.isArray(source)
    ? actionsCell(source).map((item) => ({ ...item, icon: classesOf(item.icon) }))
    : null;
}

/** A chip run's drawable chips, each `chipCell`'s reading of `{ label, icon, tone }` with `struck`. */
export const chipRun = (items) =>
  (Array.isArray(items) ? items : []).flatMap((chip) => {
    const read = chipCell({ text: chip?.label, tone: chip?.tone, icon: classesOf(chip?.icon) });
    if (!read) return [];
    const struck = chip.struck === true;
    return [{ ...read, struck, struckLabel: struck ? trimString(chip.struckLabel) : '' }];
  });

/** The entry's inline tag beside its name, or `null`; its `title` is a plain-text hint. */
export function tagOf(entry) {
  const [read] = chipRun([entry.tag]);
  return read
    ? { ...read, title: typeof entry.tag.title === 'string' ? entry.tag.title : '' }
    : null;
}

/** The entry's detail lines, each a kicker `label` over a `text` sentence or a chip run. */
export const detailsOf = (entry) =>
  (Array.isArray(entry.details) ? entry.details : [])
    .map((detail) => ({
      label: trimString(detail?.label),
      text: trimString(detail?.text),
      chips: chipRun(detail?.chips),
    }))
    .filter((detail) => detail.text || detail.chips.length > 0);

/** The token each ink a divided entry's bare glyph takes; any other draws the sheet's secondary ink. */
const GLYPH_INKS = Object.freeze({
  success: 'var(--fab-success-text)',
  danger: 'var(--fab-danger-text)',
  warning: 'var(--fab-warning-text)',
  info: 'var(--fab-info-text)',
  accent: 'var(--fab-accent-text)',
});

/** A divided entry's glyph colour, `undefined` for `neutral` or an ink outside the set. */
export const glyphInkOf = (ink) =>
  typeof ink === 'string' && Object.hasOwn(GLYPH_INKS, ink) ? GLYPH_INKS[ink] : undefined;

/** An icon action's tooltip, its only visible name: an unavailable one adds its reason. */
export const iconTooltipOf = (item, localizeOr) =>
  item.disabledReason
    ? localizeOr('FABRICATE.Common.DataTable.ActionTooltip', '{name} — {reason}', {
        name: item.label,
        reason: item.disabledReason,
      })
    : undefined;

const OPENING_KEYS = Object.freeze(['Enter', ' ', 'Spacebar']);

/** An open control's key press: Enter and Space open it, and nothing else does. */
export function openOnKey(event, open) {
  if (!OPENING_KEYS.includes(event.key)) return;
  event.preventDefault();
  open();
}
