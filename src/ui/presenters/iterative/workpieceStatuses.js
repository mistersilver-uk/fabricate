/**
 * What a player reads of a workpiece's Workpiece Statuses (issue 3089, D-7): the statuses row's
 * chips, one per active status in library order, and the sentences a session's result says of the
 * statuses it applied, removed or ended. A status is never hidden from a player.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

const K = Object.freeze({
  stacked: 'FABRICATE.App.Journal.Iterative.Statuses.Stacked',
  left: 'FABRICATE.App.Journal.Iterative.Statuses.Left',
  leftOne: 'FABRICATE.App.Journal.Iterative.Statuses.LeftOne',
  named: 'FABRICATE.App.Journal.Iterative.Statuses.Named',
  appliedFor: 'FABRICATE.App.Journal.Iterative.Statuses.AppliedFor',
  appliedOne: 'FABRICATE.App.Journal.Iterative.Statuses.AppliedOne',
  appliedUntil: 'FABRICATE.App.Journal.Iterative.Statuses.AppliedUntil',
  removed: 'FABRICATE.App.Journal.Iterative.Statuses.Removed',
  ended: 'FABRICATE.App.Journal.Iterative.Statuses.Ended',
});

/** `text` trimmed and ending in sentence punctuation: a "." is added only when none ends it. */
export function asSentence(text) {
  const words = typeof text === 'string' ? text.trim() : '';
  return !words || /[.!?…]$/u.test(words) ? words : `${words}.`;
}

/** "{text}. {description}" for a chip's accessible name, or `''` without a description. */
export const namedChip = (text, description, localize) =>
  description ? localize(K.named, { text, description: asSentence(description) }) : '';

function chipText(entry, row, localize) {
  const label = entry.label || entry.id;
  const status =
    (entry.maxStacks ?? 1) > 1 ? localize(K.stacked, { status: label, stacks: row.stacks }) : label;
  if (row.remaining === null || row.remaining === undefined) return status;
  return row.remaining === 1
    ? localize(K.leftOne, { status })
    : localize(K.left, { status, n: row.remaining });
}

/**
 * `null` when the run's terms define no status, so no row is drawn; else one chip per active
 * status in `termsStatuses` order, `{ statusId, text, title, ariaLabel }`, its description the
 * `title` and the end of its `ariaLabel`.
 */
export function workpieceStatusChips(state, termsStatuses, localize) {
  const library = arrayOrEmpty(termsStatuses).filter((entry) => typeof entry?.id === 'string');
  if (library.length === 0) return null;
  const active = new Map(arrayOrEmpty(state?.statuses).map((row) => [row?.statusId, row]));
  return library
    .filter((entry) => active.has(entry.id))
    .map((entry) => {
      const words = chipText(entry, active.get(entry.id), localize);
      const description = typeof entry.description === 'string' ? entry.description : '';
      return {
        statusId: entry.id,
        text: words,
        title: description,
        ariaLabel: namedChip(words, description, localize),
      };
    });
}

function changeKey({ change, remaining }) {
  if (change === 'removed') return K.removed;
  if (change === 'ended') return K.ended;
  if (change !== 'applied') return null;
  if (remaining === null || remaining === undefined) return K.appliedUntil;
  return remaining === 1 ? K.appliedOne : K.appliedFor;
}

/** One sentence per `statusChanges` row, in order, naming the status through `labels.status`. */
export function statusChangeSentences(changes, labels, localize) {
  return arrayOrEmpty(changes).flatMap((row) => {
    const key = changeKey(row ?? {});
    const status = labels.status?.(row?.statusId);
    return key && status ? [localize(key, { status, n: row.remaining })] : [];
  });
}
