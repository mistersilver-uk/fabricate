/**
 * The `preflight` phase of an Iterative Attempt, and the refusal vocabulary the resolver shares. Preflight is
 * pure: it refuses with nothing spent, or returns the cost amounts the attempt will pay, so the
 * executor can run it before it prepares a check and the resolver can run it again.
 */
import {
  counterInstanceNumberFault,
  producedWhenLineFault,
  stepConfigFault,
} from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty } from '../../utils/scalars.js';
import { counterRuleFault } from '../normalize/iterativeCounterRule.js';
import {
  actionEntryFaults,
  actionEnumFault,
  actionListsHold,
  COUNTER_LIMITS,
  counterNumberFault,
  ITERATIVE_LIBRARY_VERSION,
} from '../normalize/iterativeLibrary.js';
import { attemptCounterRules } from '../normalize/iterativeRuleLists.js';

import { adjustAmount, adjustmentFault, recordAdjustments } from './actionAdjustments.js';
import { prerequisiteListFault, unmetPrerequisiteIds } from './attemptPrerequisites.js';
import { evaluateCounterRule } from './counterRule.js';
import { everySessionFault } from './everySessionPhase.js';
import { evaluateIterativeExpression } from './expression.js';
import { ITERATIVE_ATTEMPT_REFUSALS, refuse } from './iterativeRefusals.js';
import { combineHolds, rootsFor, stateFacts } from './stepTerms.js';
import { statusFault } from './workpieceStatusPhase.js';

export const ITERATIVE_STEP_STATE_VERSION = 4;

const REASON = ITERATIVE_ATTEMPT_REFUSALS;

const EMPTY_STEP = Object.freeze({
  actions: Object.freeze({ mode: 'all', actionIds: Object.freeze([]) }),
  hiddenCounterIds: Object.freeze([]),
  lockedCounterIds: Object.freeze([]),
  success: Object.freeze([]),
  failure: Object.freeze([]),
});

/** An evaluator failure as a refusal: a die that cannot answer on its own, the rest as an invalid expression. */
export function expressionRefusal(entryId, reason) {
  return reason === REASON.rollUnavailable
    ? refuse(REASON.rollUnavailable, { entryId })
    : refuse(REASON.expressionInvalid, { entryId, expressionReason: reason });
}

/** The step's configuration, or an empty step that allows every action and never ends. */
export const stepOf = (stepTerms) => stepTerms?.step ?? EMPTY_STEP;

const ruleLists = (action, step, stepTerms) =>
  attemptCounterRules(action, { iterative: step, resultGroups: stepTerms?.resultGroups });

function enumFault(action, step) {
  if (actionEnumFault(action) !== null) return { entryId: action?.id ?? null, kind: 'action' };
  return stepConfigFault(step) === null ? null : { entryId: null, kind: 'step' };
}

/** An `availability.rules`, `costs`, `effects` or `materials` kept as authored because it is not a list. */
function listFault(action) {
  return actionListsHold(action) ? null : { entryId: action?.id ?? null, kind: 'action' };
}

/** The step terms' counters that one of its Counter Instances uses; the others never reach a run. */
const usedCounters = (stepTerms) => {
  const used = new Set(arrayOrEmpty(stepTerms?.instances).map((entry) => entry?.counterId));
  return arrayOrEmpty(stepTerms?.counters).filter((entry) => used.has(entry?.id));
};

/** The first used counter whose `limit` is outside its enum. */
export function limitFault(stepTerms) {
  const bad = usedCounters(stepTerms).find((entry) => !COUNTER_LIMITS.includes(entry?.limit));
  return bad ? { entryId: bad.id ?? null, kind: 'counter' } : null;
}

function entryFault(action) {
  const [bad] = actionEntryFaults(action);
  return bad ? { entryId: bad.entry?.id ?? null, kind: bad.kind, fault: bad.fault } : null;
}

function producedWhenFault(stepTerms) {
  for (const group of arrayOrEmpty(stepTerms?.resultGroups)) {
    for (const line of arrayOrEmpty(group?.producedWhen)) {
      const fault = producedWhenLineFault(line);
      if (fault) return { entryId: group?.id ?? null, kind: 'producedWhen', fault };
    }
  }
  return null;
}

function ruleFault(action, step, stepTerms) {
  for (const rule of ruleLists(action, step, stepTerms)) {
    const fault = counterRuleFault(rule);
    if (fault) return { entryId: null, kind: 'rule', fault };
  }
  return null;
}

/** The first Counter Instance, or used counter bound, whose number is `null`: a value that did not parse. */
export function nullNumberFault(stepTerms) {
  const nullInstance = arrayOrEmpty(stepTerms?.instances).find(
    (entry) => counterInstanceNumberFault(entry) !== null
  );
  if (nullInstance) return { entryId: nullInstance.counterId, kind: 'instance' };
  const nullCounter = usedCounters(stepTerms).find((entry) => counterNumberFault(entry) !== null);
  return nullCounter ? { entryId: nullCounter.id, kind: 'counter' } : null;
}

function stateFault(state, stepTerms) {
  const numbers = [state?.attemptCount, state?.sessionCount];
  const rows = arrayOrEmpty(state?.counters);
  const missing = arrayOrEmpty(stepTerms?.instances).find(({ counterId }) =>
    rows.every((row) => row?.counterId !== counterId)
  );
  const unreadable = (row) => !Number.isFinite(row?.value);
  if (rows.some(unreadable) || missing || !numbers.every(Number.isFinite)) {
    const entryId = rows.find(unreadable)?.counterId ?? missing?.counterId ?? null;
    return { entryId, kind: 'state' };
  }
  return null;
}

