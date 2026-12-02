/**
 * Takes one Iterative Attempt under the authority's claim (`recipes-and-steps` § Iterative Step
 * Lifecycle): re-reads and re-checks the run, resolves the attempt, and persists a material-free
 * non-terminal one as one revision-checked run write; the rest settle through the run's execution
 * journal. Every throw before a plan is written is a refusal.
 */
import { RUN_JOURNAL_KEYS } from '../runJournalReconstruction.js';
import { applyGuardedRunMutation, assertRunLifecycleMutation } from '../runLifecycleState.js';
import {
  authorityUnavailableResult,
  versionedTransitionResult,
} from '../versionedCommandResults.js';

import { iterativeCheckOff, landedCheckSummary } from './checkLanding.js';
import { inspectIterativeAttempt, iterativeCheckSummary } from './iterativeAttemptCheck.js';
import { appendAttemptEntry, recordAttemptOnRun } from './iterativeStepState.js';
import { resolveAttempt } from './resolveAttempt.js';
import { ITERATIVE_SUPPLY_REFUSALS, spendFlagPatch } from './sessionSupply.js';

/** An Iterative Attempt journals into the stage's `executionJournal`, on an active run only. */
export const ITERATIVE_LANE = Object.freeze({
  operation: 'takeAction',
  journal: 'executionJournal',
  otherJournal: 'awardChoiceJournal',
  terminalAdmitted: false,
});

/** The refusal each code thrown before a plan is written answers; nothing was written for any. */
const PRE_PLAN_REASONS = new Map([
  ['STALE_RUN_REVISION', 'stale-run'],
  ['EXECUTION_IN_PROGRESS', 'executionInProgress'],
  ['EXECUTION_RECOVERY_REQUIRED', 'recoveryRequired'],
  ['RUN_PAUSED', 'lifecycle-refused'],
  ['RUN_NOT_FOUND', 'lifecycle-refused'],
  ['STALE_RUN_STAGE', 'lifecycle-refused'],
  ['PLAN_MISMATCH', 'lifecycle-refused'],
  ['LEGACY_RUN', 'lifecycle-refused'],
  ['LIFECYCLE_OPERATION_UNAVAILABLE', 'lifecycle-refused'],
  ['UNSUPPORTED_RUN', 'lifecycle-refused'],
  ['SESSION_SUPPLY_EMPTY', ITERATIVE_SUPPLY_REFUSALS.empty],
  ['SESSION_SUPPLY_UNAVAILABLE', ITERATIVE_SUPPLY_REFUSALS.unavailable],
]);

const failure = (reason, extra = {}) => ({ success: false, reason, ...extra });

function prePlanRefusal({ code, message }) {
  const reason = PRE_PLAN_REASONS.get(code);
  if (!reason) return null;
  return reason === 'lifecycle-refused' ? failure(reason, { message }) : failure(reason);
}

/** The run under the claim, or the refusal that keeps it unchanged, `inactive` for no active run. */
export function claimedRun(engine, { actor, runId, expectedRevision }) {
  const runManager = engine._craftingRunManager();
  runManager?.invalidateCache?.(actor?.id);
  const run = runManager?.getActiveRun?.(actor, runId) ?? null;
  if (!run) {
    return {
      refusal: failure('lifecycle-refused', { message: 'The run is not active.' }),
      inactive: true,
    };
  }
  assertRunLifecycleMutation(run, { currentOnly: true, expectedRevision });
  if (RUN_JOURNAL_KEYS.some((key) => run[key] && run[key].status !== 'committed')) {
    return { refusal: failure('recoveryRequired') };
  }
  return { run };
}

/** Whether the grant's prepared check is this action's own: one for a roll, none otherwise. */
function checkMatches({ action, library }, trusted) {
  const prepared = trusted?.preparedActionId;
  if (action.check !== 'roll' || iterativeCheckOff(library.check)) return !prepared;
  return prepared === action.id && Boolean(trusted?.resolvedCheckResult);
}

/**
 * `{ check }`: `null` for an action with no check, the Landing Outcome while the terms' check is
 * off, else the rolled summary; or the `roll-unavailable` refusal of a landing that resolves none.
 */
function attemptCheck({ action, library }, run, trusted) {
  if (action.check !== 'roll') return { check: null };
  if (!iterativeCheckOff(library.check)) {
    return { check: iterativeCheckSummary(trusted.resolvedCheckResult) };
  }
  const check = landedCheckSummary(library.check, run.termsSnapshot.craftingCheck?.routed);
  return check ? { check } : { refusal: failure('roll-unavailable') };
}

