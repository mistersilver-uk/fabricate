/**
 * The crafting operations an Iterative Attempt adds to the Journal command table: `takeAction`;
 * `answerReplay`, which answers a replayed Attempt id from the run's attempt log before any
 * revision test or authorization, changing nothing; and `settleRest`, a GM sender's only.
 */
import { iterativeEnginePort } from '../iterativeEnginePort.js';
import { withSecretAttemptCheck } from '../journalRunReply.js';
import { ACTION_MATERIAL_LIMIT } from '../normalize/iterativeLibrary.js';
import { isIterativeId } from '../normalize/iterativeRecord.js';
import { RUN_JOURNAL_KEYS } from '../runJournalReconstruction.js';
import { engineWithStationPresence } from '../stationPresence.js';

import { takeIterativeAttempt } from './IterativeAttemptExecutor.js';
import { ITERATIVE_RUN_REFUSALS, refusalReply } from './iterativeRefusals.js';
import { settleRestedStep } from './iterativeRestSettlement.js';
import { findAttemptEntry } from './iterativeStepState.js';
import { settleJournalledAttempt } from './iterativeTerminalOperation.js';

export const ATTEMPT_ID_MAX_LENGTH = 64;

const validAttemptId = (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= ATTEMPT_ID_MAX_LENGTH;

/** Absent, or at most 32 `{ materialId, optionId }` id-rule pairs naming each material once. */
function validMaterialChoices(choices) {
  if (choices === undefined) return true;
  if (!Array.isArray(choices) || choices.length > ACTION_MATERIAL_LIMIT) return false;
  const named = choices.map((choice) => choice?.materialId);
  return (
    choices.every(
      (choice) => isIterativeId(choice?.materialId) && isIterativeId(choice?.optionId)
    ) && new Set(named).size === named.length
  );
}

/**
 * A `takeAction` payload names its action and an Attempt id of at most 64 characters, and any
 * `materialChoices` are well-formed.
 */
export function validTakeActionPayload(payload) {
  const actionId = payload?.actionId;
  return (
    typeof actionId === 'string' &&
    actionId.trim() !== '' &&
    validAttemptId(payload.attemptId) &&
    validMaterialChoices(payload.materialChoices)
  );
}

/** A `takeAction` is a crafting command whose payload is well-formed. */
export const validTakeActionRequest = (request) =>
  request?.runType === 'crafting' && validTakeActionPayload(request.payload);

/** Whether `sender` sees the run's recipe, so its checks were not secret (`evaluateCheck`). */
async function senderSeesRecipe(fabricate, resolveSourceActors, { actor, run, sender }) {
  if (sender?.isGM === true) return true;
  const recipe = fabricate.recipeManager?.getRecipe?.(run.recipeId) ?? null;
  if (!recipe) return false;
  const visible = fabricate.recipeVisibilityService?.getVisibleRecipes?.({
    viewer: sender,
    craftingActor: actor,
    componentSourceActors: (await resolveSourceActors(run, {}, actor)) ?? [],
    craftingSystemId: recipe.craftingSystemId,
  });
  return Boolean(visible?.some?.((candidate) => candidate?.recipe?.id === recipe.id));
}

/** The recorded attempt a replayed Attempt id names on the run, active or archived, or `null`. */
async function answerReplay(fabricate, resolveSourceActors, { actor, request, sender }) {
  if (request.action !== 'takeAction') return null;
  const runManager = fabricate.craftingRunManager;
  runManager?.invalidateCache?.(actor?.id);
  const run = runManager?.getRun?.(actor, request.runId) ?? null;
  const found = findAttemptEntry(run, request.payload?.attemptId);
  if (!found) return null;
  if (RUN_JOURNAL_KEYS.some((key) => run[key] && run[key].status !== 'committed')) {
    return refusalReply(ITERATIVE_RUN_REFUSALS.recoveryRequired);
  }
  const iterative = { ...found, replayed: true };
  const secret =
    found.attempt?.check != null &&
    !(await senderSeesRecipe(fabricate, resolveSourceActors, { actor, run, sender }));
  return {
    success: true,
    replayed: true,
    runId: run.id,
    status: run.status,
    runRevision: run.runRevision,
    iterative: secret ? withSecretAttemptCheck(iterative) : iterative,
  };
}

/** Only a GM sender may settle a rest; every other command keeps the crafting authorization. */
function authorizeIterative(authorize, context) {
  if (context.request?.action !== 'settleRest') return authorize?.(context);
  return context.sender?.isGM === true || refusalReply(ITERATIVE_RUN_REFUSALS.gmRequired);
}

/** The run's request facts under the claim, or the refusal when a source actor cannot resolve. */
async function runRequest(fabricate, resolveSourceActors, { actor, run, payload, ...command }) {
  const componentSourceActors = await resolveSourceActors(run, payload, actor);
  if (!componentSourceActors)
    return { refusal: refusalReply(ITERATIVE_RUN_REFUSALS.sourceActorNotFound) };
  return {
    actor,
    componentSourceActors,
    runId: run.id,
    expectedRevision: command.expectedRevision,
    executionGrant: command.executionGrant,
    requestId: command.requestId,
    recipeVisibility: fabricate.getRecipeVisibilityService?.() ?? null,
  };
}

/**
 * `operations` with the iterative crafting legs added. `resolveSourceActors(run, payload, actor)`
 * answers the run's component source actors, or `null` when one cannot be resolved. `enginePort`
 * composes the runtime's port over an engine for each call, `iterativeEnginePort` unless given.
 */
export function withIterativeOperations(
  operations,
  { fabricate, resolveSourceActors, enginePort }
) {
  const composePort = enginePort ?? iterativeEnginePort;
  return {
    ...operations,
    authorize: (context) => authorizeIterative(operations.authorize, context),
    answerReplay: (context) => answerReplay(fabricate, resolveSourceActors, context),
    settleRest: async (command) => {
      const request = await runRequest(fabricate, resolveSourceActors, command);
      return request.refusal ?? settleRestedStep(composePort(fabricate.craftingEngine), request);
    },
    takeAction: async (command) => {
      const request = await runRequest(fabricate, resolveSourceActors, command);
      if (request.refusal) return request.refusal;
      const { payload } = command;
      const engine = engineWithStationPresence(fabricate.craftingEngine, payload.presentTools);
      if (!engine) return refusalReply(ITERATIVE_RUN_REFUSALS.unsupportedOperation);
      return takeIterativeAttempt(
        composePort(engine),
        {
          ...request,
          actionId: payload.actionId,
          attemptId: payload.attemptId,
          materialChoices: payload.materialChoices,
        },
        { settleJournalled: settleJournalledAttempt }
      );
    },
  };
}
