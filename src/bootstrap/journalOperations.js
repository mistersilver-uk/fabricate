/**
 * The Journal run-command authority edge: source-actor resolution, the crafting operation table and
 * the service the composition root hangs on the facade. The pure halves are in `src/systems/`.
 */

import { getSetting, setSetting, SETTING_KEYS } from '../config/settings.js';
import { publicAdditionalDiceOffer } from '../systems/additionalDiceReach.js';
import { publicAdvantageOffer } from '../systems/checkAdvantage.js';
import { evaluatePreparedCraftingCheck, postCheckRollHandoff } from '../systems/checkRoll.js';
import { withCraftingRunPublication } from '../systems/CraftingHookPublisher.js';
import { withCraftingOrderSeam, sentRunOrder } from '../systems/craftingRunOrder.js';
import { EVENT_SCENE_SOCKET } from '../systems/eventSceneCoordinator.js';
import { withGatheringAwardChoice } from '../systems/gatheringAwardChoiceSettle.js';
import { publicBiomeTerms } from '../systems/gatheringBiomeCheckTerm.js';
import {
  createGatheringEffectRecovery,
  withGatheringEffectRecovery,
} from '../systems/gatheringEffectRecovery.js';
import { withCraftingGroupOperations } from '../systems/groupCheck/craftingGroupOperations.js';
import { withCircumstanceContribution } from '../systems/iterative/circumstanceCheckBonus.js';
import { withIterativeOperations } from '../systems/iterative/iterativeJournalOperation.js';
import { JOURNAL_RUN_REFUSALS } from '../systems/iterative/iterativeRefusals.js';
import { setJournalWriteProgressSink } from '../systems/journalEffectSequence.js';
import { createFoundryJournalRunAuthority } from '../systems/journalRunAuthority.js';
import {
  createGatheringJournalRunOperations,
  createJournalExecutionReconstructor,
  createJournalRunCommandService,
  createManagerMutation,
  installCraftingJournalRunAuthority,
} from '../systems/journalRunCommands.js';
import { resolveRunRecipe } from '../systems/runTerms.js';
import { resolvedComponentsFor } from '../systems/scopedEntityReads.js';
import { engineWithStationPresence } from '../systems/stationPresence.js';
import { journalRefusalMessage } from '../ui/presenters/journalRunReasons.js';
import { promptCheckRoll } from '../ui/svelte/apps/crafting/rollPrompt.js';
import { resolveAlchemySubmissions } from '../utils/alchemySubmissions.js';
import { displayFormula } from '../utils/craftingCheckExpression.js';
import { localizeWith } from '../utils/localizeWithFallback.js';

import { getGatheringEngine } from './gatheringRuntime.js';

const { sourceActorNotFound, unsupportedOperation } = JOURNAL_RUN_REFUSALS;

/** What a player reads when a re-prepared check differs from the one they answered. */
function checkChangedNotice() {
  return localizeWith(
    (key) => globalThis.game?.i18n?.localize?.(key),
    'FABRICATE.App.Journal.CheckChanged',
    undefined,
    "This roll's details changed while you were deciding. Check them and roll again."
  );
}

/**
 * The entitled Journal descriptor's named display fields are the prompt's only input. A prompt
 * reopened because its check `changed` states that in a notice.
 */
