/**
 * Cancelling a crafting Open Group Check (`data-models/spec.md` § Group Check Open, Finish and
 * Cancel, and § Group Check Materials): the active GM returns what the check took, or forfeits it,
 * then archives the run `cancelled`, each write recorded in the run's execution journal.
 */
import { CraftingLifecycleExecutor } from '../CraftingLifecycleExecutor.js';
import { prePlanRefusal } from '../iterative/iterativeRefusals.js';
import { definiteEffectRefusal } from '../runHistoryEvidence.js';
import { resolveRunRecipe } from '../runTerms.js';

import { journalUnsettled } from './groupAuthorizer.js';
import { GROUP_COMMAND_REFUSALS, groupRefusal, holdsGroupCheck } from './groupCommandGuard.js';
import { returnGroupMaterials } from './groupReturnWriter.js';
import { isDamagedGroupCheck, normalizeOpenGroupCheck } from './openCheck.js';

/** The stored record closed as cancelled; a damaged one keeps what it holds. */
function cancelledRecord(raw, now) {
  const kept = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return { ...kept, status: 'cancelled', closeReason: 'cancelled', closedAt: now };
}

/**
 * Whether closing returns what was taken: only before any Group Stage roll and before the final
 * roll. A damaged record returns what its receipts hold.
 */
const returnsMaterials = (check) =>
  isDamagedGroupCheck(check) || check.contributions.every((entry) => entry.role === 'help');

/** The effect that returns the current stage's receipts by increment, and its currency. */
function returnEffect(engine, { actor, run, recipe }) {
  const prepared = run.steps?.[Number(run.currentStepIndex)]?.preparedConsumption ?? null;
  const rows = prepared?.consumedSummary ?? [];
  const spends = prepared?.currencySpends ?? [];
  if (rows.length === 0 && spends.length === 0) return [];
  const system = engine._getRecipeSystem(recipe ?? { craftingSystemId: run.craftingSystemId });
  return [
    {
      effectId: 'return-group-materials',
      kind: 'returnGroupMaterials',
      planned: { rows: structuredClone(rows), currencySpends: structuredClone(spends) },
      apply: async () => {
        const returned = await returnGroupMaterials({ engine, system, rows });
        if (!returned.ok && !returned.compensationFailed && returned.missing.length === 0) {
          throw definiteEffectRefusal('The group check materials could not be returned');
        }
        if (returned.compensationFailed) {
          throw new Error('A group check return failed and could not be compensated');
        }
        const refund =
          spends.length > 0 ? await engine._refundCraftCurrency(actor, recipe, spends) : null;
        return {
          returned: returned.returned,
          missing: returned.missing,
          currencyRefunded: refund === null ? null : refund.valid === true,
        };
      },
    },
  ];
}

/** Returns or forfeits what the check took, then archives the run `cancelled`, as one plan. */
async function closeCheck(deps, command, run) {
  const { actor, requestId } = command;
  const engine = deps.engine();
  const manager = deps.runManager();
  const check = normalizeOpenGroupCheck(run.groupCheck, { starterUuid: actor.uuid });
  const recipe = resolveRunRecipe(run, engine?.recipeManager);
  const returning = returnsMaterials(check);
  const now = deps.worldTime();
  const executor = new CraftingLifecycleExecutor({
    runManager: manager,
    consumeExecutionGrant: () => ({ operationId: requestId }),
  });
  const execution = await executor.execute({
    actor,
    runId: run.id,
    expectedRevision: run.runRevision,
    requestId,
    operation: {
      intent: { kind: 'groupCancel', returning },
      effects: [
        ...(returning ? returnEffect(engine, { actor, run, recipe }) : []),
        {
          effectId: 'close-group-check',
          kind: 'closeGroupCheck',
          planned: { status: 'cancelled' },
          apply: async ({ run: current }) => {
            const closed = { ...current, groupCheck: cancelledRecord(current.groupCheck, now) };
            await manager.completeRun(actor, closed, 'cancelled', {
              executionOperationId: requestId,
            });
            return { closedAt: now };
          },
        },
      ],
      outcome: ({ receipts }) => {
        const receipt = receipts['return-group-materials'] ?? null;
        return {
          success: true,
          cancelled: true,
          refunded: returning && receipt !== null && receipt.missing.length === 0,
          restoredCount: receipt?.returned ?? 0,
        };
      },
    },
  });
  return { ...execution.outcome, runId: run.id, status: 'cancelled' };
}

/**
 * A GM's close of a check whose journal needs recovery, as after a take that was cut off: what
 * the journal's applied takes record is returned, and the run is archived without a new plan,
 * its journal kept as `recoveredExecutionJournal`.
 */
async function closeRecovering(deps, command, run) {
  const engine = deps.engine();
  const taken = (effect) => effect.kind === 'consumeIngredients' && effect.phase === 'applied';
  const rows = (run.executionJournal.effects ?? []).flatMap((effect) =>
    taken(effect) ? (effect.receipt?.items ?? []) : []
  );
  const system = engine._getRecipeSystem({ craftingSystemId: run.craftingSystemId });
  const returned = await returnGroupMaterials({ engine, system, rows });
  // The journal that needed recovery is archived beside the run as evidence, no longer as its own.
  const { executionJournal, ...rest } = run;
  const closed = {
    ...rest,
    recoveredExecutionJournal: executionJournal,
    groupCheck: cancelledRecord(run.groupCheck, deps.worldTime()),
  };
  await deps.runManager().completeRun(command.actor, closed, 'cancelled');
  const refunded = returned.ok && returned.returned > 0;
  return { success: true, cancelled: true, refunded, restoredCount: returned.returned };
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
  const run = manager.getActiveRun?.(command.actor, command.runId) ?? null;
  // A check whose run is gone is closed; a closed record on an active run resumes its close.
  if (!run?.groupCheck) return groupRefusal('check-closed');
  if (journalUnsettled(run)) {
    const gmClose = command.sender?.isGM === true && run.executionJournal.status !== 'planned';
    if (!gmClose) return groupRefusal(GROUP_COMMAND_REFUSALS.recovering);
    return closeRecovering(deps, command, run);
  }
  const check = normalizeOpenGroupCheck(run.groupCheck, { starterUuid: command.actor.uuid });
  if (isDamagedGroupCheck(check) && command.sender?.isGM !== true) {
    return groupRefusal('check-damaged');
  }
  try {
    return await closeCheck(deps, command, run);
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
