/**
 * The persisted Iterative Step State, `run.steps[i].iterative` (`data-models` IterativeStepState):
 * a closed key set rebuilt on every write, with explicit nulls, and an attempt log bounded by
 * folding its oldest entries into `compacted`. A version-1 state reads with `used: []` on every
 * entry and on a non-null `compacted`, a version-2 one with `rest: null`, a version-3 one with no
 * start contributions, `statuses: []` and empty `everySession` and `statusChanges` rows, a version-3
 * or -4 one with no circumstance as `circumstanceId: null` and `circumstance: null` on every entry,
 * and every write stamps this build's version.
 */
import { arrayOrEmpty, cloneJson, isPlainObject } from '../../utils/scalars.js';

import { buildAttemptLibrary, iterativeLabels } from './attemptLibrary.js';
import { ITERATIVE_STEP_STATE_VERSION } from './preflightAttempt.js';

export const ITERATIVE_LOG_LIMIT = 25;
export const ITERATIVE_ARCHIVE_LOG_LIMIT = 10;

const listOf = (value) => cloneJson(arrayOrEmpty(value));
const orNull = (value) => cloneJson(value) ?? null;

function terminalOf(terminal) {
  if (!isPlainObject(terminal)) return null;
  const { kind, attempt, resultGroupId = null } = terminal;
  return { kind, attempt, resultGroupId };
}

const restOf = (rest) =>
  isPlainObject(rest) ? { readyAt: Number.isFinite(rest.readyAt) ? rest.readyAt : 0 } : null;

/** A logged entry with its `used`, `everySession` and `statusChanges` rows, `[]` when it has none. */
const withEntryLists = (record) =>
  isPlainObject(record)
    ? {
        ...cloneJson(record),
        used: listOf(record.used),
        everySession: listOf(record.everySession),
        statusChanges: listOf(record.statusChanges),
      }
    : orNull(record);

/** A non-null `compacted` with its `used` and `everySession` totals, `[]` when it has none. */
const compactedOf = (record) =>
  isPlainObject(record)
    ? { ...cloneJson(record), used: listOf(record.used), everySession: listOf(record.everySession) }
    : orNull(record);

/** A logged entry with its list rows (see `withEntryLists`) and its `circumstance`, `null` when it has none. */
const loggedEntry = (record) =>
  isPlainObject(record)
    ? { ...withEntryLists(record), circumstance: orNull(record.circumstance) }
    : orNull(record);

/** A `startedWith` row, its `contributions` written only when it lists one; absent reads as `[]`. */
function startedRow(row) {
  if (!isPlainObject(row)) return orNull(row);
  const { contributions, ...rest } = cloneJson(row);
  return arrayOrEmpty(contributions).length > 0 ? { ...rest, contributions } : rest;
}

/** `raw` rebuilt with exactly the state's keys, every empty nullable one an explicit `null`. */
function closedState(raw) {
  return {
    version: ITERATIVE_STEP_STATE_VERSION,
    counters: listOf(raw.counters),
    statuses: listOf(raw.statuses),
    attemptCount: raw.attemptCount,
    sessionCount: raw.sessionCount,
    startedWith: arrayOrEmpty(raw.startedWith).map(startedRow),
    log: arrayOrEmpty(raw.log).map(loggedEntry),
    compacted: compactedOf(raw.compacted),
    labels: orNull(raw.labels),
    toolBreakOwed: orNull(raw.toolBreakOwed),
    terminal: terminalOf(raw.terminal),
    rest: restOf(raw.rest),
    circumstanceId: typeof raw.circumstanceId === 'string' ? raw.circumstanceId : null,
  };
}

/**
 * A started step's state from its resolved start: `counters` and `startedWith` as resolved, and
 * the circumstance its first Crafting Session is worked in.
 */
export function createIterativeStepState({ counters, startedWith, circumstanceId = null }) {
  return closedState({
    counters,
    attemptCount: 0,
    sessionCount: 0,
    startedWith,
    circumstanceId,
  });
}

/**
 * `{ supported: true, state }` with unknown keys dropped, `{ supported: false, state }` holding a
 * newer version verbatim, or `null` when the step has no state.
 */
export function readIterativeStepState(raw) {
  if (!isPlainObject(raw)) return null;
  if (Number(raw.version) > ITERATIVE_STEP_STATE_VERSION) return { supported: false, state: raw };
  return { supported: true, state: closedState(raw) };
}

/** Per-counter totals in first-touch order, the folded rows after the totals already held. */
function foldTotals(rows, entries, key) {
  const totals = new Map(arrayOrEmpty(rows).map((row) => [row.counterId, row.total]));
  for (const { counterId, delta } of entries.flatMap((entry) => arrayOrEmpty(entry?.[key]))) {
    totals.set(counterId, (totals.get(counterId) ?? 0) + delta);
  }
  return [...totals].map(([counterId, total]) => ({ counterId, total }));
}

