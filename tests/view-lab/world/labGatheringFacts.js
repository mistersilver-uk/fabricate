/**
 * Persisted gathering records for the Journal's run facts: what a run spent and used up, the
 * events that fired, its tools, its Progressive steps, its Routed target and margin, why it
 * failed, a run Fabricate closed, and the Finished chip of each kind. Each record is in the shape
 * the engine stores (Foundry rows GA65, GA96, GA101, GA106 and GA116), on the seam task.
 */
import { historyEvidenceFields } from '../../../src/systems/runHistoryEvidence.js';

import { ICON_BASE, LAB_SYSTEM_IDS } from './labContent.js';

const TASK_ID = 'sm-task-prospect';
const ENVIRONMENT_ID = 'sm-env-mine';
const art = (path) => `${ICON_BASE}/${path}`;

/** One state per record, each selected by one `journalCaseState` query. */
export const LAB_GATHERING_FACT_STATES = Object.freeze([
  'history-data-gathering-steps',
  'history-data-gathering-event',
  'history-data-gathering-used-up',
  'history-data-gathering-long-tool',
  'history-data-gathering-routed',
  'history-data-gathering-closed',
  'history-data-gathering-closed-stamina',
  'history-data-gathering-chips',
]);

const applied = (effectId, kind, receipt, planned = null) => ({
  effectId,
  kind,
  phase: 'applied',
  planned,
  receipt,
});
const nodeTaken = { taskId: TASK_ID, scope: 'environment', consumed: 1, remaining: 2 };
const startNode = { ...nodeTaken, authoritative: true };
const stamina = (charged) => ({ spent: charged, base: charged, charged });
const economy = (charged, { node = null, start = startNode } = {}) =>
  applied(
    'economy',
    'commitGatheringEconomy',
    { node, stamina: stamina(charged), startNode: start },
    { phase: 'timedMaturity' }
  );
const ore = (context, id, componentId, name, img, quantity) => ({
  actorUuid: context.actorUuid,
  itemUuid: `${context.actorUuid}.Item.${id}`,
  componentId,
  name,
  img: art(img),
  quantity,
});
const LONG_TOOL_NAME = "Deepdelver's Reinforced Thunderstriking Prospecting Pickaxe";

const STEP_ORE = [
  ['step-iron', 'sm-iron-ore'],
  ['step-copper', 'sm-copper-ore'],
  ['step-silver', 'sm-silver-ore'],
  ['step-ruby', 'sm-ruby'],
].map(([id, componentId]) => ({ id, componentId }));

/** A finished seam run in the stored shape, keyed to its state. */
function seamRun(
  context,
  state,
  { task, status, mode, checkResult, effects, awards = [], ...rest }
) {
  const id = `lab-v1-${state}`;
  const closedAt = context.now - context.hour;
  return {
    id,
    actorUuid: context.actorUuid,
    userId: context.userId,
    craftingSystemId: LAB_SYSTEM_IDS.SMITHING,
    environmentId: ENVIRONMENT_ID,
    taskId: TASK_ID,
    status,
    startedAtWorldTime: closedAt - 2 * context.hour,
    updatedAtWorldTime: closedAt,
    completedAtWorldTime: closedAt,
    economyEvidence: { runtimeSnapshot: { task: { ...task, resolutionMode: mode } } },
    checkResult,
    createdResults: awards,
    usedTools: [],
    lifecycleVersion: 1,
    runRevision: 2,
    completionMode: 'manual',
    pausedDurationSeconds: 0,
    ...historyEvidenceFields({ resolutionSnapshot: { kind: 'check', mode } }),
    executionJournal: {
      operationId: `${id}-collect`,
      requestId: `${id}-request`,
      baseRunRevision: 1,
      status: 'committed',
      effects: [...effects, applied('results', 'createGatheredResults', awards)],
    },
    ...rest,
  };
}

const progressiveTask = (task) => ({
  ...task,
  resultGroups: [
    { id: 'seam-steps', name: 'Seam', results: STEP_ORE.map((s) => ({ ...s, quantity: 1 })) },
  ],
});

