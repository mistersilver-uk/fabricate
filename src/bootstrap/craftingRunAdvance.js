/**
 * `advanceCraftingRun` with `expectedRevision`: the revision goes unread to the active GM's
 * authority, which refuses a run that has moved on, and the answer gains an `outcome`. Facts this
 * client can see refuse before anything is sent. A stage not yet begun whose start uses nothing is
 * begun instead of resolved, answering `stageBegun`; see `docs/api/index.md`.
 */
import { resolveAdvanceSources } from '../systems/advanceCraftingSources.js';
import { postCheckRollHandoff } from '../systems/checkRoll.js';
import { owesClaimablePick } from '../systems/choiceGroupAward.js';
import {
  RUN_ADVANCE_MESSAGE_KEYS,
  RUN_ADVANCE_OUTCOMES,
  runAdvanceReplyOutcome,
  runAdvanceResult,
  validRevision,
} from '../systems/craftingRunAdvanceContract.js';
import { actorUuidList } from '../systems/journalRunCommands.js';
import { getRunLifecycleContract } from '../systems/runLifecycleState.js';
import { resolveRunRecipe } from '../systems/runTerms.js';
import { stageUsesNothing } from '../systems/stageReadiness.js';
import { stageStartState } from '../ui/presenters/runJournalActions.js';

import { localizeGathering } from './gatheringRuntime.js';

const O = RUN_ADVANCE_OUTCOMES;

/**
 * Why this client already knows the stage cannot be resolved now, `{ begin: true }` for one whose
 * own start uses nothing and is made first, else `null`.
 */
function stageRefusal(facade, actor, run, expectedRevision) {
  if (getRunLifecycleContract(run) !== 'current') return { outcome: O.legacyRun };
  if (validRevision(run.runRevision) !== expectedRevision) return { outcome: O.staleRevision };
  if (run.pauseState) return { outcome: O.runPaused };
  const recipe = resolveRunRecipe(run, facade.recipeManager);
  const system = facade.craftingSystemManager?.getSystem?.(recipe?.craftingSystemId) ?? null;
  const index = Number(run.currentStepIndex);
  const activeStep = run.steps?.[index];
  if (activeStep?.iterative || system?.resolutionMode === 'iterative') {
    return { outcome: O.iterativeStep };
  }
  const engine = facade.craftingEngine;
  if (owesClaimablePick(run, () => engine?.awardChoiceClaimability?.(run, actor) ?? (() => null))) {
    return { outcome: O.awaitingChoice, detail: 'awardChoicePending' };
  }
  const recipeStep = recipe?.getExecutionSteps?.()?.[index];
  // With no wait there is no start to make, yet resolving the stage would spend what it uses.
  const start = stageStartState({ activeStep, recipeStep, system });
  if (start && !start.started && !stageUsesNothing(recipe, recipeStep)) {
    return { outcome: O.awaitingPlayer, detail: 'stageNotStarted' };
  }
  if (start?.required) return { begin: true };
  const availableAt = Number(activeStep?.timeGate?.availableAt ?? 0);
  if (Number(game.time?.worldTime ?? 0) < availableAt) return { outcome: O.notDue };
  return null;
}

/** The answer for a refusal made before anything was sent. */
function refused(outcome, { run = null, detail = null } = {}) {
  const message = localizeGathering(RUN_ADVANCE_MESSAGE_KEYS[outcome]);
  return runAdvanceResult(outcome, { base: { success: false, message }, run, detail });
}

export async function advancePinnedCraftingRun(
  facade,
  { actorId, runId, expectedRevision, interactive = false, presentTools = null }
) {
  if (facade.ready !== true) return refused(O.notReady);
  const actor = game.actors?.get(actorId) ?? null;
  if (!actor) return refused(O.noActor);
  if (validRevision(expectedRevision) === null) return refused(O.staleRevision);
  const manager = facade.craftingRunManager;
  const readAfter = () => {
    manager?.invalidateCache?.(actor.id);
    return manager?.getRun?.(actor, runId) ?? null;
  };
  const run = manager?.getActiveRun?.(actor, runId) ?? null;
  const sources = resolveAdvanceSources({ actor, run, fromUuid: globalThis.fromUuidSync });
  if (sources.blocked) return refused(O.ownerRequired, { run });
  if (!run) return refused(O.runNotFound, { run: readAfter() });
  const refusal = stageRefusal(facade, actor, run, expectedRevision);
  if (refusal?.outcome) return refused(refusal.outcome, { run, detail: refusal.detail });
  const begins = refusal?.begin === true;
  let reply;
  try {
    reply = await facade.executeJournalRunCommand(
      {
        actorUuid: actor.uuid,
        runType: 'crafting',
        runId: run.id,
        expectedRevision,
        action: begins ? 'beginStep' : 'execute',
        payload: {
          ...(!begins && {
            selectionPlan: { selectedIngredientSetId: null },
            trigger: 'manual',
          }),
          sourceActorUuids: actorUuidList(sources.componentSourceActors),
          ...(presentTools && { presentTools }),
        },
      },
      { interactive: interactive === true }
    );
  } catch (error) {
    reply = { success: false, reason: String(error?.message ?? error) };
  }
  if (interactive !== true && reply?.rollHandoff) await postCheckRollHandoff(reply.rollHandoff);
  const { outcome, detail } = runAdvanceReplyOutcome(reply, begins ? O.stageBegun : O.advanced);
  return runAdvanceResult(outcome, { base: reply ?? { success: false }, run: readAfter(), detail });
}