export function promptJournalStageCheck(descriptor, prompt = promptCheckRoll, { changed } = {}) {
  return prompt({
    ...(changed === true && { notice: checkChangedNotice() }),
    name: descriptor?.subject ?? descriptor?.label,
    actorName: descriptor?.actorName,
    activity: descriptor?.activity,
    img: descriptor?.img,
    formula: displayFormula(descriptor?.formula),
    resolvedFormula: displayFormula(descriptor?.resolvedFormula),
    displayFormula: displayFormula(descriptor?.displayFormula),
    dc: descriptor?.target,
    direction: descriptor?.direction,
    ...(descriptor?.targetSource === 'attribute' && { targetSource: 'attribute' }),
    targetBasis: descriptor?.targetBasis,
    toolBonus: descriptor?.toolBonus,
    ...(Number.isFinite(descriptor?.circumstanceBonus) && {
      circumstanceBonus: descriptor.circumstanceBonus,
    }),
    comparison: descriptor?.comparison,
    thresholdMode: descriptor?.comparison === 'exceed' ? 'exceed' : null,
    selectedModifiers: descriptor?.selectedModifiers,
    allowAdvantage: descriptor?.allowAdvantage === true,
    advantageOffer: publicAdvantageOffer(descriptor?.advantageOffer),
    offerSituationalBonus: descriptor?.offerSituationalBonus !== false,
    modifierChoice: descriptor?.modifierChoice ?? null,
    ...(descriptor?.biomeTerms && { biomeTerms: publicBiomeTerms(descriptor.biomeTerms) }),
    ...(descriptor?.product === 'count' && {
      product: 'count',
      pool: descriptor.pool,
      threshold: descriptor.threshold,
      thresholdAnchor: descriptor.thresholdAnchor,
      thresholdSource: descriptor.thresholdSource,
      die: descriptor.die,
      explode: descriptor.explode,
      cancel: descriptor.cancel,
      zeroPoolFails: descriptor.zeroPoolFails,
      required: descriptor.required,
      modifierDestination: descriptor.modifierDestination,
      pendingTools: descriptor.pendingTools,
    }),
    ...(descriptor?.additionalDiceOffer && {
      additionalDiceOffer: publicAdditionalDiceOffer(descriptor.additionalDiceOffer),
    }),
  });
}

/**
 * The requesting client's check seams: the prompt, which states a changed check in a notice, the
 * entitled roll post, and the toast that says the same as a secondary cue.
 */
export function journalCheckSeams() {
  return {
    promptCheck: (descriptor, options) =>
      promptJournalStageCheck(descriptor, promptCheckRoll, options),
    postRollHandoff: (handoff) => postCheckRollHandoff(handoff),
    onCheckChanged: () => globalThis.ui?.notifications?.warn?.(checkChangedNotice()),
  };
}

/**
 * What a player is told when the GM's reply reaches them after the wait gave up: a localized
 * sentence, the shared refusal wording on failure, and the roll an on-time reply would have posted.
 */
export function journalLateReplyNotifier(postRollHandoff = journalCheckSeams().postRollHandoff) {
  return async (_command, response) => {
    const localize = (key) => globalThis.game?.i18n?.localize?.(key);
    const notifications = globalThis.ui?.notifications;
    if (response?.success !== true) {
      const generic = localize('FABRICATE.App.Journal.CommandError.Fallback');
      notifications?.warn?.(journalRefusalMessage(response, localize, generic));
      return;
    }
    notifications?.info?.(localize('FABRICATE.App.Journal.LateReplyApplied'));
    if (response.rollHandoff) await postRollHandoff(response.rollHandoff);
  };
}

/**
 * A named gathering prompt carries its activity, as a crafting one already does; a descriptor
 * without a `label` is a hidden check and keeps the prompt's generic title.
 */
export function withPromptActivity(operations, activity) {
  const describeCheck = operations.describeCheck;
  if (typeof describeCheck !== 'function') return operations;
  return {
    ...operations,
    describeCheck: async (request) => {
      const descriptor = await describeCheck(request);
      const prompt = descriptor?.publicPrompt;
      if (!prompt?.label || prompt.activity) return descriptor;
      return { ...descriptor, publicPrompt: { ...prompt, activity: activity() } };
    },
  };
}

/**
 * A check that cannot roll refuses at describe as it does at evaluate, `roll-unavailable` with its
 * sentence, so the client clears a stale result as for any misconfigured check. Any
 * other describe failure still throws.
 */
export function withUnrollableCheckRefusal(operations) {
  const describeCheck = operations.describeCheck;
  if (typeof describeCheck !== 'function') return operations;
  return {
    ...operations,
    describeCheck: async (request) => {
      try {
        return await describeCheck(request);
      } catch (error) {
        if (error?.code !== 'CHECK_TARGET_INVALID') throw error;
        return { required: false, blocked: 'roll-unavailable', detail: { message: error.message } };
      }
    },
  };
}

