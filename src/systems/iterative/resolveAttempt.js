/**
 * The Iterative Attempt resolver (`resolution-modes` § Iterative Attempt Resolution and
 * § Workpiece Statuses and Every-session Effects), pure and synchronous: the same state, action,
 * library, roll data, check summary and die source always give the same result, and no input is
 * ever mutated. A refusal changes nothing. It never rolls the check; the executor does, and passes
 * the summary in.
 */
import { arrayOrEmpty, cloneJson, isPlainObject } from '../../utils/scalars.js';
import { ITERATIVE_LIBRARY_VERSION } from '../normalize/iterativeLibrary.js';

import { adjustAmount, effectAdjustmentKind, recordAdjustments } from './actionAdjustments.js';
import {
  clampToBounds,
  combineHolds,
  effectiveBounds,
  namesCheckFact,
  rootsFor,
  stateFacts,
} from './attemptLibrary.js';
import { iterativeCheckOff } from './checkLanding.js';
import { advanceCircumstance, circumstanceRecord } from './circumstanceAdvance.js';
import { evaluateCounterRule } from './counterRule.js';
import { everySessionPhase } from './everySessionPhase.js';
import { analyzeIterativeExpression, evaluateIterativeExpression, sum } from './expression.js';
import { ITERATIVE_ATTEMPT_REFUSALS, refuse } from './iterativeRefusals.js';
import {
  expressionRefusal,
  limitFault,
  nullNumberFault,
  preflightAttempt,
  stepOf,
} from './preflightAttempt.js';
import { selectProducedGroup } from './routing.js';
import { applyStatusEffect, countDownStatuses, statusRows } from './workpieceStatusPhase.js';

export { ITERATIVE_STEP_STATE_VERSION, preflightAttempt } from './preflightAttempt.js';

/** The frozen evaluation order; every extension phase exists as a no-op until its extension lands. */
export const ATTEMPT_PHASES = Object.freeze([
  'preflight',
  'check',
  'costs',
  'effects',
  'clamp',
  'terminal',
  'everySession',
  'reclamp',
  'countdown',
  'routing',
]);

/**
 * Phase 9's steps in order, the status countdown before the circumstance advance (convention 14);
 * each returns a refusal or nothing, and each extension appends its own and declares the context
 * field it writes in `createContext`.
 */
export const COUNTDOWN_STEPS = Object.freeze([countDownStatuses, advanceCircumstance]);

const REASON = ITERATIVE_ATTEMPT_REFUSALS;

/** Per-counter deltas in first-touch order; a counter whose deltas cancel is left out. */
function createLedger() {
  const totals = new Map();
  return {
    add: (counterId, delta) => totals.set(counterId, (totals.get(counterId) ?? 0) + delta),
    rows: () =>
      [...totals]
        .filter(([, delta]) => delta !== 0)
        .map(([counterId, delta]) => ({ counterId, delta })),
  };
}

/** The sealed phase context: inputs, the draft, then each phase's outputs; every field is declared here. */
function createContext(input) {
  const { state, action, library, rollData, check, rollDie, advance } = input;
  const before = stateFacts(state);
  const checkValue = check?.value ?? null;
  return Object.seal({
    // read-only inputs
    state,
    action,
    library,
    check,
    rollDie,
    advance,
    rollData: rollData ?? {},
    prerequisiteRollData: input.prerequisiteRollData ?? rollData ?? {},
    step: stepOf(library),
    before,
    roots: rootsFor(library, before, checkValue),
    // the draft the phases fold over
    draft: {
      counters: new Map(before.counters),
      statuses: new Map(before.statuses),
      sessionCount: before.sessionCount,
    },
    // outputs: preflight, costs and effects
    costs: [],
    adjustments: [],
    paid: createLedger(),
    changed: createLedger(),
    rolls: [],
    everySession: [],
    statusChanges: [],
    freshStatusIds: new Set(),
    // outputs: terminal, countdown and routing
    nextStatuses: null,
    circumstanceNextId: null,
    circumstanceRolls: [],
    ended: null,
    resultGroupId: null,
  });
}

/** What phases 6 to 10 read: the draft, with the action being resolved as the previous action. */
const draftFacts = ({ draft, action, before }) => ({
  counters: draft.counters,
  statuses: draft.statuses,
  sessionCount: draft.sessionCount,
  previousActionId: action.id,
  circumstanceId: before.circumstanceId,
});

function clampDraft({ draft, library }) {
  for (const [counterId, value] of draft.counters) {
    draft.counters.set(counterId, clampToBounds(value, effectiveBounds(counterId, library)));
  }
}

/** How `step` ends over `facts`: `{ kind: 'success', rules }` when it has success rules and all hold, else `{ kind: 'failure', rules: [firstHolding] }`, else `null`; rules are the step's own objects. */
export function endingRules(step, facts) {
  const holds = (rule) => evaluateCounterRule(rule, facts);
  const success = arrayOrEmpty(step.success);
  if (success.length > 0 && success.every(holds)) return { kind: 'success', rules: success };
  const held = arrayOrEmpty(step.failure).find(holds);
  return held ? { kind: 'failure', rules: [held] } : null;
}

