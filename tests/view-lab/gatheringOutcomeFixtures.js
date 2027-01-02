/**
 * The in-app outcome's states. The Attempt click reaches the player services as a real one would,
 * and the attempt answers what a real reply carries, a run id and its status, after storing one of
 * the Journal's persisted seam records under that id on the gatherer, fitted to the task pressed:
 * its place, its system, its Routed tiers and its award steps. The outcome then reads the record
 * through the Journal's own projection, so each state draws one verdict whatever the dice roll.
 */
import { LAB_SYSTEM_IDS } from './world/labContent.js';
import { GATHERING_FACT_RUNS } from './world/labGatheringFacts.js';

/** Each `rollPromptState` to the seam record it stores. */
export const GATHERING_OUTCOME_STATES = Object.freeze({
  'gathering-outcome-failed-cost': { record: 'usedUp' },
  'gathering-outcome-routed': { record: 'routed' },
  'gathering-outcome-steps': { record: 'steps' },
  'gathering-outcome-nothing-back': { record: 'eventFailed' },
  // A running record: the reply names it, as a timed start's does.
  'gathering-outcome-timed': { timed: true },
  // The lab gatherer's place is already busy with a blind run, so the opaque record is stored.
  'gathering-outcome-blind': { blind: true },
  // A Journal that cannot be read after the press: the wait ends at once in the lost card, the
  // card a wait that runs out draws too, which the lab cannot sit out.
  'gathering-outcome-lost': { lost: true },
});

/** The listing's row for the pressed task. */
async function liveTask(fabricate, { rememberedActorId, environmentId, taskId }) {
  const listing = await fabricate.listGatheringForActor({ rememberedActorId });
  const environment = (listing?.environments ?? []).find((entry) => entry?.id === environmentId);
  return (environment?.tasks ?? []).find((task) => task?.id === taskId) ?? null;
}

/** The record's Routed outcome as the live task's first success tier. */
function routedTo(run, row) {
  const tier = (row?.outcomes?.tiers ?? []).find((entry) => entry?.fail !== true);
  if (!tier) return run;
  const checkResult = run.checkResult;
  return {
    ...run,
    checkResult: {
      ...checkResult,
      outcome: tier.name,
      data: { ...checkResult.data, outcomeId: tier.id },
    },
  };
}

/** The record's award steps as the live task's: the first covered, the second awarded. */
function steppedTo(run, row) {
  const live = (row?.progressive?.steps ?? []).map((step) => ({
    id: step.id,
    componentId: step.componentId ?? null,
  }));
  if (live.length < 3) return run;
  const meta = run.checkResult.resolutionMeta;
  const voided = meta.voidedBy === 'event';
  return {
    ...run,
    checkResult: {
      ...run.checkResult,
      resolutionMeta: {
        ...meta,
        steps: live,
        awardedResultIds: voided ? [live[0].id] : [live[1].id],
        metResultIds: voided ? [] : [live[0].id],
        haltedResultId: live[2].id,
      },
    },
  };
}

const HOUR = 3600;

/** A timed run on the pressed task, ready five hours from now. */
function timedRecord(options, actor) {
  const now = Number(globalThis.game?.time?.worldTime ?? 0);
  return {
    id: 'lab-outcome-timed',
    actorUuid: actor.uuid,
    userId: 'lab-user',
    environmentId: options.environmentId,
    taskId: options.taskId,
    status: 'waitingTime',
    startedAtWorldTime: now,
    updatedAtWorldTime: now,
    timeGate: { requiredSeconds: 5 * HOUR, initiatedAt: now, availableAt: now + 5 * HOUR },
    riskLevel: 'safe',
  };
}

/** A finished blind attempt, as the engine stores one in an opaque place: its status alone. */
function blindRecord(options, actor) {
  const now = Number(globalThis.game?.time?.worldTime ?? 0);
  return {
    id: 'lab-outcome-blind',
    actorUuid: actor.uuid,
    userId: 'lab-user',
    environmentId: options.environmentId,
    taskId: 'blind',
    status: 'succeeded',
    startedAtWorldTime: now,
    updatedAtWorldTime: now,
    completedAtWorldTime: now,
    checkResult: { blind: true, status: 'succeeded' },
    createdResults: [],
    riskLevel: 'safe',
  };
}

/** The record's check as the live task's DC, so the card's roll and the check card agree. */
function dcOf(run, row) {
  const dc = Number(row?.check?.dc);
  const data = run.checkResult?.data;
  if (!Number.isFinite(dc) || data?.dc == null) return run;
  return { ...run, checkResult: { ...run.checkResult, data: { ...data, dc } } };
}

/** The seam record, stored under the pressed task's place and system, fitted to its row. */
function fittedRecord(spec, options, row, actor) {
  const now = Number(globalThis.game?.time?.worldTime ?? 0);
  const context = { actorUuid: actor.uuid, userId: 'lab-user', now, hour: HOUR };
  const built = GATHERING_FACT_RUNS[spec.record](context, { id: options.taskId, name: row?.name });
  const fitted = dcOf(routedTo(steppedTo(built, row), row), row);
  return {
    ...fitted,
    id: `lab-outcome-${spec.record}`,
    craftingSystemId: systemOf(options),
    environmentId: options.environmentId,
    taskId: options.taskId,
  };
}

const systemOf = (options) =>
  options.environmentId.startsWith('hb-') ? LAB_SYSTEM_IDS.HERBALISM : LAB_SYSTEM_IDS.SMITHING;

/** Store the state's record on the gatherer at Attempt and answer as a settled reply does. */
export function seedGatheringOutcome(_world, state) {
  const spec = GATHERING_OUTCOME_STATES[state];
  const fabricate = globalThis.game?.fabricate;
  if (!spec || !fabricate) return;
  fabricate.startGatheringAttempt = async (options = {}) => {
    const actor = globalThis.game.actors.get(options.rememberedActorId);
    const stored = actor.getFlag('fabricate', 'gatheringRuns') ?? { active: {}, history: [] };
    const store = async (container) => {
      await actor.setFlag('fabricate', 'gatheringRuns', container);
      // The run manager caches the container; a real write goes through it.
      fabricate.gatheringRunManager?.invalidateCache?.(actor.uuid);
    };
    if (spec.lost) {
      fabricate.listJournalForActor = () =>
        Promise.reject(new Error('view lab: the Journal read failed'));
      return { accepted: true, terminal: true, status: 'succeeded', runId: 'lab-lost' };
    }
    if (spec.timed) {
      const record = { ...timedRecord(options, actor), craftingSystemId: systemOf(options) };
      await store({
        active: { ...stored.active, [record.id]: record },
        history: stored.history ?? [],
      });
      return { accepted: true, terminal: false, status: record.status, runId: record.id };
    }
    const row = spec.blind ? null : await liveTask(fabricate, options);
    const record = spec.blind
      ? { ...blindRecord(options, actor), craftingSystemId: systemOf(options) }
      : fittedRecord(spec, options, row, actor);
    await store({ active: stored.active ?? {}, history: [record, ...(stored.history ?? [])] });
    return { accepted: true, terminal: true, status: record.status, runId: record.id };
  };
}
