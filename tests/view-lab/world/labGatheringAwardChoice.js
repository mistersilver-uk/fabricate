/**
 * Finished gathering runs that left the player a pick, each selected by one `journalCaseState`:
 * Tend the Slow Bloom at Frostmark Ridge owing a choice of Frostcap Mushroom or two Bitterbark,
 * and the same run once the Bitterbark was picked. The Gathering tab reads the owed run too, so
 * under `gatheringSystemMode=choice-simple-anyone` the task shows its pending-reward notice.
 */
import { itemReceipt } from '../../../src/systems/runHistoryEvidence.js';

import { ICON_BASE, LAB_SYSTEM_IDS } from './labContent.js';

const TASK_ID = 'hb-task-slowbloom';
const ENVIRONMENT_ID = 'hb-env-ridge';
const CHOICE_ID = 'lab-choice-group';
const BARK_ART = `${ICON_BASE}/commodities/wood/bark-tan.webp`;

/** The two journal states, by the run each seeds. */
export const LAB_GATHERING_AWARD_STATES = Object.freeze({
  'gathering-award-choice': 'lab-gathering-award-choice',
  'gathering-award-claimed': 'lab-gathering-award-claimed',
});

const OFFER = Object.freeze([
  { id: 'lab-choice-frostcap', componentId: 'hb-frostcap', quantity: 1 },
  { id: 'lab-choice-bark', componentId: 'hb-bitterbark', quantity: 2 },
]);

const owedChoice = () => ({
  choiceId: CHOICE_ID,
  resultGroupId: `${TASK_ID}-success`,
  awardStrategy: 'anyOne',
  count: 1,
  alternatives: structuredClone(OFFER),
});

/** The run as the engine closes it: the attempt's own receipt held nothing beyond the choice. */
function finishedRun(context, id) {
  const closedAt = context.now - context.hour;
  return {
    id,
    actorUuid: context.actorUuid,
    userId: context.userId,
    craftingSystemId: LAB_SYSTEM_IDS.HERBALISM,
    environmentId: ENVIRONMENT_ID,
    taskId: TASK_ID,
    status: 'succeeded',
    startedAtWorldTime: closedAt - 6 * context.hour,
    updatedAtWorldTime: closedAt,
    completedAtWorldTime: closedAt,
    lifecycleVersion: 1,
    runRevision: 1,
    completionMode: 'manual',
    pausedDurationSeconds: 0,
    timeGate: {
      requiredSeconds: 6 * context.hour,
      initiatedAt: closedAt - 6 * context.hour,
      availableAt: closedAt,
    },
    checkResult: { success: true, status: 'succeeded' },
    executionJournal: {
      operationId: `${id}-collect`,
      requestId: `${id}-request`,
      baseRunRevision: 0,
      status: 'committed',
      effects: [
        { effectId: 'results', kind: 'createGatheredResults', phase: 'applied', receipt: [] },
      ],
    },
    historySettlement: { awards: 'complete' },
    createdResults: [],
    groupAwards: [],
    pendingAwardChoices: [owedChoice()],
  };
}

/** The same run once the player picked the two Bitterbark. */
function claimedRun(context, id) {
  const run = finishedRun(context, id);
  run.pendingAwardChoices = [
    {
      ...owedChoice(),
      picks: ['lab-choice-bark'],
      settledAt: context.now - context.hour / 2,
      outcome: 'awarded',
    },
  ];
  run.createdResults = [
    itemReceipt({
      actorUuid: context.actorUuid,
      itemUuid: `${context.actorUuid}.Item.lab-picked-bark`,
      componentId: 'hb-bitterbark',
      name: 'Bitterbark',
      img: BARK_ART,
      quantity: 2,
    }),
  ];
  return run;
}

/** Container inputs per state, as `historyDataRunSets` gives them. */
export function gatheringAwardRunSets(context) {
  const ids = LAB_GATHERING_AWARD_STATES;
  return {
    'gathering-award-choice': () => ({
      gatheringHistory: [finishedRun(context, ids['gathering-award-choice'])],
    }),
    'gathering-award-claimed': () => ({
      gatheringHistory: [claimedRun(context, ids['gathering-award-claimed'])],
    }),
  };
}
