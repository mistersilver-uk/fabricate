/**
 * A versioned gathering start under the run authority (`gathering-and-harvesting` § Gathering
 * Terminal Settlement): the run is created with its plan, then its effects apply in order,
 * `consume` first when the task consumes anything, then `blind` for an opaque blind run, then
 * `economy`.
 */
import { consumeEffect, startConsumedReason } from './gatheringConsumedRequirements.js';
import { versionedEffect } from './gatheringEffectRunner.js';
import { cloneJson, redactRichEvidence, stringOrNull } from './gatheringEngineInternals.js';
import {
  gatheringLifecycleError,
  mergeRunEconomyEvidence,
  versionedJournalOutcome,
} from './gatheringVersionedResults.js';

/**
 * The task a waiting START commit spends against: the real task, or for a blind run a copy without
 * node configuration, since its claim is a releasable reservation and not a `nodeRuntime` decrement.
 */
export function waitingStartCommitTask(task, opaqueBlind) {
  return opaqueBlind ? { ...task, nodes: null } : task;
}

function blindEffect(engine, state, args) {
  const { actor, system, environment, task, interactableRef, opaqueBlind } = args;
  return versionedEffect('blind', 'recordGatheringBlindRun', null, async () => {
    const stored = await engine._recordBlindRunSecret({
      run: state.run,
      actor,
      system,
      environment,
      task,
      interactableRef,
      opaqueBlind,
    });
    if (stored === false) {
      throw gatheringLifecycleError(
        'The blind gathering run could not be recorded',
        'BLIND_RUN_NOT_RECORDED'
      );
    }
    return { recorded: true, reservationUnits: Number(stored?.reservation?.units) || 0 };
  });
}

/**
 * Persist the run with its start plan and apply the plan's effects. A consumption refused before
 * any write abandons the run, which is cleared, and answers the start's `CONSUMED_BLOCKED`.
 */
export async function persistAndApplyVersionedStart(engine, args) {
  const { viewer, actor, system, environment, task, richAttempt, interactableRef } = args;
  const { opaqueBlind, versionedContext, status, createRun, buildResponse } = args;
  const state = { run: null, richEvidence: null };
  const consumption = versionedContext.consumption ?? null;
  const definitions = consumption ? [consumeEffect(consumption)] : [];
  if (opaqueBlind) definitions.push(blindEffect(engine, state, args));
  const startTask = waitingStartCommitTask(task, opaqueBlind);
  const commit = { actor, system, environment, viewer, interactableRef, versionedContext };
  const start = { ...commit, task: startTask, outcome: { status }, phase: 'waitingStart' };
  const cost = richAttempt?.evidence?.stamina?.cost;
  const planned = await engine._planRichAttempt({ ...start, cost });
  const receipt = (evidence) =>
    opaqueBlind ? redactRichEvidence(evidence || {}, { viewer }) : (cloneJson(evidence) ?? null);
  definitions.push(engine._economyEffect(start, { planned }, state, receipt));
  const executionPlan = {
    operationId: versionedContext.operationId,
    requestId: versionedContext.requestId,
    baseRunRevision: 0,
    intent: {
      activity: 'gathering',
      trigger: 'start',
      status,
      taskId: opaqueBlind ? 'blind' : stringOrNull(task.id),
    },
    effects: definitions.map(({ effectId, kind, planned }) => ({ effectId, kind, planned })),
  };
  state.run = await createRun(executionPlan);
  const effects = engine._versionedEffectRunner({
    actor,
    state,
    operationId: versionedContext.operationId,
  });
  try {
    await effects.apply(definitions, { begun: true });
  } catch (error) {
    if (error?.abandoned !== true) throw error;
    const reason = startConsumedReason(engine, { system, task, consumption });
    return engine._blockedStart({ viewer, actor, environment, task, reason });
  }
  await effects.commit(() =>
    versionedJournalOutcome(buildResponse(mergeRunEconomyEvidence(state.run, state.richEvidence)))
  );
  return buildResponse(mergeRunEconomyEvidence(state.run, state.richEvidence));
}