async function resolveJournalSourceActors(run, payload = {}, fallbackActor = null) {
  const supplied = Array.isArray(payload.sourceActorUuids) ? payload.sourceActorUuids : null;
  const persisted = Array.isArray(run?.componentSourceActorUuids)
    ? run.componentSourceActorUuids
    : null;
  const uuids = persisted ?? supplied ?? [];
  const actors = [];
  for (const uuid of uuids) {
    try {
      const actor = await globalThis.fromUuid?.(uuid);
      if (actor) actors.push(actor);
    } catch {
      return null;
    }
  }
  if (actors.length > 0) return actors;
  return fallbackActor ? [fallbackActor] : [];
}

function journalSourcesOwnedBy(sender, actors) {
  return (
    sender?.isGM === true ||
    actors.every((actor) => actor?.testUserPermission?.(sender, 'OWNER') === true)
  );
}

function consumeJournalGrant(service, grant, context) {
  return service?.consumeExecutionGrant?.(grant, context) ?? null;
}

/** Look the run up and answer whether this sender owns every source actor it names. */
function buildRunLookupOperations(fabricate) {
  return {
    getRun: ({ actor, runId }) => {
      fabricate.craftingRunManager?.invalidateCache?.(actor?.id);
      return (
        fabricate.craftingRunManager?.getRun?.(actor, runId) ??
        fabricate.craftingRunManager?.getActiveRun?.(actor, runId) ??
        null
      );
    },
    authorize: async ({ actor, run, payload, sender }) => {
      const sourceActors = await resolveJournalSourceActors(run, payload, actor);
      return Boolean(sourceActors && journalSourcesOwnedBy(sender, sourceActors));
    },
  };
}

/** The alchemy start legs: the canonical-submission preparation and the fizzle execution. */
function buildAlchemyOperations(fabricate) {
  return {
    prepareStart: async ({ actor, payload, preparationGrant, requestId }) => {
      if (payload.activityKind !== 'alchemy') return { success: true, payload };
      const sourceActors = await resolveJournalSourceActors(null, payload, actor);
      if (!sourceActors) return { success: false, reason: sourceActorNotFound };
      const system = fabricate.craftingSystemManager?.getSystem?.(payload.craftingSystemId) ?? null;
      if (!system || system.resolutionMode !== 'alchemy') {
        return { success: false, reason: 'alchemy-system-not-found' };
      }
      const submitted = Array.isArray(payload.submittedItems) ? payload.submittedItems : [];
      const componentIds = submitted.map((record) => record?.componentId);
      if (componentIds.some((id) => typeof id !== 'string' || id.length === 0)) {
        return { success: false, reason: 'alchemy-submission-invalid' };
      }
      const canonicalSubmissions = resolveAlchemySubmissions(
        sourceActors,
        resolvedComponentsFor(system),
        componentIds,
        payload.craftingSystemId
      );
      if (
        canonicalSubmissions.length !== submitted.length ||
        canonicalSubmissions.some(
          (record, index) => record.item?.uuid !== submitted[index]?.itemUuid
        )
      ) {
        return { success: false, reason: 'alchemy-submission-invalid' };
      }
      const prepare = fabricate.craftingEngine?.prepareVersionedAlchemyStart;
      if (typeof prepare !== 'function') return { success: false, reason: unsupportedOperation };
      const prepared = await prepare.call(fabricate.craftingEngine, {
        actor,
        sourceActors,
        craftingSystemId: payload.craftingSystemId,
        submittedItems: canonicalSubmissions,
        executionGrant: preparationGrant,
        requestId,
      });
      if (!prepared?.matched) {
        return {
          success: true,
          executionOperation: 'executeAlchemyFizzle',
          payload,
          trustedContext: prepared,
        };
      }
      return {
        success: true,
        payload: {
          ...payload,
          recipeId: prepared.recipeId,
          selectionPlan: prepared.selectionPlan,
        },
        // Plain data only: the grant clones it, and a cloned Document loses its identity.
        trustedContext: prepared,
      };
    },
    executeAlchemyFizzle: async ({ actor, payload, executionGrant, requestId, sender }) => {
      const sourceActors = await resolveJournalSourceActors(null, payload, actor);
      if (!sourceActors) return { success: false, reason: sourceActorNotFound };
      const system = fabricate.craftingSystemManager?.getSystem?.(payload.craftingSystemId) ?? null;
      const submitted = Array.isArray(payload.submittedItems) ? payload.submittedItems : [];
      const submittedItems = resolveAlchemySubmissions(
        sourceActors,
        resolvedComponentsFor(system),
        submitted.map((record) => record?.componentId),
        payload.craftingSystemId
      );
      if (
        submittedItems.length !== submitted.length ||
        submittedItems.some((record, index) => record.item?.uuid !== submitted[index]?.itemUuid)
      ) {
        return { success: false, reason: 'alchemy-submission-invalid' };
      }
      const execute = fabricate.craftingEngine?.executeVersionedAlchemyFizzle;
      if (typeof execute !== 'function') return { success: false, reason: unsupportedOperation };
      return execute.call(fabricate.craftingEngine, {
        viewer: sender,
        actor,
        sourceActors,
        craftingSystemId: payload.craftingSystemId,
        submittedItems,
        executionGrant,
        requestId,
      });
    },
  };
}

