/**
 * The journalled Iterative Attempt's settlement (`resolution-modes` § Iterative Terminal Routing,
 * `recipes-and-steps` § Action Materials on Iterative Attempts, § Post-goal Rest): one execution
 * journal that uses up the attempt's materials and records it, then at a terminal uses the step's
 * Tools and either holds a resting goal or awards the selected result group at most once,
 * completes the step, records recipe use and posts the card.
 */
import { cloneJson } from '../../utils/scalars.js';
import { checkDisplayForCard, rollTotalForCard, tierStepForCard } from '../craftCardFields.js';
import { CraftingLifecycleExecutor } from '../CraftingLifecycleExecutor.js';
import { craftingStepHistoryEvidence } from '../craftingStepHistoryEvidence.js';
import { stageAwardHistory, versionedAwardEffects } from '../resultKindAward.js';
import { isDefiniteEffectRefusal, mapConsumedIngredientRef } from '../runHistoryEvidence.js';
import { snapshotVersionedToolPair } from '../startedConsumptionState.js';
import { effectiveToolBreakageAuthority } from '../toolBreakageAuthority.js';
import { versionedTransitionResult } from '../versionedCommandResults.js';

import { materialEffects } from './attemptMaterialEffects.js';
import { ITERATIVE_MATERIAL_REFUSALS } from './attemptMaterials.js';
import { ITERATIVE_LANE } from './IterativeAttemptExecutor.js';
import { iterativeMacroFacts } from './iterativeMacroContext.js';
import { recordAttemptOnRun } from './iterativeStepState.js';
import { spendFlagPatch } from './sessionSupply.js';

/** The settlement's working state, seeded from what the step spent when it started. */
export function settlementState(prepared, toolPairs) {
  const started = prepared.startedConsumption ?? {};
  return {
    consumedItems: started.consumedItems ?? [],
    resolvedEssences: started.resolvedEssences ?? null,
    essenceEnabled: started.essenceEnabled ?? null,
    usedTools: [],
    resultItems: [],
    resultRecords: [],
    resolutionMeta: null,
    toolPairs: [...toolPairs],
  };
}

/**
 * Records the attempt and spends its session in one run write. The inspection under the claim
 * authorized the spend, so it floors at zero under the inspected policy and never refuses.
 */
function recordAttemptEffect(engine, { actor, runId, stepIndex, next, checked, entry, spend }) {
  return {
    effectId: 'record-attempt',
    kind: 'recordIterativeAttempt',
    planned: { runId, stepIndex, attempt: entry.attempt },
    apply: async ({ trusted }) => {
      const current = engine._freshVersionedRun(actor, runId);
      recordAttemptOnRun(current, stepIndex, next, { checked });
      const saved = await engine._craftingRunManager().updateRun(actor, current, {
        expectedRevision: current.runRevision,
        executionOperationId: trusted.operationId,
        flagPatch: spend && spendFlagPatch(() => spend.policy, spend, { floor: true }),
      });
      return { runRevision: saved.runRevision };
    },
  };
}

/** Tools are used, and broken when a check latched `toolBreakOwed`, at every step end. */
function applyToolsEffect(engine, state, { prepared, next }) {
  const recipe = prepared.executionRecipe;
  return {
    effectId: 'apply-tools',
    kind: 'applyToolUsage',
    planned: prepared.plan.toolItemUuids,
    apply: async () => {
      const authority = effectiveToolBreakageAuthority(engine._getRecipeSystem(recipe));
      const forceBreak = next.toolBreakOwed !== null;
      state.usedTools = await engine._applyToolBreakage(recipe, state.toolPairs, {
        forceBreak,
        authority,
      });
      return { tools: cloneJson(state.usedTools) };
    },
  };
}

