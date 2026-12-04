/**
 * The Iterative Step State a step start writes, resolved before the start consumes anything: the
 * first step's Counter Instance starts against live roll data, a later step the counters and
 * statuses the previous step ended with, and on every step the starting-counter contributions.
 */
import { cloneJson } from '../../utils/scalars.js';
import { actorRollData } from '../checkTarget.js';

import { buildAttemptLibrary } from './attemptLibrary.js';
import { stepStartCircumstanceId } from './circumstanceAdvance.js';
import { ITERATIVE_ATTEMPT_REFUSALS, refusalReply } from './iterativeRefusals.js';
import { createIterativeStepState, readIterativeStepState } from './iterativeStepState.js';
import { resolveStartedWith } from './resolveAttempt.js';
import { withContributions } from './startContributions.js';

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

/** The built state before contributions: the first step's resolved starts, a later step's carry. */
function builtStart({ run, stepIndex, library, rollData, rollDie }) {
  if (stepIndex > 0) {
    const previous = readIterativeStepState(run.steps?.[stepIndex - 1]?.iterative);
    if (!previous) {
      const detail = { kind: 'state' };
      return { refusal: refusalReply(ITERATIVE_ATTEMPT_REFUSALS.invalidEntry, { detail }) };
    }
    if (!previous.supported) {
      const refusal = refusalReply(ITERATIVE_ATTEMPT_REFUSALS.versionUnsupported, { detail: {} });
      return { refusal };
    }
    return { state: carriedStart(previous.state, library) };
  }
  const started = resolveStartedWith({ library, rollData, rollDie });
  if (!started.ok) return { refusal: refusalReply(started.reason, { detail: started.detail }) };
  const circumstanceId = stepStartCircumstanceId(library);
  return { state: createIterativeStepState({ ...started, circumstanceId }) };
}

/**
 * `{ state }` for step `stepIndex` of an iterative run, `{ refusal }` when it cannot start, or
 * `null` for a run without iterative terms. `rollDie(faces)` draws a start formula's and a
 * contribution's dice; the starting circumstance draws none. `consumed` is the step's consumption
 * as `iterativeStartInputs` rows it.
 */
export function prepareIterativeStepStart({ run, stepIndex, actor, rollDie, consumed = [] }) {
  const terms = run?.termsSnapshot;
  if (!terms?.iterative) return null;
  const library = buildAttemptLibrary(terms.iterative, terms.recipe, stepIndex);
  const rollData = actorRollData(actor);
  const built = builtStart({ run, stepIndex, library, rollData, rollDie });
  if (built.refusal) return built;
  const { componentRules } = terms.iterative;
  const context = { library, consumed, componentRules, rollData, rollDie };
  const contributed = withContributions(built.state, context);
  if (!contributed.ok) {
    return { refusal: refusalReply(contributed.reason, { detail: contributed.detail }) };
  }
  return { state: contributed.state };
}