/** Per-option material totals in first-touch order, keyed by material and option id. */
function foldUsed(rows, entries) {
  const totals = new Map(
    arrayOrEmpty(rows).map((row) => [`${row.materialId}:${row.optionId}`, cloneJson(row)])
  );
  for (const row of entries.flatMap((entry) => arrayOrEmpty(entry?.used))) {
    const { materialId, optionId, match, quantity } = row;
    const key = `${materialId}:${optionId}`;
    const held = totals.get(key);
    const total = (held?.total ?? 0) + quantity;
    totals.set(key, { materialId, optionId, match: held ? held.match : cloneJson(match), total });
  }
  return [...totals.values()];
}

function fold(compacted, entries) {
  if (entries.length === 0) return compacted ?? null;
  return {
    attempts: (compacted?.attempts ?? 0) + entries.length,
    sessions: (compacted?.sessions ?? 0) + entries.filter((e) => e?.sessionNumber != null).length,
    paid: foldTotals(compacted?.paid, entries, 'paid'),
    changed: foldTotals(compacted?.changed, entries, 'changed'),
    used: foldUsed(compacted?.used, entries),
    everySession: foldTotals(compacted?.everySession, entries, 'everySession'),
  };
}

/** `state` keeping its newest `limit` log entries, the older ones folded into `compacted`. */
function trimLog(state, limit) {
  const log = arrayOrEmpty(state.log);
  const overflow = Math.max(0, log.length - limit);
  const compacted = fold(state.compacted, log.slice(0, overflow));
  return closedState({ ...state, log: log.slice(overflow), compacted });
}

/** `state` with the resolver's `entry` appended under its Attempt id, the log held to 25. */
export function appendAttemptEntry(state, entry, attemptId) {
  const stamped = {
    attempt: entry.attempt,
    sessionNumber: entry.sessionNumber ?? null,
    actionId: entry.actionId,
    requestId: attemptId,
    check: orNull(entry.check),
    rolls: listOf(entry.rolls),
    paid: listOf(entry.paid),
    changed: listOf(entry.changed),
    ...(arrayOrEmpty(entry.adjustments).length > 0 && { adjustments: listOf(entry.adjustments) }),
    used: listOf(entry.used),
    everySession: listOf(entry.everySession),
    statusChanges: listOf(entry.statusChanges),
    circumstance: orNull(entry.circumstance),
  };
  return trimLog({ ...state, log: [...arrayOrEmpty(state.log), stamped] }, ITERATIVE_LOG_LIMIT);
}

/**
 * The logged entry an Attempt id names on any step, with the step end it caused and the rest that
 * end began, or `null`.
 */
export function findAttemptEntry(run, attemptId) {
  if (typeof attemptId !== 'string' || attemptId === '') return null;
  for (const step of arrayOrEmpty(run?.steps)) {
    const state = step?.iterative;
    const entry = arrayOrEmpty(state?.log).find((logged) => logged?.requestId === attemptId);
    if (!entry) continue;
    const ended = state.terminal?.attempt === entry.attempt;
    return {
      attempt: loggedEntry(entry),
      stepEnd: ended ? terminalOf(state.terminal) : null,
      rest: ended ? restOf(state.rest) : null,
    };
  }
  return null;
}

/**
 * The current step's pending Post-goal Rest, `{ stepIndex, readyAt, terminal }`: a supported state
 * whose goal was met with a rest, on a step not yet completed. Else `null`.
 */
export function pendingRestOf(run) {
  const stepIndex = Number(run?.currentStepIndex);
  const record = run?.steps?.[stepIndex];
  const read = readIterativeStepState(record?.iterative);
  if (!read?.supported || ['succeeded', 'failed'].includes(record.status)) return null;
  const { terminal, rest } = read.state;
  if (terminal?.kind !== 'success' || rest === null) return null;
  return { stepIndex, readyAt: rest.readyAt, terminal };
}

/**
 * At archive: trims each supported step state to 10 and labels it from the terms snapshot, then
 * deletes the snapshot. An unsupported state is kept verbatim.
 */
export function archiveRunTerms(run) {
  const terms = run?.termsSnapshot;
  const labels = terms?.iterative
    ? iterativeLabels(buildAttemptLibrary(terms.iterative, terms.recipe))
    : null;
  for (const step of arrayOrEmpty(run?.steps)) {
    const read = readIterativeStepState(step?.iterative);
    if (!read?.supported) continue;
    step.iterative = { ...trimLog(read.state, ITERATIVE_ARCHIVE_LOG_LIMIT), labels };
  }
  delete run.termsSnapshot;
}

/**
 * Writes an attempt's next state onto `run` in place: the step state, a `none` resolution snapshot
 * promoted to `check` by a checked attempt, and a matured `waitingTime` run and step resumed.
 */
export function recordAttemptOnRun(run, stepIndex, state, { checked = false } = {}) {
  const step = run.steps[stepIndex];
  step.iterative = closedState(state);
  if (checked && step.resolutionSnapshot?.kind === 'none') {
    step.resolutionSnapshot = { ...step.resolutionSnapshot, kind: 'check' };
  }
  if (run.status === 'waitingTime') {
    run.status = 'inProgress';
    step.status = 'inProgress';
  }
  return run;
}