/** The versioned run start. */
function buildRunStartOperations(fabricate) {
  return {
    start: async ({ actor, payload, executionGrant, requestId, sender }) => {
      const sourceActors = await resolveJournalSourceActors(null, payload, actor);
      if (!sourceActors) return { success: false, reason: sourceActorNotFound };
      const engine = engineWithStationPresence(fabricate.craftingEngine, payload.presentTools);
      const start = engine?.startVersionedRun;
      if (typeof start !== 'function') return { success: false, reason: unsupportedOperation };
      return start.call(engine, {
        viewer: sender,
        actor,
        sourceActors,
        recipeId: payload.recipeId,
        selectionPlan: payload.selectionPlan,
        completionMode: payload.completionMode,
        resultOrder: sentRunOrder({ payload }),
        executionGrant,
        requestId,
      });
    },
  };
}

/**
 * A count check's wording keys, which choose the bonus help and modifier note; its pool,
 * threshold, die, face rules and required count stay out of a redacted prompt.
 */
function countPromptWording(prompt) {
  if (prompt?.product !== 'count') return {};
  return {
    product: 'count',
    direction: prompt.direction === 'under' ? 'under' : 'over',
    comparison: prompt.comparison === 'exceed' ? 'exceed' : 'meet',
    modifierDestination: prompt.modifierDestination === 'threshold' ? 'threshold' : 'pool',
  };
}

