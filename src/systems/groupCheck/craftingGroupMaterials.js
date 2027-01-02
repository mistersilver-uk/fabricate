/**
 * The materials of a crafting group check opened with `setAside` off (`data-models/spec.md`
 * § Group Check Materials): the GM checks stock before the first Group Stage roll or the final
 * roll, and the first Group Stage roll takes them; a one-roll check's finish takes them itself.
 */
import { resolveRunRecipe } from '../runTerms.js';

import { GROUP_COMMAND_REFUSALS, groupRefusal } from './groupCommandGuard.js';
import { normalizeOpenGroupCheck } from './openCheck.js';

/** Whether the check on `run` holds its materials: set aside at open, or taken since. */
function materialsHeld(engine, run) {
  const record = run?.groupCheck;
  return record?.materialsTaken === true || engine._versionedStageStarted(run);
}

/** The materials legs over `deps` (see `withCraftingGroupOperations`). */
export function craftingGroupMaterials(deps) {
  /** The host run's current stage, as the start commit reads it, or null. */
  async function stageOf({ run, starter }) {
    const engine = deps.engine();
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
  async function stockRefusal({ run, starter, parsed }) {
    if (!needsStock(run, parsed)) return null;
    const stage = await stageOf({ run, starter });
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
   * Takes the materials for the first Group Stage roll, through the start commit, before the roll
   * is recorded. Answers the host run after the take, the run unchanged when nothing is taken, or
   * a refusal.
   */
  async function takeForRoll({ command, host, parsed }) {
    const check = normalizeOpenGroupCheck(host.run?.groupCheck);
    const staged = check.settings?.rollShape === 'stages';
    if (!staged || !needsStock(host.run, parsed)) return { run: host.run };
    const stage = await stageOf(host);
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
      trusted: { operationId: command.requestId },
      requestId: command.requestId,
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