/** At a resting goal: records the Tools the goal used on the step, for the rest's settlement. */
function holdRestEffect(engine, state, { actor, runId, stepIndex }) {
  return {
    effectId: 'hold-rest',
    kind: 'holdIterativeRest',
    planned: { runId, stepIndex },
    apply: async ({ trusted }) => {
      const current = engine._freshVersionedRun(actor, runId);
      const record = current.steps[stepIndex];
      record.usedTools = cloneJson(state.usedTools);
      record.toolPairs = state.toolPairs.map(snapshotVersionedToolPair);
      const saved = await engine._craftingRunManager().updateRun(actor, current, {
        expectedRevision: current.runRevision,
        executionOperationId: trusted.operationId,
      });
      return { runRevision: saved.runRevision };
    },
  };
}

/** The selected group's award effects, none when the terminal selected no group. */
function awardEffects(engine, state, { actor, runId, prepared, step, selectedSet, ...facts }) {
  const { terminal, checkResult, macroIterative } = facts;
  const group = (step.resultGroups ?? []).find((entry) => entry?.id === terminal.resultGroupId);
  if (!group) return [];
  const createItems = () =>
    engine._createResultItems(
      actor,
      prepared.executionRecipe,
      step,
      selectedSet,
      state.consumedItems,
      state.toolPairs,
      checkResult,
      terminal.resultGroupId,
      {
        precomputedEssences: state.resolvedEssences,
        essenceEnabled: state.essenceEnabled,
        resolveComponent: prepared.resolveComponent,
        deferRewards: true,
        macro: { iterative: macroIterative },
      }
    );
  const recipe = prepared.executionRecipe;
  const seams = engine._rewardSeams();
  return versionedAwardEffects(state, {
    groups: [group],
    createItems,
    actor,
    recipe,
    runId,
    seams,
  });
}

/** Completes the step on the step's own captured evidence, and never with a `lastCheckResult`. */
function finalizeEffect(engine, state, { actor, runId, stepIndex, selectedSet, success }) {
  return {
    effectId: 'finalize-iterative-step',
    kind: 'finalizeIterativeStep',
    planned: { runId, stepIndex, success },
    apply: async ({ trusted }) => {
      const current = engine._freshVersionedRun(actor, runId);
      const { resolutionSnapshot, presentationSnapshot } = current.steps[stepIndex];
      const payload = {
        selectedIngredientSetId: selectedSet?.id,
        consumedIngredients: state.consumedItems.map(mapConsumedIngredientRef),
        usedTools: state.usedTools,
        ...stageAwardHistory(state),
        ...craftingStepHistoryEvidence(
          { resolutionSnapshot, presentationSnapshot },
          { executed: true }
        ),
      };
      const options = {
        expectedRevision: current.runRevision,
        executionOperationId: trusted.operationId,
      };
      const runManager = engine._craftingRunManager();
      const completed = success
        ? await runManager.completeStepSuccess(actor, current, stepIndex, payload, options)
        : await runManager.completeStepFailure(
            actor,
            current,
            stepIndex,
            'iterativeFailure',
            payload,
            options
          );
      return { status: completed.status, runRevision: completed.runRevision };
    },
  };
}

function recordRecipeUseEffect({ actor, componentSourceActors, recipe, recipeVisibility }) {
  if (!recipeVisibility) return [];
  return [
    {
      effectId: 'record-recipe-use',
      kind: 'recordRecipeUse',
      planned: { recipeId: recipe.id },
      apply: async () => {
        await recipeVisibility.applyRecipeItemUseOnCraft({
          recipe,
          craftingActor: actor,
          componentSourceActors,
        });
        return { recorded: true };
      },
    },
  ];
}

/** The craft card, last, so it reports the settled run; a checked end's card claims its roll. */
function postChatEffect(engine, state, { actor, recipe, success, checkResult }) {
  return {
    effectId: 'post-chat',
    kind: 'postCraftChat',
    planned: { success },
    apply: async () => {
      await engine._postCraftChatMessage({
        success,
        craftingActor: actor,
        recipe,
        consumedIngredients: state.consumedItems,
        tools: state.toolPairs,
        createdResults: state.resultItems,
        failureReason: success ? null : 'iterativeFailure',
        rollValue: checkResult ? rollTotalForCard(checkResult) : null,
        tierStep: checkResult ? tierStepForCard(checkResult) : null,
        check: checkResult ? checkDisplayForCard(checkResult) : null,
      });
      return { posted: true };
    },
  };
}

