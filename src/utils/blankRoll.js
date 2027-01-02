/**
 * A Rolled amount with no roll: the GM opened Rolled and typed nothing, or cleared what they typed.
 * The draft keeps that blank so it never turns into a fixed amount unseen, and every editor that
 * offers Rolled refuses to save while one is left. Stored data is not read through here: a blank
 * roll an import or an old world holds loads, as before, as the fixed amount stored beside it.
 */

/** The keys a Rolled amount's roll is written under: a result's amount and a choice's count. */
const ROLL_KEYS = ['quantityFormula', 'awardCountFormula'];

/** Whether `formula` is a roll left blank: a string with nothing but spaces in it. */
export const rollMissing = (formula) => typeof formula === 'string' && formula.trim() === '';

/** Whether `value`, a draft or any part of one, holds a Rolled amount or count left blank. */
export function holdsBlankRoll(value) {
  if (Array.isArray(value)) return value.some(holdsBlankRoll);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, entry]) =>
    ROLL_KEYS.includes(key) ? rollMissing(entry) : holdsBlankRoll(entry)
  );
}

/** The one key and fallback of the sentence every editor shows for a roll left blank. */
export const ROLL_MISSING_KEY = 'FABRICATE.Admin.Manager.Recipe.AmountRollMissing';

/** That sentence, through the caller's `text(key, fallback)`. */
export const rollMissingText = (text) => text(ROLL_MISSING_KEY, 'A rolled amount needs a roll.');

/**
 * Whether a component's salvage draft holds a blank roll while salvage is on. Switched off, its
 * results are never awarded, so it saves, and the blank is stored as the fixed amount beside it.
 */
export const salvageRollHeld = (salvage) => salvage?.enabled === true && holdsBlankRoll(salvage);