const endOf = (ctx) => endingRules(ctx.step, draftFacts(ctx))?.kind ?? null;

/** A rolled summary has a finite value; a landed one has none, and only while the check is off. */
const valueHolds = (check, library) =>
  check.landed === true
    ? check.value === null && iterativeCheckOff(library.check)
    : Number.isFinite(check.value);

function checkPhase({ action, check, library }) {
  const wellFormed =
    isPlainObject(check) &&
    typeof check.success === 'boolean' &&
    (check.outcomeId === null || typeof check.outcomeId === 'string') &&
    valueHolds(check, library);
  const matches = action.check === 'roll' ? wellFormed : check === null;
  return matches ? null : refuse(REASON.checkMismatch, { actionId: action.id });
}

function costsPhase(ctx) {
  for (const { counterId, amount } of ctx.costs) {
    ctx.draft.counters.set(counterId, ctx.draft.counters.get(counterId) - amount);
    ctx.paid.add(counterId, -amount);
  }
}

/**
 * A comparison of the check value, read through the rule evaluator with the value as the one fact,
 * so a landed attempt's `null` value holds no comparison.
 */
const checkValueHolds = (comparison, value) =>
  evaluateCounterRule(
    { source: 'sessionCount', op: comparison.op, value: comparison.value },
    { counters: new Map(), sessionCount: value, previousActionId: null }
  );

function whenHolds(when, check, facts) {
  const ids = arrayOrEmpty(when?.checkOutcomeIds);
  const conditions = [
    ...(ids.length > 0 ? [check !== null && ids.includes(check.outcomeId)] : []),
    ...(typeof when?.success === 'boolean'
      ? [check !== null && check.success === when.success]
      : []),
    ...(when?.value == null ? [] : [check !== null && checkValueHolds(when.value, check.value)]),
    ...arrayOrEmpty(when?.rules).map((rule) => evaluateCounterRule(rule, facts)),
  ];
  return combineHolds(when?.combine, conditions);
}

/** Each effect target kind's profile and phase-4 runner, which returns `{ entryId, reason }` or `null`. */
const EFFECT_KINDS = {
  counter: { profile: 'effect', run: counterEffect },
  status: { profile: 'duration', run: applyStatusEffect },
};

/**
 * Whether `entry` runs now: a known target kind, not on a locked counter, not on a check fact the
 * attempt lacks, and, on a landed attempt, not with an amount reading `@check`, which has no value.
 */
function effectApplies(entry, ctx) {
  const kind = EFFECT_KINDS[entry.target?.kind];
  if (!kind) return false;
  if (arrayOrEmpty(ctx.step.lockedCounterIds).includes(entry.target.counterId)) return false;
  const amountReadsCheck = analyzeIterativeExpression(entry.amount, kind.profile).roots.check;
  if (ctx.check === null && (namesCheckFact(entry.when) || amountReadsCheck)) return false;
  if (ctx.check?.landed === true && amountReadsCheck) return false;
  return whenHolds(entry.when, ctx.check, ctx.before);
}

/** The effects of `action` that would run against `state` at `check`, in authored order. */
export function applyingEffects({ state, action, library, check = null }) {
  const ctx = { step: stepOf(library), check, before: stateFacts(state) };
  return arrayOrEmpty(action?.effects).filter((entry) => effectApplies(entry, ctx));
}

function applyEffect({ draft, changed }, { op, target }, amount) {
  const held = draft.counters.get(target.counterId);
  const delta = { add: amount, subtract: -amount, set: amount - held }[op];
  draft.counters.set(target.counterId, op === 'set' ? amount : held + delta);
  changed.add(target.counterId, delta);
}

function counterEffect(ctx, entry) {
  const { roots, rollData, rollDie } = ctx;
  const outcome = evaluateIterativeExpression(entry.amount, {
    profile: 'effect',
    roots,
    rollData,
    rollDie,
  });
  if (!outcome.ok) return { entryId: entry.id, reason: outcome.reason };
  const kind = effectAdjustmentKind(entry.op);
  const adjusted = kind
    ? adjustAmount(ctx, { kind, counterId: entry.target.counterId }, outcome.value)
    : { ok: true, value: outcome.value, adjustmentIds: [] };
  if (!adjusted.ok) return { entryId: adjusted.entryId, reason: adjusted.reason };
  recordAdjustments(ctx.adjustments, 'effect', entry.id, adjusted.adjustmentIds);
  applyEffect(ctx, entry, adjusted.value);
  if (outcome.dice.length > 0) {
    ctx.rolls.push({ effectId: entry.id, total: sum(outcome.dice.map((term) => term.value)) });
  }
  return null;
}

function effectsPhase(ctx) {
  for (const entry of arrayOrEmpty(ctx.action.effects)) {
    if (!effectApplies(entry, ctx)) continue;
    const failure = EFFECT_KINDS[entry.target.kind].run(ctx, entry);
    if (failure) return expressionRefusal(failure.entryId, failure.reason);
  }
  return null;
}

