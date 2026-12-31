/** The row a player's result box states a summed check's roll in, for the roller's own eyes. */
import { checkDiceLine } from './checkDiceLine.js';
import { rollWithheld } from './checkEvidenceRows.js';

const ROLLED = 'FABRICATE.Check.Evidence.Rolled';

/**
 * `{ id: 'rolled', label, text }`: the dice, their terms and the total, or the total alone for a
 * record without its formula. Null for a secret or blind roll, a count, or a check that never rolled.
 */
export function rolledRow(display, localize = (key) => key) {
  const total = display?.evidence?.total ?? null;
  if (total === null || rollWithheld(display) || display.evaluation?.product === 'count') {
    return null;
  }
  return {
    id: 'rolled',
    label: localize(ROLLED) ?? ROLLED,
    text: checkDiceLine(display, localize) || String(total),
  };
}
