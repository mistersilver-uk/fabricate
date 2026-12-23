/**
 * The words Manage and the config panel use for an Extension Interactable whose kind cannot drive
 * it: a short chip, the full sentence behind it, and the hook that names the state. A row that is
 * ready, or a library row, has none.
 */

import { localizeOr } from '../../util/localizeOr.js';

// Each state's hook, then its chip and its sentence, each as a whole key and its fallback.
const STATES = Object.freeze({
  kindOff: [
    'kind-off',
    ['FABRICATE.Canvas.Manage.Kind.NotActiveChip', 'Not active'],
    [
      'FABRICATE.Canvas.Manage.Kind.NotActive',
      "{module} isn't active, so this can't prompt anyone. You can still delete it.",
    ],
  ],
  unreadable: [
    'unreadable',
    ['FABRICATE.Canvas.Manage.Kind.UnreadableChip', "Can't be read"],
    [
      'FABRICATE.Canvas.Manage.Kind.Unreadable',
      "{module} didn't answer, so Fabricate can't check this entry.",
    ],
  ],
  missing: [
    'missing',
    ['FABRICATE.Canvas.Manage.Kind.EntryMissingChip', 'Entry missing'],
    ['FABRICATE.Canvas.Manage.Kind.EntryMissing', 'This {label} entry no longer exists.'],
  ],
});

/** `{ hook, chip, sentence }` for a kind that is off, unreadable or no longer lists the entry. */
export function kindStatusCopy(kind) {
  const state = Object.hasOwn(STATES, kind?.status ?? '') ? STATES[kind.status] : null;
  if (!state) return null;
  const [hook, [chipKey, chip], [sentenceKey, sentence]] = state;
  const data = { module: kind.moduleName ?? '', label: kind.label ?? '' };
  return {
    hook,
    chip: localizeOr(chipKey, chip),
    sentence: localizeOr(sentenceKey, sentence, data),
  };
}

/**
 * The config panel's linked fact and Status for an Extension Interactable: `{ value, status }`,
 * where `value` is the entry's name when the kind lists it, and `status` is the warning that
 * replaces every activation gate, or null when the kind can drive the row. Null for a library row.
 */
export function kindFacts(kind) {
  if (!kind) return null;
  if (kind.status === 'ready') return { value: kind.entry?.name ?? '', status: null };
  const copy = kindStatusCopy(kind);
  const value =
    kind.status === 'kindOff'
      ? localizeOr('FABRICATE.Canvas.Interactable.Config.Kind.NotAvailable', 'Not available')
      : copy.chip;
  return { value, status: copy.chip };
}
