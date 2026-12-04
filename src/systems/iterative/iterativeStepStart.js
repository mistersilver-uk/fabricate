/**
 * The Iterative Step State a step start writes, resolved before the start consumes anything: the
 * first step's Counter Instance starts against live roll data, a later step the counters and
 * statuses the previous step ended with, and on every step the starting-counter contributions.
 */
import { arrayOrEmpty, cloneJson } from '../../utils/scalars.js';
import { actorRollData } from '../checkTarget.js';
import { ITERATIVE_LIBRARY_VERSION } from '../normalize/iterativeLibrary.js';

import { stepStartCircumstanceId } from './circumstanceAdvance.js';
import { evaluateIterativeExpression } from './expression.js';
import { ITERATIVE_ATTEMPT_REFUSALS, refusalReply, refuse } from './iterativeRefusals.js';
import { createIterativeStepState, readIterativeStepState } from './iterativeStepState.js';
import { expressionRefusal, limitFault, nullNumberFault } from './preflightAttempt.js';
import { withContributions } from './startContributions.js';
import { buildStepTerms, clampToBounds, counterBounds, rootsFor } from './stepTerms.js';

/** A Counter Instance's start: the formula's value and dice totals, or the plain `start`, then clamped. */
function startRow(entry, { stepTerms, roots, rollData, rollDie }) {
  const counterId = entry.counterId;
  let formulaValue = null;
  let rolls = [];
  if (entry.startFormula) {
    const outcome = evaluateIterativeExpression(entry.startFormula, {
      profile: 'start',
      roots,
      rollData,
      rollDie,
    });
    if (!outcome.ok) return expressionRefusal(counterId, outcome.reason);
    formulaValue = outcome.value;
    rolls = outcome.dice.map((term) => term.value);
  }
  const raw = formulaValue ?? entry.start;
  if (!Number.isFinite(raw))
    return refuse(ITERATIVE_ATTEMPT_REFUSALS.invalidEntry, {
      entryId: counterId,
      kind: 'instance',
    });
  const value = clampToBounds(raw, counterBounds(counterId, stepTerms));
  return {
    ok: true,
    startedWith: { counterId, value, formulaValue, rolls, clamped: value !== raw },
  };
}

/**
 * Resolves every Counter Instance's start value once, in authored order, drawing each formula's
 * dice left to right. `startedWith` is what the run records beside the values.
 * @returns {{ ok: true, counters: { counterId: string, value: number }[], startedWith: object[] }
 *   | { ok: false, reason: string, detail: object }}
 */
export function resolveStartedWith({ stepTerms, rollData = {}, rollDie }) {
  if (Number(stepTerms?.version) > ITERATIVE_LIBRARY_VERSION) {
    return refuse(ITERATIVE_ATTEMPT_REFUSALS.versionUnsupported, {
      libraryVersion: stepTerms.version,
    });
  }
  const invalid = nullNumberFault(stepTerms) ?? limitFault(stepTerms);
  if (invalid) return refuse(ITERATIVE_ATTEMPT_REFUSALS.invalidEntry, invalid);
  const roots = rootsFor(stepTerms, { counters: new Map(), sessionCount: 0 });
  const startedWith = [];
  for (const entry of arrayOrEmpty(stepTerms?.instances)) {
    const row = startRow(entry, { stepTerms, roots, rollData, rollDie });
    if (!row.ok) return row;
    startedWith.push(row.startedWith);
  }
  return {
    ok: true,
    counters: startedWith.map(({ counterId, value }) => ({ counterId, value })),
    startedWith,
  };
}

/**
 * A later step's start: the previous step's final counters and statuses verbatim, recorded as
 * carried, and its circumstance when `stepTerms`' step allows it, else the first allowed one.
 */
function carriedStart(previous, stepTerms) {
  const counters = cloneJson(previous.counters);
  const startedWith = counters.map(({ counterId, value }) => ({
    counterId,
    value,
    formulaValue: null,
    rolls: [],
    clamped: false,
  }));
  const circumstanceId = stepStartCircumstanceId(stepTerms, previous.circumstanceId);
  const state = createIterativeStepState({ counters, startedWith, circumstanceId });
  return { ...state, statuses: cloneJson(previous.statuses) };
}

/** The built state before contributions: the first step's resolved starts, a later step's carry. */
function builtStart({ run, stepIndex, stepTerms, rollData, rollDie }) {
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
    return { state: carriedStart(previous.state, stepTerms) };
  }
  const started = resolveStartedWith({ stepTerms, rollData, rollDie });
  if (!started.ok) return { refusal: refusalReply(started.reason, { detail: started.detail }) };
  const circumstanceId = stepStartCircumstanceId(stepTerms);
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
  const stepTerms = buildStepTerms(terms.iterative, terms.recipe, stepIndex);
  const rollData = actorRollData(actor);
  const built = builtStart({ run, stepIndex, stepTerms, rollData, rollDie });
  if (built.refusal) return built;
  const { componentRules } = terms.iterative;
  const context = { stepTerms, consumed, componentRules, rollData, rollDie };
  const contributed = withContributions(built.state, context);
  if (!contributed.ok) {
    return { refusal: refusalReply(contributed.reason, { detail: contributed.detail }) };
  }
  return { state: contributed.state };
}
