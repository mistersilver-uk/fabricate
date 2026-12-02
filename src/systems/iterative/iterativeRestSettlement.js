/**
 * Settles a step's Post-goal Rest once world time reaches its `readyAt` (`recipes-and-steps`
 * § Post-goal Rest): under the authority's claim, one execution journal awards the group the goal
 * selected, completes the step, records recipe use and posts the card, with no roll on it.
 */
import { arrayOrEmpty, cloneJson } from '../../utils/scalars.js';
import { CraftingLifecycleExecutor } from '../CraftingLifecycleExecutor.js';
import { resolveRunRecipe } from '../runTerms.js';
import { rehydrateVersionedToolPair, startedConsumptionState } from '../startedConsumptionState.js';
import { versionedTransitionResult } from '../versionedCommandResults.js';

import { claimedRun, underConsumedGrant } from './IterativeAttemptExecutor.js';
import { iterativeMacroFacts } from './iterativeMacroContext.js';
import { pendingRestOf } from './iterativeStepState.js';
import { settlementState, terminalAwardEffects } from './iterativeTerminalOperation.js';

/** A rest settles into the stage's `executionJournal`, on an active run only. */
export const REST_LANE = Object.freeze({
  operation: 'settleRest',
  journal: 'executionJournal',
  otherJournal: 'awardChoiceJournal',
  terminalAdmitted: false,
});

const failure = (reason, extra = {}) => ({ success: false, reason, ...extra });

/**
 * The resting step's settlement facts, rebuilt from the run without validating its Tools: the
 * started consumption, and the Tools the goal used as `hold-rest` recorded them.
 */
function restedStep(engine, run, pending) {
  const recipe = resolveRunRecipe(run, engine.recipeManager);
  const { stepIndex } = pending;
  const step = engine._executionSteps(recipe)[stepIndex];
  const record = run.steps[stepIndex];
  const selectedId = record.selectionPlan?.selectedIngredientSetId;
  const prepared = {
    executionRecipe: engine._buildStepRecipeView(recipe, step),
    startedConsumption: startedConsumptionState(record.preparedConsumption),
  };
  const toolPairs = arrayOrEmpty(record.toolPairs).map(rehydrateVersionedToolPair);
  const state = settlementState(prepared, toolPairs);
  state.usedTools = cloneJson(arrayOrEmpty(record.usedTools));
  const selectedSet = engine._selectedIngredientSet(step, selectedId);
  const macroIterative = iterativeMacroFacts(record.iterative);
  return { recipe, stepIndex, step, selectedSet, prepared, state, macroIterative };
}

function restOperation(engine, request, { pending, rested }) {
  const { actor, runId } = request;
  const { recipe, stepIndex, state } = rested;
  const { terminal, readyAt } = pending;
  const facts = { ...request, ...rested, terminal, success: true, checkResult: null };
  const effects = terminalAwardEffects(engine, state, facts);
  return {
    intent: { stepIndex, recipeId: recipe.id, trigger: 'settleRest' },
    effects: engine._captureVersionedEffectPrefixes(effects, actor, runId),
    hydrate: ({ receipts }) => engine._hydrateVersionedStageState(state, receipts),
    outcome: () => ({
      success: true,
      createdResultUuids: state.resultRecords.map((record) => record.itemUuid).filter(Boolean),
      iterative: { stepEnd: { ...terminal }, rest: { readyAt }, settled: true },
    }),
  };
}

async function settleUnderClaim(engine, request) {
  const claimed = claimedRun(engine, request);
  if (claimed.refusal) return claimed.inactive ? failure('rest-not-pending') : claimed.refusal;
  const { run } = claimed;
  const pending = pendingRestOf(run);
  if (!pending) return failure('rest-not-pending');
  const { readyAt } = pending;
  const now = engine._craftingRunManager()._nowWorldTime();
  if (now < readyAt) return failure('rest-not-due', { detail: { readyAt } });
  const rested = restedStep(engine, run, pending);
  const executor = new CraftingLifecycleExecutor({
    runManager: engine._craftingRunManager(),
    consumeExecutionGrant: () => request.trusted,
  });
  const execution = await executor.execute({
    actor: request.actor,
    runId: request.runId,
    expectedRevision: request.expectedRevision,
    requestId: request.requestId,
    executionGrant: null,
    lane: REST_LANE,
    operation: () => restOperation(engine, request, { pending, rested }),
  });
  return {
    ...versionedTransitionResult(execution.run, execution.outcome),
    iterative: execution.outcome.iterative,
  };
}

/**
 * Settles the current step's rest of `runId` under `executionGrant`: `rest-not-pending` unless it
 * rests, `rest-not-due` with `{ readyAt }` before world time reaches it, and otherwise the award
 * half of the step end. `componentSourceActors` and `recipeVisibility` are the run's.
 */
export function settleRestedStep(engine, request) {
  return underConsumedGrant(engine, request, REST_LANE.operation, (trusted) =>
    settleUnderClaim(engine, trusted)
  );
}