/** Judges every entry the attempt reads with the helpers the normalizers and readiness share. */
function invalidEntry({ state, action, stepTerms }) {
  const step = stepOf(stepTerms);
  return (
    enumFault(action, step) ??
    listFault(action) ??
    prerequisiteListFault(action) ??
    entryFault(action) ??
    producedWhenFault(stepTerms) ??
    ruleFault(action, step, stepTerms) ??
    nullNumberFault(stepTerms) ??
    adjustmentFault(stepTerms) ??
    limitFault(stepTerms) ??
    stateFault(state, stepTerms) ??
    everySessionFault(action, stepTerms) ??
    statusFault({ state, action, stepTerms }, ruleLists(action, step, stepTerms))
  );
}

function unknownCounterId(action, step, stepTerms) {
  const known = new Set(arrayOrEmpty(stepTerms?.instances).map((entry) => entry.counterId));
  const named = [
    ...arrayOrEmpty(action.costs).map((entry) => entry.counterId),
    ...arrayOrEmpty(action.effects)
      .filter((entry) => entry.target?.kind === 'counter')
      .map((entry) => entry.target.counterId),
    ...ruleLists(action, step, stepTerms)
      .filter((rule) => rule.source === 'counter')
      .map((rule) => rule.counterId),
  ];
  return named.find((id) => !known.has(id)) ?? null;
}

function priceCosts({ action, stepTerms, step, before, rollData }) {
  const locked = new Set(arrayOrEmpty(step.lockedCounterIds));
  const roots = rootsFor(stepTerms, before);
  const priced = [];
  const adjustments = [];
  const adjusting = { action, stepTerms, before, roots, rollData, check: null };
  for (const entry of arrayOrEmpty(action.costs)) {
    if (locked.has(entry.counterId)) continue;
    const outcome = evaluateIterativeExpression(entry.amount, { profile: 'cost', roots, rollData });
    if (!outcome.ok) return expressionRefusal(entry.id, outcome.reason);
    if (outcome.value < 0) {
      return refuse(REASON.expressionInvalid, {
        entryId: entry.id,
        expressionReason: 'negative-cost',
      });
    }
    const adjusted = adjustAmount(
      adjusting,
      { kind: 'cost', counterId: entry.counterId },
      outcome.value
    );
    if (!adjusted.ok) return expressionRefusal(adjusted.entryId, adjusted.reason);
    const amount = adjusted.value;
    recordAdjustments(adjustments, 'cost', entry.id, adjusted.adjustmentIds);
    priced.push({
      costId: entry.id,
      counterId: entry.counterId,
      amount,
      needsEnough: entry.needsEnough,
    });
  }
  const short = priced.find(
    (cost) => cost.needsEnough !== false && cost.amount > before.counters.get(cost.counterId)
  );
  if (short) {
    const { costId: entryId, counterId, amount } = short;
    return refuse(REASON.costUnaffordable, {
      entryId,
      counterId,
      amount,
      value: before.counters.get(counterId),
    });
  }
  return {
    ok: true,
    costs: priced.map(({ costId, counterId, amount }) => ({ costId, counterId, amount })),
    ...(adjustments.length > 0 && { adjustments }),
  };
}

const versionAhead = (state, stepTerms) =>
  Number(state?.version) > ITERATIVE_STEP_STATE_VERSION ||
  Number(stepTerms?.version) > ITERATIVE_LIBRARY_VERSION;

/**
 * Refuses an attempt before anything is spent or any check is prepared, in this order: version,
 * ended step, invalid entry, disallowed action, unknown counter, unmet character prerequisite
 * (judged against `prerequisiteRollData`, the live roll data), unavailable action, invalid cost
 * amount, unaffordable cost. A success carries the adjusted cost amounts, locked counters left
 * out, and `adjustments`, the evidence rows, when an Action Adjustment applied.
 * @returns {{ ok: true, costs: { costId: string, counterId: string, amount: number }[],
 *   adjustments?: object[] } | { ok: false, reason: string, detail: object }}
 */
export function preflightAttempt({
  state,
  action,
  stepTerms,
  rollData = {},
  prerequisiteRollData = rollData,
}) {
  if (versionAhead(state, stepTerms)) {
    return refuse(REASON.versionUnsupported, {
      stateVersion: state?.version,
      libraryVersion: stepTerms?.version,
    });
  }
  if (state?.terminal != null) return refuse(REASON.stepEnded);
  const invalid = invalidEntry({ state, action, stepTerms });
  if (invalid) return refuse(REASON.invalidEntry, invalid);
  const step = stepOf(stepTerms);
  const { mode, actionIds } = step.actions;
  if (mode === 'only' && !actionIds.includes(action.id)) {
    return refuse(REASON.actionNotAllowed, { actionId: action.id });
  }
  const unknown = unknownCounterId(action, step, stepTerms);
  if (unknown !== null) return refuse(REASON.unknownCounter, { counterId: unknown });
  const unmet = unmetPrerequisiteIds({
    holder: action,
    definitions: stepTerms?.prerequisites,
    rollData: prerequisiteRollData,
  });
  if (unmet.length > 0) {
    return refuse(REASON.prerequisiteUnmet, { actionId: action.id, prerequisiteIds: unmet });
  }
  const before = stateFacts(state);
  const rules = arrayOrEmpty(action.availability.rules);
  if (
    !combineHolds(
      action.availability.combine,
      rules.map((rule) => evaluateCounterRule(rule, before))
    )
  ) {
    return refuse(REASON.actionUnavailable, { actionId: action.id });
  }
  return priceCosts({ action, stepTerms, step, before, rollData });
}
