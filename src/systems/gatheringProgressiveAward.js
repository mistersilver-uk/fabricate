/**
 * Progressive gathering's award: the check total spent down the task's award steps, in the order a
 * player sent with the start where the task allows it, else as authored. The order is kept on the
 * run's start snapshot, cleaned here, and never read from the live task or the client at resolve.
 */

import { resolveProgressiveAward as resolveProgressiveAwardLoop } from '../utils/progressiveAward.js';
import { applyPlayerResultOrder } from '../utils/progressiveResultOrder.js';

import { blindIgnoringReveals } from './gatheringBlindView.js';
import { iterableToArray, misconfiguredOutcome, successSets } from './gatheringEngineInternals.js';
import { grantedSteps, readAwardRule } from './gatheringProgressiveStages.js';
import { runtimeResolutionBranch } from './gatheringResolutionMode.js';
import { difficultyForResult } from './gatheringStageDifficulty.js';

/** Whether `task` lets a player's order replace the authored one: Progressive, and not forbidden. */
export function allowsPlayerResultOrder(task) {
  return (
    runtimeResolutionBranch(task) === 'progressive' && task?.allowPlayerResultReorder !== false
  );
}

/**
 * The order the GM keeps from what a start sent: its string ids naming the task's award steps,
 * once each, so never more than there are steps; null when none is kept or the task does not
 * allow one.
 */
export function keptResultOrder(task, order) {
  if (!Array.isArray(order) || !allowsPlayerResultOrder(task)) return null;
  const ids = new Set(iterableToArray(successSets(task)[0]?.results).map((result) => result?.id));
  const kept = [];
  for (const id of order) {
    if (typeof id === 'string' && ids.has(id) && !kept.includes(id)) kept.push(id);
  }
  return kept.length > 0 ? kept : null;
}

/** The steps in the order the award spends them: the run's kept order, else as authored. */
export function spentSteps(task, order = task?.playerResultOrder) {
  const results = iterableToArray(successSets(task)[0]?.results);
  const kept = keptResultOrder(task, order);
  return { results: kept ? applyPlayerResultOrder(results, kept) : results, order: kept };
}

const spentStepIds = (results) =>
  results.map((result) => ({ id: result?.id ?? null, componentId: result?.componentId ?? null }));

/**
 * A Progressive outcome: the total spent down the steps, `resolutionMeta` reporting each, and
 * `steps`, every step `{ id, componentId }` in the order spent, so the Journal reads them from the
 * run and never from the live task. A run that started blind records no `steps`, as it records
 * no start stamina: `environment` and `viewer` say whether it did.
 */
export function resolveProgressiveAward({ system, task, checkResult, environment, viewer }) {
  const group = successSets(task)[0];
  if (!group) {
    return misconfiguredOutcome({
      code: 'MISSING_RESULT_GROUP',
      message: 'Progressive gathering requires one result group',
    });
  }

  const value = Number(checkResult?.value);
  if (!Number.isFinite(value)) {
    return misconfiguredOutcome({
      code: 'MALFORMED_CHECK_RESULT',
      message: 'Progressive gathering check must return a numeric value',
      checkResult,
    });
  }

  const { awardMode, awardStages } = readAwardRule(system?.gatheringCraftingCheck?.progressive);
  const { results, order } = spentSteps(task);

  // Gathering validated `value` above and clamps it at zero before the shared loop.
  // `invalidCost: 'fail'` short-circuits with `invalidResultId`, raised here as a
  // misconfiguration; the budget is zeroed after a `partial` tail award.
  const { awarded, remaining, invalidResultId, partialResult, haltedResult, skippedResults } =
    resolveProgressiveAwardLoop({
      results,
      initialRemaining: Math.max(0, value),
      costFor: (result) => difficultyForResult(system, result),
      awardMode,
      invalidCost: 'fail',
      zeroRemainingOnPartial: true,
    });

  if (invalidResultId !== undefined) {
    // A difficulty changed after start; the start gate refuses one already invalid. The abort
    // returns before the award, so it fires no complication.
    return misconfiguredOutcome({
      code: 'INVALID_PROGRESSIVE_DIFFICULTY',
      message: 'Progressive gathering result references a component without valid difficulty',
      checkResult,
    });
  }
  const { granted, metIds } = grantedSteps(awarded, awardStages);

  return {
    status: awarded.length > 0 || checkResult?.status === 'success' ? 'succeeded' : 'failed',
    resultGroups: [{ ...group, results: granted }],
    checkResult: {
      ...checkResult,
      // The same five flat keys `ResolutionModeService._resolveProgressiveResultGroups` publishes,
      // one shape across all three activities, plus the order spent when it was a player's.
      resolutionMeta: {
        awardedResultIds: granted.map((result) => result.id),
        remaining,
        partialResultId: partialResult?.id ?? null,
        haltedResultId: haltedResult?.id ?? null,
        skippedResultIds: skippedResults.map((result) => result.id),
        ...(metIds.length > 0 && { metResultIds: metIds }),
        ...(order && { resultOrder: order }),
        ...(!blindIgnoringReveals({ environment, viewer }) && { steps: spentStepIds(results) }),
      },
    },
  };
}
