/**
 * Cancelling a crafting Open Group Check (`data-models/spec.md` § Group Check Open, Finish and
 * Cancel, § Group Check Materials and § Group Check Recovery): the active GM returns what the
 * check took, or forfeits it, then archives the run, as one plan in the run's execution journal.
 */
import { CraftingLifecycleExecutor } from '../CraftingLifecycleExecutor.js';
import { prePlanRefusal } from '../iterative/iterativeRefusals.js';
import { definiteEffectRefusal } from '../runHistoryEvidence.js';
import { resolveRunRecipe } from '../runTerms.js';

import {
  journalUnsettled,
  moveUnsettledJournal,
  recoveredSettlement,
  recoveryPending,
} from './craftingGroupRecovery.js';
import { GROUP_COMMAND_REFUSALS, groupRefusal, holdsGroupCheck } from './groupCommandGuard.js';
import { returnGroupMaterials } from './groupReturnWriter.js';
import { isDamagedGroupCheck, normalizeOpenGroupCheck } from './openCheck.js';

/** The stored record closed for `reason`; a damaged one keeps what it holds. */
function closedRecord(raw, now, reason) {
  const kept = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return { ...kept, status: reason, closeReason: reason, closedAt: now };
}

/**
 * Whether closing returns what was taken: only before any Group Stage roll and before the final
 * roll. A damaged record returns what its receipts hold.
 */
const returnsMaterials = (check) =>
  isDamagedGroupCheck(check) || check.contributions.every((entry) => entry.role === 'help');

/** The current stage's start record: what its take spent. */
const preparedOf = (run) => run.steps?.[Number(run.currentStepIndex)]?.preparedConsumption ?? null;

/** The settlement of an ordinary cancel: the current stage's receipts, when the rule returns them. */
function ordinarySettlement(run, returning) {
  const prepared = preparedOf(run);
  return {
    status: 'cancelled',
    returning,
    rows: returning ? (prepared?.consumedSummary ?? []) : [],
    spends: returning ? (prepared?.currencySpends ?? []) : [],
    uncertain: false,
  };
}

/** The effect that returns `rows` by increment, then refunds `spends`. */
function returnEffect(engine, { actor, recipe, rows, spends }) {
  const system = engine._getRecipeSystem(recipe);
  return {
    effectId: 'return-group-materials',
    kind: 'returnGroupMaterials',
    planned: { rows: structuredClone(rows), currencySpends: structuredClone(spends) },
    apply: async () => {
      const returned = await returnGroupMaterials({ system, rows });
      if (returned.failed && returned.uncertain) {
        throw new Error('A group check return may have changed stock and needs recovery');
      }
      if (returned.failed) {
        throw definiteEffectRefusal('The group check materials were not returned');
      }
      const refund =
        spends.length > 0 ? await engine._refundCraftCurrency(actor, recipe, spends) : null;
      const currencyRefunded = refund === null ? null : refund.valid === true;
      return {
        returned: returned.returned,
        missing: returned.missing,
        receipts: returned.receipts,
        currencyRefunded,
        complete: returned.ok && currencyRefunded !== false,
      };
    },
  };
}

/** The reply fields of a close, from what its return did. */
function closeOutcome(settlement, returned) {
  const complete = returned ? returned.complete === true : true;
  const refunded = settlement.returning && complete && !settlement.uncertain;
  return {
    success: true,
    cancelled: settlement.status === 'cancelled',
    refunded,
    partialRefund: settlement.returning && !refunded,
    restoredCount: returned?.returned ?? 0,
    detail: {
      closeReason: settlement.closeReason ?? 'cancelled',
      finished: settlement.status !== 'cancelled',
      uncertain: settlement.uncertain,
    },
  };
}

/** Returns what `settlement` names, then archives the run with its status, as one plan. */
async function closeCheck(deps, command, run, settlement) {
  const { actor, requestId } = command;
  const engine = deps.engine();
  const manager = deps.runManager();
  const recipe = resolveRunRecipe(run, engine?.recipeManager) ?? {
    craftingSystemId: run.craftingSystemId,
  };
  const reason = settlement.closeReason ?? 'cancelled';
  const now = deps.worldTime();
  const returns = settlement.rows.length > 0 || settlement.spends.length > 0;
  const executor = new CraftingLifecycleExecutor({
    runManager: manager,
    consumeExecutionGrant: () => ({ operationId: requestId }),
  });
  const { returning, status, uncertain } = settlement;
  const execution = await executor.execute({
    actor,
    runId: run.id,
    expectedRevision: run.runRevision,
    requestId,
    operation: {
      intent: { kind: 'groupCancel', returning, status, closeReason: reason, uncertain },
      effects: [
        ...(returns ? [returnEffect(engine, { actor, recipe, ...settlement })] : []),
        {
          effectId: 'close-group-check',
          kind: 'closeGroupCheck',
          planned: { status, closeReason: reason },
          apply: async ({ run: current }) => {
            const closed = {
              ...current,
              groupCheck: closedRecord(current.groupCheck, now, reason),
            };
            await manager.completeRun(actor, closed, status, { executionOperationId: requestId });
            return { closedAt: now };
          },
        },
      ],
      outcome: ({ receipts }) =>
        closeOutcome(settlement, receipts['return-group-materials'] ?? settlement.returned),
    },
  });
  return { ...execution.outcome, runId: run.id, status };
}

/** The host run as a GM's close reads it: an unsettled journal moved aside first. */
async function closableRun(deps, command, run) {
  if (!journalUnsettled(run)) return run;
  return moveUnsettledJournal(deps.runManager(), command.actor, run.id);
}

/** The group `cancel`; a run holding no check goes on to the ordinary cancel. */
async function cancel(deps, operations, command) {
  if (!holdsGroupCheck(command.run)) return operations.cancel(command);
  const granted = deps.consumeGrant(command.executionGrant, {
    operation: 'cancel',
    actor: command.actor,
    runId: command.runId,
    expectedRevision: command.expectedRevision,
    requestId: command.requestId,
  });
  if (!granted) return groupRefusal('execution-grant-invalid');
  const manager = deps.runManager();
  manager.invalidateCache?.(command.actor?.id);
  const gm = command.sender?.isGM === true;
  let run = manager.getActiveRun?.(command.actor, command.runId) ?? null;
  // A check whose run is gone is closed; a closed record on an active run resumes its close.
  if (!run?.groupCheck) return groupRefusal('check-closed');
  if (recoveryPending(run) && !gm) return groupRefusal(GROUP_COMMAND_REFUSALS.recovering);
  const check = normalizeOpenGroupCheck(run.groupCheck, { starterUuid: command.actor.uuid });
  if (isDamagedGroupCheck(check) && !gm) return groupRefusal('check-damaged');
  try {
    run = await closableRun(deps, command, run);
    if (!run?.groupCheck) return groupRefusal('check-closed');
    const returning = returnsMaterials(check);
    const settlement = run.recoveredExecutionJournal
      ? recoveredSettlement(run, { returning, prepared: preparedOf(run) })
      : ordinarySettlement(run, returning);
    return await closeCheck(deps, command, run, settlement);
  } catch (error) {
    const refusal = prePlanRefusal(error ?? {});
    if (refusal) return refusal;
    if (error?.code === 'HISTORY_EFFECT_REFUSED') return groupRefusal('materials-return-failed');
    throw error;
  }
}

/** The group `cancel` over `deps` (see `withCraftingGroupOperations`); any other goes on. */
export function craftingGroupCloser(deps, operations) {
  return { cancel: (command) => cancel(deps, operations, command) };
}