/** The check legs: what the GM describes to the initiator, and how a decision is graded. */
function buildCheckOperations(fabricate, authorizeRollHandoff) {
  return {
    describeCheck: async ({ actor, run, payload, sender, preparationGrant, requestId, action }) => {
      const componentSourceActors = await resolveJournalSourceActors(run, payload, actor);
      if (!componentSourceActors) return { required: false, blocked: sourceActorNotFound };
      const engine = engineWithStationPresence(fabricate.craftingEngine, payload.presentTools);
      const describe =
        action === 'takeAction'
          ? engine?.describeIterativeAttemptCheck
          : engine?.describeVersionedStageCheck;
      if (typeof describe !== 'function') {
        return { required: false, blocked: unsupportedOperation };
      }
      const descriptor = await describe.call(engine, {
        actor,
        componentSourceActors,
        runId: run.id,
        selectionPlan: payload.selectionPlan,
        actionId: payload.actionId,
        materialChoices: payload.materialChoices,
        preparationGrant,
        requestId,
        expectedRevision: run.runRevision ?? 0,
      });
      if (!descriptor?.required) return descriptor;
      const visible = await authorizeRollHandoff({
        actor,
        run,
        payload,
        sender,
        privateEvaluation: descriptor.privateEvaluation,
      });
      if (visible) return descriptor;
      // The engine describes the check on the GM. Only the attested initiator's
      // entitlement permits its subject or modifiers to enter the initial reply.
      // An unnamed descriptor uses the local prompt's generic check title.
      return {
        ...descriptor,
        publicPrompt: {
          allowsSituationalModifier: descriptor.publicPrompt?.allowsSituationalModifier === true,
          allowAdvantage: descriptor.publicPrompt?.allowAdvantage === true,
          advantageOffer: publicAdvantageOffer(descriptor.publicPrompt?.advantageOffer),
          offerSituationalBonus: descriptor.publicPrompt?.offerSituationalBonus !== false,
          ...countPromptWording(descriptor.publicPrompt),
        },
      };
    },
    evaluateCheck: async ({ actor, privateEvaluation, decision, sender }) => {
      const componentSourceActors =
        (await resolveJournalSourceActors(
          null,
          {
            sourceActorUuids: privateEvaluation?.componentSourceActorUuids,
          },
          actor
        )) ?? [];
      const visible = recipeVisibleTo(fabricate, {
        sender,
        actor,
        componentSourceActors,
        recipeId: privateEvaluation?.recipeId,
      });
      const result = await evaluatePreparedCraftingCheck(privateEvaluation, actor, decision, {
        secret: !visible,
        user: sender,
      });
      return withCircumstanceContribution(result, privateEvaluation);
    },
    authorizeRollHandoff,
  };
}

/**
 * The stage legs: execute, begin and cancel, each re-resolving its own source actors. A crafting
 * command's `payload.presentTools` reaches Tool presence for that command only.
 */
function buildStageOperations(fabricate) {
  return {
    execute: async ({
      actor,
      run,
      payload,
      executionGrant,
      requestId,
      expectedRevision,
      sender,
    }) => {
      const componentSourceActors = await resolveJournalSourceActors(run, payload, actor);
      if (!componentSourceActors) return { success: false, reason: sourceActorNotFound };
      const engine = engineWithStationPresence(fabricate.craftingEngine, payload.presentTools);
      const execute = engine?.executeVersionedStage;
      if (typeof execute !== 'function') return { success: false, reason: unsupportedOperation };
      return execute.call(engine, {
        viewer: sender,
        actor,
        componentSourceActors,
        runId: run.id,
        expectedRevision,
        selectionPlan: payload.selectionPlan,
        trigger: payload.trigger === 'worldTime' ? 'worldTime' : 'manual',
        resultOrder: sentRunOrder({ run, sender, payload }),
        executionGrant,
        requestId,
      });
    },
    beginStep: async ({
      actor,
      run,
      payload,
      executionGrant,
      requestId,
      expectedRevision,
      sender,
    }) => {
      const componentSourceActors = await resolveJournalSourceActors(run, payload, actor);
      if (!componentSourceActors) return { success: false, reason: sourceActorNotFound };
      const engine = engineWithStationPresence(fabricate.craftingEngine, payload.presentTools);
      const begin = engine?.beginVersionedStage;
      if (typeof begin !== 'function') return { success: false, reason: unsupportedOperation };
      return begin.call(engine, {
        viewer: sender,
        actor,
        componentSourceActors,
        runId: run.id,
        expectedRevision,
        selectionPlan: payload.selectionPlan,
        resultOrder: sentRunOrder({ run, sender, payload }),
        executionGrant,
        requestId,
      });
    },
    cancel: async ({ actor, run, payload, executionGrant, requestId, expectedRevision }) => {
      const componentSourceActors = await resolveJournalSourceActors(run, payload, actor);
      if (!componentSourceActors) return { success: false, reason: sourceActorNotFound };
      const cancel = fabricate.craftingEngine?.cancelVersionedRun;
      if (typeof cancel !== 'function') return { success: false, reason: unsupportedOperation };
      return cancel.call(fabricate.craftingEngine, {
        actor,
        runId: run.id,
        expectedRevision,
        executionGrant,
        requestId,
      });
    },
  };
}

