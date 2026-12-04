/** Session Supply `mode` values, grouped by what each lets the GM or the clock do. */

/**
 * The modes in which a GM adjustment accrues to a character's Session Supply, so the table's rows
 * are editable.
 */
export const GRANTED_SESSION_MODES = Object.freeze(['gm', 'both']);
/** The modes whose characters gain sessions from game time, so the Game time well is live. */
export const TIMED_SESSION_MODES = Object.freeze(['time', 'both']);
