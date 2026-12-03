/**
 * The Circumstances card's reads over the route's block and library, as pure functions: whether the
 * block is kept as authored, the readiness rows as faults, which of them draw under the start, the
 * roll or a row, and which row stands open. A fault is `{ code, recordId, message, severity }`.
 */
import {
  CIRCUMSTANCE_READINESS_MESSAGES,
  CIRCUMSTANCE_WARNING_CODES,
  circumstanceLibraryRows,
} from '../../../../../systems/iterative/circumstanceReadiness.js';
import { circumstancesFault } from '../../../../../systems/normalize/iterativeCircumstances.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

/** Block-level codes drawn under the start; every other code is a row's. */
export const START_CODES = new Set(['iterativeCircumstanceStartMissing']);

/** Block-level codes drawn under the roll. */
export const ROLL_CODES = new Set([
  'iterativeCircumstanceRollInvalid',
  'iterativeCircumstanceRollGaps',
  'iterativeCircumstanceNeverChanges',
]);

/** A row's range faults, which mark its range ends and lead its fault lines. */
export const RANGE_CODES = new Set([
  'iterativeCircumstanceRangesOverlap',
  'iterativeCircumstanceRangeInverted',
]);

/** Whether the block is kept as authored (unreadable), whether it is on, and its circumstances while on. */
export function circumstanceBlock(block) {
  const kept = block != null && circumstancesFault(block) !== null;
  const on = !kept && block?.enabled === true;
  return { kept, on, list: on ? arrayOrEmpty(block.list) : [] };
}

/** The library's circumstance readiness rows; a row with no severity is a warning for a warning code. */
export const circumstanceFaults = (library) =>
  circumstanceLibraryRows(library).map((row) => ({
    code: row.code,
    recordId: row.record?.id ?? null,
    message: CIRCUMSTANCE_READINESS_MESSAGES[row.code],
    severity:
      row.severity ?? (CIRCUMSTANCE_WARNING_CODES.includes(row.code) ? 'warning' : 'critical'),
  }));

/** The faults of the block itself (no record) whose code is in `codes`. */
export const blockFaults = (faults, codes) =>
  faults.filter((fault) => fault.recordId === null && codes.has(fault.code));

/** One row's faults, its range faults first. */
export function rowFaults(faults, id) {
  const own = faults.filter((fault) => fault.recordId === id);
  return [
    ...own.filter((fault) => RANGE_CODES.has(fault.code)),
    ...own.filter((fault) => !RANGE_CODES.has(fault.code)),
  ];
}

/** Whether row `id` has a range fault. */
export const rangeFaulted = (faults, id) =>
  faults.some((fault) => fault.recordId === id && RANGE_CODES.has(fault.code));

/** The id of the first row with a critical fault, else `''`. */
export const firstFaultedId = (list, faults) =>
  list.find((entry) =>
    faults.some((fault) => fault.recordId === entry.id && fault.severity === 'critical')
  )?.id ?? '';

/** The open row: the first faulted one until the GM toggles (`expandedId` `null`), else theirs while it exists. */
export function openCircumstanceId(expandedId, list, firstFaulted) {
  if (expandedId === null) return firstFaulted;
  return list.some((entry) => entry.id === expandedId) ? expandedId : '';
}

/** The start `Select` options, one per circumstance named by its label, else its id. */
export const startOptions = (list) =>
  list.map((entry) => ({ value: entry.id, label: entry.label || entry.id }));