/** The step end's tool half: the step's Tools used, and broken when owed, at its goal. */
export function terminalToolEffects(engine, state, { prepared, next }) {
  return state.toolPairs.length > 0 ? [applyToolsEffect(engine, state, { prepared, next })] : [];
}

/**
 * The step end's award half: the selected group's awards, the step completed, recipe use and the
 * card. `facts` holds the actor, run, step, selected set, preparation, recipe, recipe visibility,
 * component sources, `terminal`, `success` and the card's `checkResult`.
 */
export function terminalAwardEffects(engine, state, facts) {
  return [
    ...awardEffects(engine, state, facts),
    finalizeEffect(engine, state, facts),
    ...(facts.success ? recordRecipeUseEffect(facts) : []),
    postChatEffect(engine, state, facts),
  ];
}

/** The step-end effects after `record-attempt`: Tools, then the rest's hold or the award half. */
function terminalEffects(engine, state, request) {
  const { inspected, next, checked, trusted } = request;
  const { terminal } = next;
  const success = terminal.kind === 'success';
  const checkResult = checked ? trusted.resolvedCheckResult : null;
  const macroIterative = iterativeMacroFacts(next);
  const facts = { ...request, ...inspected, success, terminal, checkResult, macroIterative };
  return [
    ...terminalToolEffects(engine, state, { prepared: inspected.prepared, next }),
    ...(next.rest
      ? [holdRestEffect(engine, state, facts)]
      : terminalAwardEffects(engine, state, facts)),
  ];
}

function journalledOperation(engine, request) {
  const { actor, runId, inspected, next } = request;
  const { recipe, stepIndex, prepared, tools, materials } = inspected;
  const { terminal, rest } = next;
  const state = settlementState(prepared, tools);
  const effects = [
    ...(materials
      ? materialEffects(engine, { actor, prepared, selection: materials.selection })
      : []),
    recordAttemptEffect(engine, { ...request, stepIndex, spend: inspected.spend }),
    ...(terminal ? terminalEffects(engine, state, request) : []),
  ];
  return {
    intent: { stepIndex, recipeId: recipe.id, trigger: 'takeAction' },
    effects: engine._captureVersionedEffectPrefixes(effects, actor, runId),
    hydrate: ({ receipts }) => engine._hydrateVersionedStageState(state, receipts),
    outcome: () => ({
      success: true,
      ...(terminal && {
        createdResultUuids: state.resultRecords.map((record) => record.itemUuid).filter(Boolean),
      }),
      iterative: {
        attempt: next.log.at(-1),
        stepEnd: terminal ? { ...terminal } : null,
        rest: rest ? { readyAt: rest.readyAt } : null,
        replayed: false,
      },
    }),
  };
}

/**
 * Settles an Iterative Attempt that uses materials or ends its step through the stage's execution
 * journal, under the grant the attempt already consumed. A success advances to the next step,
 * unstarted, or completes the run; a failure ends the step and the run `failed`. A material effect
 * that dispatched nothing first discards the plan and answers `material-short`, never a throw.
 */
export async function settleJournalledAttempt(engine, request) {
  const { actor, runId, expectedRevision, requestId, trusted } = request;
  const executor = new CraftingLifecycleExecutor({
    runManager: engine._craftingRunManager(),
    consumeExecutionGrant: () => trusted,
  });
  let execution;
  try {
    execution = await executor.execute({
      actor,
      runId,
      expectedRevision,
      requestId,
      executionGrant: null,
      lane: ITERATIVE_LANE,
      operation: () => journalledOperation(engine, request),
    });
  } catch (error) {
    if (!isDefiniteEffectRefusal(error)) throw error;
    const detail = { message: error.message };
    return { success: false, reason: ITERATIVE_MATERIAL_REFUSALS.short, detail };
  }
  return {
    ...versionedTransitionResult(execution.run, execution.outcome),
    iterative: execution.outcome.iterative,
  };
}
