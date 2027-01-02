/**
 * A versioned timed run refused at its finish (`gathering-and-harvesting` § Timed Gathering): it goes
 * to history as cancelled, cleared as misconfigured, carrying what its start spent and, where its
 * start consumed Items, what it consumed. Nothing is returned, no result, tool or failure feedback
 * is applied, and a run kept blind is stored as the generic blind entry.
 */
import { keptStart } from './gatheringEconomyCommit.js';
import { versionedEffect } from './gatheringEffectRunner.js';
import { stringOrNull } from './gatheringEngineInternals.js';
import { gatheringLifecycleError, versionedJournalOutcome } from './gatheringVersionedResults.js';

/** Closes `args.run` to history through one journaled release of its blind reservation. */
export async function closeRefusedRun(engine, args) {
  const { viewer, actor, run, environment, versionedContext } = args;
  const persistence = engine._cancelledRunWriteData({ run, environment, viewer });
  // Its plan replaces the start's journal, so the release keeps what the start spent.
  const kept = keptStart(run, { environment, viewer });
  const definitions = [
    versionedEffect('reservation', 'releaseGatheringReservation', kept, async () => {
      const released = await engine._releaseBlindReservation(run);
      const reservationUnits = Number(released?.reservation?.units) || 0;
      return { released: Boolean(released), reservationUnits };
    }),
  ];
  const executionPlan = {
    operationId: versionedContext.operationId,
    requestId: versionedContext.requestId,
    baseRunRevision: run.runRevision,
    intent: {
      activity: 'gathering',
      trigger: versionedContext.trigger || 'manual',
      status: 'cleared',
      reason: 'misconfigured',
      taskId: persistence.opaqueBlind ? 'blind' : stringOrNull(run.taskId),
    },
    effects: definitions.map(({ effectId, kind, planned }) => ({ effectId, kind, planned })),
  };
  const state = {
    run: await engine.runManager.completeRun(actor, run, 'cancelled', persistence.payload, {
      terminalRunData: persistence.terminalRunData,
      executionPlan,
      expectedRevision: run.runRevision,
      executionOperationId: versionedContext.operationId,
    }),
  };
  if (!state.run) {
    throw gatheringLifecycleError(
      'Gathering invalid-run history was not written',
      'TERMINAL_HISTORY_NOT_WRITTEN'
    );
  }
  const effects = engine._versionedEffectRunner({
    actor,
    state,
    operationId: versionedContext.operationId,
  });
  await effects.apply(definitions, { begun: true });
  const respond = () => engine._misconfiguredWaitingResult(args);
  await effects.commit(() => versionedJournalOutcome(respond()));
  return respond();
}