/** Highest step only: the two cheaper steps the total covered read Skipped, the last Reached. */
function steps(context, task, state = 'history-data-gathering-steps') {
  return seamRun(context, state, {
    task: progressiveTask(task),
    status: 'succeeded',
    mode: 'progressive',
    checkResult: {
      success: true,
      value: 9,
      data: { total: 9, rollFormula: '1d20', resolvedFormula: '1d20' },
      events: null,
      eventPolicy: null,
      resolutionMeta: {
        awardedResultIds: ['step-silver'],
        metResultIds: ['step-iron', 'step-copper'],
        skippedResultIds: [],
        partialResultId: null,
        haltedResultId: 'step-ruby',
        remaining: 1,
        steps: STEP_ORE,
      },
    },
    effects: [economy(3)],
    awards: [
      ore(
        context,
        'facts-silver',
        'sm-silver-ore',
        'Silver Ore',
        'commodities/stone/ore-chunk-blue.webp',
        1
      ),
    ],
  });
}

/** An event the place's rule fails the attempt on voided the step the total reached. */
function eventFailed(context, task) {
  const rockfall = {
    id: 'facts-event-rockfall',
    name: 'Rockfall',
    img: art('commodities/stone/boulder-grey-blue.webp'),
    dropped: true,
  };
  return seamRun(context, 'history-data-gathering-event', {
    task: progressiveTask(task),
    status: 'failed',
    mode: 'progressive',
    checkResult: {
      success: true,
      value: 4,
      data: { total: 4, rollFormula: '1d20', resolvedFormula: '1d20' },
      events: [rockfall],
      eventPolicy: 'failureWithEvent',
      resolutionMeta: {
        awardedResultIds: ['step-iron'],
        skippedResultIds: [],
        partialResultId: null,
        haltedResultId: 'step-copper',
        remaining: 2,
        steps: STEP_ORE,
        voidedBy: 'event',
      },
    },
    effects: [economy(3)],
  });
}

/**
 * A failed Simple check that used up its bait, broke its hammer and gave half its stamina back. The
 * bait is recorded as the engine records a used-up item, by its own name and picture and with no
 * component; the tools as the engine records a tool, by the held item alone, named by that item.
 */
function usedUp(context, task, state = 'history-data-gathering-used-up') {
  const bait = [
    ['facts-lamp-oil', 'Lamp Oil', 'consumables/potions/bottle-round-corked-yellow.webp', 1],
    ['facts-candle', 'Tallow Candle', 'sundries/lights/candle-unlit-red.webp', 2],
  ].map(([id, name, img, quantity]) => ({
    actorUuid: context.actorUuid,
    itemUuid: `${context.actorUuid}.Item.${id}`,
    name,
    img: art(img),
    quantity,
  }));
  const tool = (id, broken, name = undefined) => ({
    ...(name && { name }),
    componentId: null,
    toolId: id,
    itemRef: {
      actorUuid: context.actorUuid,
      // The lab's held tool, whose uuid is its registered item's, as the gatherer holds it.
      itemUuid: `Item.${id}`,
      quantity: 1,
    },
    broken,
  });
  const withLongTool = state === 'history-data-gathering-long-tool';
  return seamRun(context, state, {
    task,
    status: 'failed',
    mode: 'simple',
    checkResult: {
      success: false,
      value: 6,
      data: { total: 6, dc: 14, rollFormula: '1d20', resolvedFormula: '1d20' },
      events: [],
      eventPolicy: 'successWithEvent',
    },
    effects: [
      economy(4),
      applied('refund', 'refundGatheringStamina', { refundedAmount: 2 }),
      applied('tools', 'applyGatheringTools', [
        tool('sm-tool-hammer', true),
        tool('sm-tool-anvil', false),
        // A broken tool recorded under a long name of its own, which wraps beside a whole "Broken".
        ...(withLongTool ? [tool('lab-tool-long', true, LONG_TOOL_NAME)] : []),
      ]),
    ],
    economyEvidence: {
      runtimeSnapshot: { task: { ...task, resolutionMode: 'simple' } },
      consumed: { items: bait },
    },
  });
}

/** The used-up record with a third, long-named tool that broke. */
const longTool = (context, task) => usedUp(context, task, 'history-data-gathering-long-tool');

