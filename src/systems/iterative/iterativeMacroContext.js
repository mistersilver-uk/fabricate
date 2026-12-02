/**
 * The facts an iterative step's award hands its property macros as `context.iterative`
 * (`data-models` § Property Macro Contract): the step's final counter values, how it ended and the
 * terminal attempt's logged check. The step state is player input, so the facts are bounded.
 */
import { isPlainObject } from '../../utils/scalars.js';

import { readIterativeStepState } from './iterativeStepState.js';

/** At most this many counters, the first key-safe ones in state order. */
const MACRO_FACTS_COUNTER_LIMIT = 64;
/** A logged check longer than this many characters, serialised, reads as `null` (16 KB). */
const MACRO_FACTS_CHECK_LIMIT = 16 * 1024;

const UNSAFE_IDS = new Set(['__proto__', 'constructor', 'prototype']);

/** A counter whose id is a plain word (`[\w-]+`, never a prototype key) and whose value is finite. */
const safeCounter = (counter) =>
  isPlainObject(counter) &&
  typeof counter.counterId === 'string' &&
  /^[\w-]+$/.test(counter.counterId) &&
  !UNSAFE_IDS.has(counter.counterId) &&
  Number.isFinite(counter.value);

/** A finite number from a number or numeric string, else 0; nothing else is coerced. */
function finiteOf(value) {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value;
  return Number.isFinite(number) ? number : 0;
}

/** The check, or `null` when it is absent, not serialisable or over the size limit. */
function boundedCheck(check) {
  if (check == null) return null;
  try {
    const serialised = JSON.stringify(check);
    return serialised && serialised.length <= MACRO_FACTS_CHECK_LIMIT
      ? JSON.parse(serialised)
      : null;
  } catch {
    return null;
  }
}

/** `{ counters, terminal, check }` for a supported, ended step state, else `null`. */
export function iterativeMacroFacts(rawStepState) {
  const read = readIterativeStepState(rawStepState);
  const ended = read?.supported ? read.state.terminal : null;
  if (!ended) return null;
  const terminal = {
    kind: typeof ended.kind === 'string' ? ended.kind : '',
    attempt: finiteOf(ended.attempt),
    resultGroupId: typeof ended.resultGroupId === 'string' ? ended.resultGroupId : null,
  };
  const { counters, log } = read.state;
  const entry = log.find((logged) => logged?.attempt === terminal.attempt);
  const kept = counters.filter(safeCounter).slice(0, MACRO_FACTS_COUNTER_LIMIT);
  return {
    counters: Object.fromEntries(kept.map(({ counterId, value }) => [counterId, value])),
    terminal,
    check: boundedCheck(entry?.check),
  };
}