/** Phase runners by name; `ATTEMPT_PHASES` fixes the order, and a runner returns a refusal or nothing. */
const PHASE_RUNNERS = {
  preflight(ctx) {
    const outcome = preflightAttempt(ctx);
    if (!outcome.ok) return outcome;
    ctx.costs = outcome.costs;
    ctx.adjustments.push(...arrayOrEmpty(outcome.adjustments));
    return null;
  },
  check: checkPhase,
  costs: costsPhase,
  effects: effectsPhase,
  clamp(ctx) {
    clampDraft(ctx);
    if (ctx.action.usesSession) ctx.draft.sessionCount += 1;
  },
  terminal(ctx) {
    ctx.ended = endOf(ctx);
  },
  everySession(ctx) {
    const failure = everySessionPhase(ctx, draftFacts(ctx));
    return failure && expressionRefusal(failure.entryId, failure.reason);
  },
  reclamp(ctx) {
    if (ctx.ended !== null) return;
    clampDraft(ctx);
    ctx.ended = endOf(ctx);
  },
  countdown: (ctx) => COUNTDOWN_STEPS.reduce((refusal, step) => refusal ?? step(ctx), null),
  routing(ctx) {
    if (ctx.ended === null) return;
    const group = selectProducedGroup(ctx.library.resultGroups, ctx.ended, draftFacts(ctx));
    ctx.resultGroupId = group?.id ?? null;
  },
};

function buildResult(ctx) {
  const { state, action, check, draft } = ctx;
  const attempt = state.attemptCount + 1;
  const terminal = ctx.ended && { kind: ctx.ended, attempt, resultGroupId: ctx.resultGroupId };
  const { circumstanceId, circumstance } = circumstanceRecord(ctx);
  return {
    ok: true,
    next: {
      version: state.version,
      counters: arrayOrEmpty(state.counters).map(({ counterId }) => ({
        counterId,
        value: draft.counters.get(counterId),
      })),
      statuses: statusRows(ctx.nextStatuses),
      attemptCount: attempt,
      sessionCount: draft.sessionCount,
      startedWith: cloneJson(state.startedWith) ?? [],
      log: cloneJson(state.log) ?? [],
      compacted: cloneJson(state.compacted) ?? null,
      labels: cloneJson(state.labels) ?? null,
      toolBreakOwed: cloneJson(state.toolBreakOwed) ?? null,
      terminal: terminal || null,
      circumstanceId,
    },
    entry: {
      attempt,
      sessionNumber: action.usesSession ? state.sessionCount + 1 : null,
      actionId: action.id,
      check: check && {
        success: check.success,
        outcomeId: check.outcomeId,
        value: check.value,
        ...(check.landed === true && { landed: true }),
      },
      rolls: ctx.rolls,
      paid: ctx.paid.rows(),
      changed: ctx.changed.rows(),
      ...(ctx.adjustments.length > 0 && { adjustments: ctx.adjustments }),
      everySession: ctx.everySession,
      statusChanges: ctx.statusChanges,
      circumstance,
    },
    terminal: terminal ? { ...terminal } : null,
  };
}

/**
 * Resolves one attempt. `check` is `null` exactly when `action.check` is `'none'`, else
 * `{ success, outcomeId, value, circumstanceBonus? }`, or `{ ..., value: null, landed: true }` while
 * the library's check is off; `rollDie(faces)` returns an integer in `[1, faces]`. With `advance`
 * false the circumstance is never advanced, so no circumstance die is drawn.
 * @returns {{ ok: true, next: object, entry: object, terminal: object | null }
 *   | { ok: false, reason: string, detail: object }}
 */
export function resolveAttempt({ check = null, advance = true, ...input }) {
  const ctx = createContext({ ...input, check, advance });
  for (const phase of ATTEMPT_PHASES) {
    const refusal = PHASE_RUNNERS[phase](ctx);
    if (refusal) return refusal;
  }
  return buildResult(ctx);
}

/** A Counter Instance's start: the formula's value and dice totals, or the plain `start`, then clamped. */
function startRow(entry, { library, roots, rollData, rollDie }) {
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
    return refuse(REASON.invalidEntry, { entryId: counterId, kind: 'instance' });
  const value = clampToBounds(raw, effectiveBounds(counterId, library));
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
export function resolveStartedWith({ library, rollData = {}, rollDie }) {
  if (Number(library?.version) > ITERATIVE_LIBRARY_VERSION) {
    return refuse(REASON.versionUnsupported, { libraryVersion: library.version });
  }
  const invalid = nullNumberFault(library) ?? limitFault(library);
  if (invalid) return refuse(REASON.invalidEntry, invalid);
  const roots = rootsFor(library, { counters: new Map(), sessionCount: 0 });
  const startedWith = [];
  for (const entry of arrayOrEmpty(library?.instances)) {
    const row = startRow(entry, { library, roots, rollData, rollDie });
    if (!row.ok) return row;
    startedWith.push(row.startedWith);
  }
  return {
    ok: true,
    counters: startedWith.map(({ counterId, value }) => ({ counterId, value })),
    startedWith,
  };
}