/** A Routed success that states its target and margin; the node it took came back. */
function routed(context, task) {
  return seamRun(context, 'history-data-gathering-routed', {
    task,
    status: 'succeeded',
    mode: 'routed',
    checkResult: {
      success: true,
      outcome: 'Rich seam',
      value: 17,
      data: {
        dc: 12,
        total: 17,
        rollFormula: '1d20 + 3',
        resolvedFormula: '1d20 + 3',
        product: 'sum',
        direction: 'over',
        comparison: 'meet',
        target: 12,
        margin: 5,
        outcomeId: 'tier-rich',
      },
      events: [],
      eventPolicy: 'successWithEvent',
    },
    effects: [
      economy(3),
      applied('nodeRestore', 'restoreGatheringNode', { restored: 1, remaining: 3 }),
    ],
    awards: [
      ore(
        context,
        'facts-iron',
        'sm-iron-ore',
        'Iron Ore',
        'commodities/stone/ore-chunk-brown.webp',
        3
      ),
    ],
  });
}

/**
 * A waiting run Fabricate cancelled because its place went missing, as the engine writes it
 * (`gathering-journal-facts-record.test.js` closes one for real): its closing plan replaces the
 * start's journal and keeps what the start spent on the reservation release; it records no check,
 * no snapshot and no awards, and its evidence keeps what its start used up.
 */
function closed(context, task) {
  const bait = ore(
    context,
    'facts-closed-oil',
    'sm-coal',
    'Lamp Oil',
    'consumables/potions/bottle-round-corked-yellow.webp',
    1
  );
  const {
    checkResult: _check,
    resolutionSnapshot: _mode,
    ...run
  } = seamRun(context, 'history-data-gathering-closed', {
    task,
    status: 'cancelled',
    mode: 'simple',
    effects: [],
    economyEvidence: { risk: 'safe', events: [], consumed: { items: [bait] } },
  });
  return {
    ...run,
    timeGate: {
      requiredSeconds: 2 * context.hour,
      availableAt: run.startedAtWorldTime + 2 * context.hour,
      initiatedAt: run.startedAtWorldTime,
    },
    executionJournal: {
      ...run.executionJournal,
      intent: {
        activity: 'gathering',
        trigger: 'manual',
        status: 'cancelled',
        reason: 'missingReference',
        taskId: TASK_ID,
      },
      effects: [
        applied(
          'reservation',
          'releaseGatheringReservation',
          { released: false, reservationUnits: 0 },
          { startStamina: stamina(3), startNode }
        ),
      ],
    },
  };
}

/**
 * A waiting run Fabricate closed because a change left it unable to finish, a Tool it needed gone
 * from the library, as the engine writes it (`gathering-refused-run-close.test.js` closes one for
 * real): cleared as misconfigured, its release keeping the stamina its start spent and no node, as
 * a task with no node pool takes none, and nothing used up.
 */
function closedStamina(context, task) {
  const run = closed(context, task);
  const { consumed: _consumed, ...economyEvidence } = run.economyEvidence;
  return {
    ...run,
    id: 'lab-v1-history-data-gathering-closed-stamina',
    economyEvidence,
    executionJournal: {
      ...run.executionJournal,
      operationId: 'lab-v1-history-data-gathering-closed-stamina-collect',
      requestId: 'lab-v1-history-data-gathering-closed-stamina-request',
      intent: { ...run.executionJournal.intent, status: 'cleared', reason: 'misconfigured' },
      effects: [
        applied(
          'reservation',
          'releaseGatheringReservation',
          { released: false, reservationUnits: 0 },
          { startStamina: stamina(3), startNode: null }
        ),
      ],
    },
  };
}

/** The record builders, each `(context, task)`, which the chat-card states post through the engine. */
export const GATHERING_FACT_RUNS = Object.freeze({ steps, eventFailed, usedUp, routed });

/**
 * Run sets per state, keyed by `journalCaseState`. The chips state lists a finished run of each
 * kind, so the Finished list reads Made, Gathered and Recovered.
 */
export function gatheringFactRunSets(context, { task, craft, salvage }) {
  const gathering = (build) => () => ({ gatheringHistory: [build(context, task())] });
  return {
    'history-data-gathering-steps': gathering(steps),
    'history-data-gathering-event': gathering(eventFailed),
    'history-data-gathering-used-up': gathering(usedUp),
    'history-data-gathering-long-tool': gathering(longTool),
    'history-data-gathering-routed': gathering(routed),
    'history-data-gathering-closed': gathering(closed),
    'history-data-gathering-closed-stamina': gathering(closedStamina),
    'history-data-gathering-chips': () => ({
      gatheringHistory: [steps(context, task(), 'history-data-gathering-chips')],
      craftingHistory: [craft()],
      salvageHistory: [{ ...salvage(), status: 'succeeded' }],
    }),
  };
}