/** The award-choice leg: settle a pending reward pick under its own `chooseAward` grant, on an
 *  active or terminal run. */
function buildAwardChoiceOperations(fabricate) {
  return {
    chooseAward: async ({ actor, run, payload, executionGrant, requestId, expectedRevision }) => {
      const settle = fabricate.craftingEngine?.settleAwardChoice;
      if (typeof settle !== 'function') return { success: false, reason: unsupportedOperation };
      return settle.call(fabricate.craftingEngine, {
        actor,
        runId: run.id,
        expectedRevision,
        executionGrant,
        requestId,
        choiceId: payload.choiceId,
        picks: payload.picks,
      });
    },
  };
}

/** The run-manager mutations, each taken inside the authority claim. */
function buildRunMutationOperations(fabricate, managerMutation) {
  return {
    pause: (args) =>
      managerMutation(args, 'pause', () =>
        fabricate.craftingRunManager?.pauseRun?.(args.actor, args.runId, {
          expectedRevision: args.expectedRevision,
        })
      ),
    resume: (args) =>
      managerMutation(args, 'resume', () =>
        fabricate.craftingRunManager?.resumeRun?.(args.actor, args.runId, {
          expectedRevision: args.expectedRevision,
        })
      ),
    advanceTime: async (args) => {
      let advance = null;
      const result = await managerMutation(args, 'advanceTime', async () => {
        advance = await fabricate.craftingRunManager?.advanceRunTime?.(
          args.actor,
          args.runId,
          args.payload.seconds,
          { expectedRevision: args.expectedRevision }
        );
        return advance?.run ?? null;
      });
      if (result.success !== true || !advance) return result;
      const { usedSeconds, unusedSeconds } = advance;
      return { ...result, detail: { usedSeconds, unusedSeconds } };
    },
    setCompletionMode: (args) =>
      managerMutation(args, 'setCompletionMode', () =>
        fabricate.craftingRunManager?.setCompletionMode?.(
          args.actor,
          args.runId,
          args.payload.completionMode,
          { expectedRevision: args.expectedRevision }
        )
      ),
    setSelection: (args) => {
      const recipe = resolveRunRecipe(args.run, fabricate.recipeManager);
      const step = recipe?.getExecutionSteps?.()?.[args.payload.stepIndex];
      const selection = args.payload.selectionPlan ?? {};
      const selectedId = String(selection.selectedIngredientSetId ?? '').trim();
      const selectedSet = step?.ingredientSets?.find((set) => set.id === selectedId);
      if (!selectedSet) return { success: false, reason: 'ingredient-set-not-found' };
      // This callback runs inside the authority claim, after actor/source ownership
      // and revision checks. Snapshot the authored route here, never client evidence.
      return managerMutation(args, 'setSelection', () =>
        fabricate.craftingRunManager?.setStepSelectionPlan?.(
          args.actor,
          args.runId,
          args.payload.stepIndex,
          {
            ...selection,
            selectedIngredientSetId: selectedSet.id,
            selectedRequirementSnapshot: selectedSet.toJSON?.() ?? selectedSet,
          },
          { expectedRevision: args.expectedRevision }
        )
      );
    },
  };
}

