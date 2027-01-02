/**
 * The materials of a crafting group check opened with `setAside` off (`data-models/spec.md`
 * § Group Check Materials): the GM checks stock before the first Group Stage roll or the final
 * roll, and that roll takes them through the start commit before it is recorded.
 */
import { resolveRunRecipe } from '../runTerms.js';

import { GROUP_COMMAND_REFUSALS, groupRefusal } from './groupCommandGuard.js';

/** Whether the check on `run` holds its materials: set aside at open, or taken since. */
function materialsHeld(engine, run) {
  const record = run?.groupCheck;
  return record?.materialsTaken === true || engine._versionedStageStarted(run);
}

/** The materials legs over `deps` (see `withCraftingGroupOperations`). */
export function craftingGroupMaterials(deps) {
  /** The host run's current stage, as the start commit reads it, or null. */
  async function stageOf({ run, starter, presentTools }) {
    const engine = deps.engine(presentTools);
    const recipe = resolveRunRecipe(run, engine?.recipeManager);
    const stepIndex = Number(run?.currentStepIndex);
    const step = recipe ? engine._executionSteps(recipe)[stepIndex] : null;
    const selection = engine._lockedStageSelection(run, stepIndex, null);
    const selectedSet = step
      ? engine._selectedIngredientSet(step, selection.selectedIngredientSetId)
      : null;
    const sources = await deps.sourceActors(run, starter);
    if (!selectedSet || !sources) return null;
    return { engine, recipe, step, stepIndex, selectedSet, selection, sources };
  }

  /** Whether a roll under `parsed` must first find the materials: their first taker, or the final. */
  function needsStock(run, parsed) {
    if (parsed?.role !== 'stage' && parsed?.role !== 'final') return false;
    return !materialsHeld(deps.engine(), run);
  }

  /** `materials-unavailable` when the stock the roll needs is not there; null otherwise. */
  async function stockRefusal({ run, starter, parsed, presentTools }) {
    if (!needsStock(run, parsed)) return null;
    const stage = await stageOf({ run, starter, presentTools });
    const prepared = stage
      ? await stage.engine._prepareFreshVersionedStage(
          {
            run,
            actor: starter,
            componentSourceActors: stage.sources,
            recipe: stage.recipe,
            step: stage.step,
            selectedSet: stage.selectedSet,
            selectionPlan: stage.selection,
          },
          { iterativeStart: false }
        )
      : null;
    return prepared?.valid ? null : groupRefusal(GROUP_COMMAND_REFUSALS.materialsUnavailable);
  }

  /**
   * Takes the materials for the first Group Stage roll or the final roll, through the start
   * commit, before the roll is recorded. Answers the host run after the take, the run unchanged
   * when nothing is taken, or a refusal.
   */
  async function takeForRoll({ command, host, parsed }) {
    if (!needsStock(host.run, parsed)) return { run: host.run };
    const stage = await stageOf({ ...host, presentTools: command.payload?.presentTools });
    if (!stage) return groupRefusal(GROUP_COMMAND_REFUSALS.materialsUnavailable);
    const committed = await stage.engine._commitVersionedStageStart({
      actor: host.starter,
      componentSourceActors: stage.sources,
      run: host.run,
      recipe: stage.recipe,
      step: stage.step,
      stepIndex: stage.stepIndex,
      selectedSet: stage.selectedSet,
      selectionPlan: stage.selection,
      historySnapshots: stage.engine._stageHistorySnapshots({
        recipe: stage.recipe,
        step: stage.step,
        actor: host.starter,
        viewer: deps.user(host.run.userId),
        sourceActors: stage.sources,
      }),
      requiredSeconds: 0,
      // Its own journal key: a final roll's craft runs later in the same command.
      trusted: { operationId: `${command.requestId}:take` },
      requestId: `${command.requestId}:take`,
    });
    if (committed?.success !== true) {
      return committed?.reason
        ? committed
        : groupRefusal(GROUP_COMMAND_REFUSALS.materialsUnavailable);
    }
    return { run: committed.run, taken: true };
  }

  return { stockRefusal, takeForRoll };
}
