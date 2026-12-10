/**
 * The Sessions rail count: the sum of an ordered list of terms, one per feature the screen holds.
 * Every term the rail counts is listed here and nowhere else.
 */
import { circumstancesOn } from '../../../../../systems/iterative/circumstanceAdvance.js';
import { ownedActionAdjustments } from '../../../../../systems/normalize/iterativeAdjustments.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

const listLength = (list) => arrayOrEmpty(list).length;

/** Each term reads the system's iterative library and answers a count. */
const SESSIONS_COUNT_TERMS = Object.freeze([
  // Every-session effects and statuses.
  (library) => listLength(library?.everySession) + listLength(library?.statuses),
  // Circumstances, counted only while they are on.
  (library) => (circumstancesOn(library) ? listLength(library.circumstances.list) : 0),
  // Action Adjustments a status owns, the only ones the screen draws.
  (library) => ownedActionAdjustments(library).length,
]);

/** @returns {number} What the Sessions rail item counts for `library`. */
export const sessionsCount = (library) =>
  SESSIONS_COUNT_TERMS.reduce((total, term) => total + term(library), 0);