function createCraftingJournalOperations(fabricate, getService) {
  const authorizeRollHandoff = async ({ actor, run, payload, sender, privateEvaluation }) => {
    const componentSourceActors = await resolveJournalSourceActors(run, payload, actor);
    if (!componentSourceActors) return false;
    const recipeId = privateEvaluation?.recipeId ?? run?.recipeId;
    const recipe = fabricate.recipeManager?.getRecipe?.(recipeId) ?? null;
    if (!recipe) return false;
    if (sender?.isGM === true) return true;
    if (!sender) return false;
    return Boolean(
      fabricate.recipeVisibilityService
        ?.getVisibleRecipes?.({
          viewer: sender,
          craftingActor: actor,
          componentSourceActors,
          craftingSystemId: recipe.craftingSystemId,
        })
        ?.some?.((candidate) => candidate?.recipe?.id === recipe.id)
    );
  };
  const managerMutation = createManagerMutation((grant, context) =>
    consumeJournalGrant(getService(), grant, context)
  );
  return {
    ...buildRunLookupOperations(fabricate),
    ...buildAlchemyOperations(fabricate),
    ...buildRunStartOperations(fabricate),
    ...buildCheckOperations(fabricate, authorizeRollHandoff),
    ...buildStageOperations(fabricate),
    ...buildAwardChoiceOperations(fabricate),
    ...buildRunMutationOperations(fabricate, managerMutation),
    authorizeRollHandoff,
  };
}

/** The live world the group check legs read: its actors, parties, world time and run grants. */
/** Whether `sender` may see the recipe `recipeId` crafting as `actor` from those sources. */
function recipeVisibleTo(fabricate, { sender, actor, componentSourceActors, recipeId }) {
  if (sender?.isGM === true) return true;
  const recipe = fabricate.recipeManager?.getRecipe?.(recipeId) ?? null;
  const visible = recipe
    ? fabricate.recipeVisibilityService?.getVisibleRecipes?.({
        viewer: sender,
        craftingActor: actor,
        componentSourceActors,
        craftingSystemId: recipe.craftingSystemId,
      })
    : null;
  return Boolean(visible?.some?.((candidate) => candidate?.recipe?.id === recipe.id));
}

function craftingGroupDeps(fabricate, getService) {
  return {
    runManager: () => fabricate.craftingRunManager,
    engine: () => fabricate.craftingEngine,
    resolveUuid: (uuid) => globalThis.fromUuid?.(uuid),
    listActors: () => [...(game.actors ?? [])],
    listParties: () => fabricate.gatheringPartyStore?.list?.() ?? [],
    worldTime: () => Number(game.time?.worldTime),
    consumeGrant: (grant, context) => consumeJournalGrant(getService(), grant, context),
    subjectVisible: ({ sender, actor, recipeId }) =>
      recipeVisibleTo(fabricate, { sender, actor, componentSourceActors: [actor], recipeId }),
  };
}

export function createJournalCommandsForFabricate(
  fabricate,
  authority = createJournalAuthorityForFabricate(fabricate),
  { iterativeEnginePort: enginePort } = {}
) {
  let service = null;
  service = createJournalRunCommandService({
    authority,
    operations: {
      crafting: withCraftingRunPublication(
        withUnrollableCheckRefusal(
          withCraftingGroupOperations(
            withIterativeOperations(
              createCraftingJournalOperations(fabricate, () => service),
              {
                fabricate,
                resolveSourceActors: resolveJournalSourceActors,
                enginePort,
              }
            ),
            craftingGroupDeps(fabricate, () => service)
          )
        ),
        () => fabricate.craftingHookPublisher
      ),
      gathering: withPromptActivity(
        withUnrollableCheckRefusal(
          withGatheringSources(
            withGatheringAwardChoice(
              createGatheringJournalRunOperations({
                getEngine: () => getGatheringEngine(),
                runManager: fabricate.gatheringRunManager,
                getService: () => service,
                getUser: (userId) => game.users?.get(userId) ?? null,
              }),
              () => getGatheringEngine()
            )
          )
        ),
        () =>
          localizeWith(
            (key) => globalThis.game?.i18n?.localize?.(key),
            'FABRICATE.App.Nav.Gathering',
            undefined,
            'Gathering'
          )
      ),
    },
    currentUser: () => game.user,
    activeGM: () => game.users?.activeGM ?? null,
    getUser: (userId) => game.users?.get(userId) ?? null,
    resolveUuid: (uuid) => globalThis.fromUuid?.(uuid),
    emit: (message, options) => game.socket?.emit(EVENT_SCENE_SOCKET, message, options ?? {}),
    randomId: () => foundry.utils.randomID(),
    ...journalCheckSeams(),
    onLateReply: journalLateReplyNotifier(),
    getDismissals: () => getSetting(SETTING_KEYS.JOURNAL_RUN_DISMISSALS),
    setDismissals: (value) => setSetting(SETTING_KEYS.JOURNAL_RUN_DISMISSALS, value),
    onDismissalsChanged: (payload) => Hooks.callAll('fabricate.journalDismissalsChanged', payload),
  });
  // Every crafting command this client sends carries its stage order (`craftingRunOrder.js`).
  const sending = withCraftingOrderSeam(service, {
    readOrder: (entry) => fabricate._readPlayerResultOrder?.(entry) ?? null,
    readRun: ({ actorUuid, runId }) => {
      const actor = globalThis.fromUuidSync?.(actorUuid);
      return (actor && fabricate.craftingRunManager?.getRun?.(actor, runId)) ?? null;
    },
    currentUser: () => game.user,
  });
  installCraftingJournalRunAuthority({ engine: fabricate.craftingEngine, service: sending });
  // A run write names its command by the journal it lands on; an id with no live command is ignored.
  setJournalWriteProgressSink((run) => {
    for (const journal of [run?.executionJournal, run?.awardChoiceJournal]) {
      if (journal?.requestId) service.notifyProgress?.({ requestId: journal.requestId });
    }
  });
  return sending;
}

