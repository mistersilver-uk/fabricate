/**
 * The crafting operations an Iterative Attempt adds to the Journal command table: `takeAction`,
 * and `answerReplay`, which answers a replayed Attempt id from the run's attempt log before any
 * revision test or authorization, changing nothing.
 */
import { withSecretAttemptCheck } from '../journalRunReply.js';
import { ACTION_MATERIAL_LIMIT } from '../normalize/iterativeLibrary.js';
import { RUN_JOURNAL_KEYS } from '../runJournalReconstruction.js';
import { engineWithStationPresence } from '../stationPresence.js';

import { isIterativeId } from './counterRule.js';
import { takeIterativeAttempt } from './IterativeAttemptExecutor.js';
import { findAttemptEntry } from './iterativeStepState.js';
import { settleJournalledAttempt } from './iterativeTerminalOperation.js';

export const ATTEMPT_ID_MAX_LENGTH = 64;

const failure = (reason, extra = {}) => ({ success: false, reason, ...extra });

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
    return failure('recoveryRequired');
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

/**
 * `operations` with the iterative crafting legs added. `resolveSourceActors(run, payload, actor)`
 * answers the run's component source actors, or `null` when one cannot be resolved.
 */
export function withIterativeOperations(operations, { fabricate, resolveSourceActors }) {
  return {
    ...operations,
    answerReplay: (context) => answerReplay(fabricate, resolveSourceActors, context),
    takeAction: async ({ actor, run, payload, executionGrant, requestId, expectedRevision }) => {
      const componentSourceActors = await resolveSourceActors(run, payload, actor);
      if (!componentSourceActors) return failure('source-actor-not-found');
      const engine = engineWithStationPresence(fabricate.craftingEngine, payload.presentTools);
      if (!engine) return failure('unsupported-operation');
      const request = {
        actor,
        componentSourceActors,
        runId: run.id,
        expectedRevision,
        recipeVisibility: fabricate.getRecipeVisibilityService?.() ?? null,
      };
      return takeIterativeAttempt(
        engine,
        {
          ...request,
          executionGrant,
          requestId,
          actionId: payload.actionId,
          attemptId: payload.attemptId,
          materialChoices: payload.materialChoices,
        },
        { settleJournalled: settleJournalledAttempt }
      );
    },
  };
}