/** `next` with `toolBreakOwed` latched by the first checked attempt whose trigger fires. */
function latchToolBreak(engine, { next, entry, recipe, trusted, checked }) {
  if (!checked || next.toolBreakOwed !== null) return next;
  const system = engine._getRecipeSystem(recipe);
  const decision = engine._resolveCraftingBreakageDecision(
    system,
    recipe,
    trusted.resolvedCheckResult
  );
  return decision.forceBreak ? { ...next, toolBreakOwed: { attempt: entry.attempt } } : next;
}

/** `next` resting from the inspection's `now` when it meets its step's goal and the step has a rest. */
function restingAtGoal(engine, next, { library, now }) {
  const rest = library.step?.rest;
  if (next.terminal?.kind !== 'success' || !rest) return next;
  const readyAt = now + engine._craftingRunManager().durationToSeconds(rest.time);
  return { ...next, rest: { readyAt } };
}

/** The one run write of a material-free non-terminal attempt, its session spent in it. */
async function persistAttempt(engine, { actor, run, inspected, next, checked, expectedRevision }) {
  recordAttemptOnRun(run, inspected.stepIndex, next, { checked });
  const runManager = engine._craftingRunManager();
  const { spend } = inspected;
  const flagPatch = spend ? spendFlagPatch(spend.readPolicy, spend) : undefined;
  const outcome = await applyGuardedRunMutation(() =>
    runManager.updateRun(actor, run, { expectedRevision, flagPatch })
  );
  if (outcome.refused) return prePlanRefusal(outcome.refused) ?? failure('lifecycle-refused');
  return outcome.run;
}

async function resolveAndPersist(engine, request, settleJournalled) {
  const claimed = claimedRun(engine, request);
  if (claimed.refusal) return claimed.refusal;
  const { run } = claimed;
  const inspected = await inspectIterativeAttempt(engine, { ...request, run });
  if (inspected.refusal) return inspected.refusal;
  if (!checkMatches(inspected, request.trusted)) {
    return failure('check-mismatch', { detail: { actionId: request.actionId } });
  }
  const { check, refusal } = attemptCheck(inspected, run, request.trusted);
  if (refusal) return refusal;
  const resolved = resolveAttempt({ ...inspected, check, rollDie: engine.rollDie });
  if (!resolved.ok) return failure(resolved.reason, { detail: resolved.detail });
  const checked = check !== null && check.landed !== true;
  const used = inspected.materials?.used ?? [];
  const entry = { ...resolved.entry, requestId: request.attemptId, used };
  const appended = appendAttemptEntry(resolved.next, entry, request.attemptId);
  const latched = latchToolBreak(engine, {
    next: appended,
    entry,
    recipe: inspected.recipe,
    trusted: request.trusted,
    checked,
  });
  const next = restingAtGoal(engine, latched, inspected);
  if (resolved.terminal || inspected.materials) {
    return settleJournalled(engine, { ...request, run, inspected, next, entry, checked });
  }
  const saved = await persistAttempt(engine, { ...request, run, inspected, next, checked });
  if (saved?.success === false) return saved;
  return {
    ...versionedTransitionResult(saved, { success: true }),
    iterative: { attempt: next.log.at(-1), stepEnd: null, rest: null, replayed: false },
  };
}

/**
 * Runs `body({ ...request, trusted })` once `operation`'s execution grant is consumed, answering
 * each code thrown before a plan is written as its refusal.
 */
export async function underConsumedGrant(engine, request, operation, body) {
  const { actor, runId, expectedRevision, requestId, executionGrant } = request;
  let trusted;
  try {
    trusted = await engine._consumeVersionedGrant(executionGrant, {
      operation,
      actor,
      runId,
      expectedRevision,
      requestId,
    });
  } catch (error) {
    if (error?.code === 'AUTHORITY_UNAVAILABLE') return authorityUnavailableResult();
    throw error;
  }
  try {
    return await body({ ...request, trusted });
  } catch (error) {
    const refusal = prePlanRefusal(error ?? {});
    if (refusal) return refusal;
    throw error;
  }
}

/**
 * One Iterative Attempt of `actionId` under `executionGrant`, recorded as `attemptId`. A committed
 * attempt answers `success: true` with `iterative: { attempt, stepEnd, rest, replayed: false }`,
 * even when its step failed; `success: false` is a refusal unless it carries `recoveryRequired`.
 */
export function takeIterativeAttempt(engine, request, { settleJournalled }) {
  return underConsumedGrant(engine, request, ITERATIVE_LANE.operation, (trustedRequest) =>
    resolveAndPersist(engine, trustedRequest, settleJournalled)
  );
}
