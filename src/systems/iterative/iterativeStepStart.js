/**
 * The Iterative Step State a step start writes, resolved before the start consumes anything: the
 * first step's Counter Instance starts against live roll data, a later step the counters and
 * statuses the previous step ended with.
 */
import { cloneJson } from '../../utils/scalars.js';
import { actorRollData } from '../checkTarget.js';

import { buildAttemptLibrary } from './attemptLibrary.js';
import { stepStartCircumstanceId } from './circumstanceAdvance.js';
import { createIterativeStepState, readIterativeStepState } from './iterativeStepState.js';
import { ITERATIVE_ATTEMPT_REFUSALS, resolveStartedWith } from './resolveAttempt.js';

const refusal = (reason, detail = {}) => ({ refusal: { success: false, reason, detail } });

/**
 * A later step's start: the previous step's final counters and statuses verbatim, recorded as
 * carried, and its circumstance when `library`'s step allows it, else the first allowed one.
 */
function carriedStart(previous, library) {
  const counters = cloneJson(previous.counters);
  const startedWith = counters.map(({ counterId, value }) => ({
    counterId,
    value,
    formulaValue: null,
    rolls: [],
    clamped: false,
  }));
  const circumstanceId = stepStartCircumstanceId(library, previous.circumstanceId);
  const state = createIterativeStepState({ counters, startedWith, circumstanceId });
  return { ...state, statuses: cloneJson(previous.statuses) };
}

/**
 * `{ state }` for step `stepIndex` of an iterative run, `{ refusal }` when it cannot start, or
 * `null` for a run without iterative terms. `rollDie(faces)` draws a start formula's dice; the
 * starting circumstance draws none.
 */
export function prepareIterativeStepStart({ run, stepIndex, actor, rollDie }) {
  const terms = run?.termsSnapshot;
  if (!terms?.iterative) return null;
  const library = buildAttemptLibrary(terms.iterative, terms.recipe, stepIndex);
  if (stepIndex > 0) {
    const previous = readIterativeStepState(run.steps?.[stepIndex - 1]?.iterative);
    if (!previous) return refusal(ITERATIVE_ATTEMPT_REFUSALS.invalidEntry, { kind: 'state' });
    if (!previous.supported) return refusal(ITERATIVE_ATTEMPT_REFUSALS.versionUnsupported);
    return { state: carriedStart(previous.state, library) };
  }
  const started = resolveStartedWith({ library, rollData: actorRollData(actor), rollDie });
  if (!started.ok) return refusal(started.reason, started.detail);
  const circumstanceId = stepStartCircumstanceId(library);
  return { state: createIterativeStepState({ ...started, circumstanceId }) };
}
