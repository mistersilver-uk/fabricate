/**
 * The Sessions rail count: the sum of an ordered list of terms, one per feature the screen holds.
 * A feature that lands adds its term here and nowhere else.
 */
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

const listLength = (list) => arrayOrEmpty(list).length;

/** Each term reads the system's iterative library and answers a count. */
const SESSIONS_COUNT_TERMS = Object.freeze([
  // Every-session effects and statuses.
  (library) => listLength(library?.everySession) + listLength(library?.statuses),
]);

/** @returns {number} What the Sessions rail item counts for `library`. */
export const sessionsCount = (library) =>
  SESSIONS_COUNT_TERMS.reduce((total, term) => total + term(library), 0);