/**
 * A gathering start's named sources, each a world actor (an unlinked token's included), or null
 * when any is missing or lies in a compendium; with none named, the gatherer alone.
 */
async function gatheringSourceActors(payload, actor) {
  const uuids = Array.isArray(payload?.sourceActorUuids) ? payload.sourceActorUuids : [];
  const actors = [];
  for (const uuid of uuids) {
    const source = await Promise.resolve(globalThis.fromUuid?.(uuid)).catch(() => null);
    if (!source || source.pack) return null;
    actors.push(source);
  }
  return actors.length > 0 ? actors : [actor];
}

/**
 * Gathering's start with crafting's Component Sources: a source that is missing or in a
 * compendium is refused for any sender, then every source is re-checked as the sender's own and
 * resolved for the engine; without any, the gatherer alone pays.
 */
export function withGatheringSources(operations) {
  const refused = { success: false, reason: sourceActorNotFound };
  return {
    ...operations,
    authorize: async ({ actor, payload, sender, request }) => {
      if (request?.action !== 'start') return null;
      const sources = await gatheringSourceActors(payload, actor);
      if (!sources) return refused;
      return journalSourcesOwnedBy(sender, sources);
    },
    start: async (args) => {
      const componentSourceActors = await gatheringSourceActors(args.payload, args.actor);
      if (!componentSourceActors) return refused;
      return operations.start({ ...args, componentSourceActors });
    },
  };
}

/**
 * The world's one Journal run authority. The run commands and the companion operations share this
 * instance, so both queue on one local chain and contend on one claim page.
 */
export function createJournalAuthorityForFabricate(fabricate) {
  const recoverGatheringEffects = createGatheringEffectRecovery({
    getRunManager: () => fabricate.gatheringRunManager,
    getRichState: () => fabricate.gatheringRichStateService,
    getBlindStore: () => fabricate.gatheringBlindRunStore,
  });
  return createFoundryJournalRunAuthority({
    reconstructExecutions: createJournalExecutionReconstructor({
      getCraftingRunManager: () => fabricate.craftingRunManager,
      getGatheringRunManager: () =>
        withGatheringEffectRecovery(fabricate.gatheringRunManager, recoverGatheringEffects),
    }),
    // A refusal that has LIFTED invalidates every surface that captured it, the Journal having read
    // availability when it built its listing. Broadcast the lift, never the
    // refusal: a refusal is true while it holds, and announcing it repaints mid-command.
    onAvailabilityRestored: () => Hooks.callAll('fabricate.journalRunAuthorityRestored'),
    // The command service hangs on the facade after the authority is built, so look it up late.
    onProgress: (request) => fabricate.journalRunCommands?.notifyProgress?.(request),
  });
}
