/**
 * The in-app outcome of a gathering attempt, under the task header in the player's Gathering tab,
 * read from the Journal's own record of the run. A seeded state stores one of the Journal's seam
 * records at Attempt and answers as the engine does, so it draws one verdict whatever the dice
 * roll; the d100 attempt presses a real Attempt. Each at 1280px, 1064px (the narrowest width that
 * keeps three columns) or 1024px (the window's least width), the id carrying the width: a failed
 * check that spent stamina and used up its bait, an opaque place's blind attempt, a d100 attempt
 * and its one roll, a timed start that waits on its running run, and a Routed attempt that marks
 * its tier.
 */

import { PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const COLUMN = '[data-gathering-task-detail-column]';
/** The outcome card in the inspector column, in `phase`. */
export const OUTCOME = (phase) => `${COLUMN} [data-gathering-outcome="${phase}"]`;
export const OUTCOME_SOURCES = [
  /^src\/ui\/svelte\/apps\/gathering\/(GatheringRollSummary|GatheringTaskDetail|GatheringView|GatheringTaskDrops|GatheringTaskSteps)\.svelte$/,
  /^src\/ui\/svelte\/apps\/gathering\/gatheringOutcomeFacts\.js$/,
  /^src\/ui\/svelte\/stores\/gatheringAttemptOutcome\.svelte\.js$/,
  PLAYER_DETAIL_HEADER,
];
const POSITIONS = Object.freeze({
  1280: null,
  1064: { width: 1064, height: 860 },
  1024: { width: 1024, height: 860 },
});

const envCard = (id) => ({ selector: `.gathering-env-card[data-environment-id="${id}"]` });
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const ATTEMPT = { selector: '.gathering-task-detail-attempt' };

/** Each state: its seed, its place, its task, how it attempts, and what the frame must draw. */
const STATES = Object.freeze({
  // A failed Simple check: its cause, Spent, the bait it used up and the hammer that broke.
  'failed-cost': {
    mode: 'simple-check-on',
    seeded: 'gathering-outcome-failed-cost',
    claim:
      `${OUTCOME('failed')}:has([data-gathering-outcome-spent]):has([data-gathering-outcome-used-up])` +
      ':has([data-gathering-outcome-tools])',
  },
  // An opaque place: the verdict and Open in Journal, and nothing else.
  'blind-opaque': {
    env: 'hb-env-thicket',
    taskId: null,
    seeded: 'gathering-outcome-blind',
    attempt: { selector: '[data-gathering-blind-attempt]' },
    claim:
      `${COLUMN} [data-gathering-outcome][data-gathering-outcome-hidden]:has([data-gathering-outcome-journal])` +
      ':not(:has([data-gathering-outcome-spent], [data-gathering-outcome-awarded]))',
  },
  // A real d100 attempt states its one roll.
  d100: {
    env: 'sm-env-mine',
    taskId: 'sm-task-prospect',
    claim: `${COLUMN} [data-gathering-outcome]:has([data-gathering-outcome-roll])`,
  },
  // A hidden place that lists the task an earlier attempt found: the blind attempt's outcome is the
  // place's, over that task, and marks none of its tiers.
  'blind-discovered': {
    mode: 'simple-detail-discovered',
    env: 'hb-env-thicket',
    taskId: null,
    seeded: 'gathering-outcome-blind',
    attempt: { selector: '[data-gathering-blind-attempt]' },
    claim:
      `${COLUMN}:has([data-detail-task-id="hb-task-forage"]):not(:has([data-outcome-rolled="true"]))` +
      ' [data-gathering-outcome][data-gathering-outcome-hidden]' +
      `:not(:has([data-gathering-outcome-awarded]))`,
  },
  // A Journal read that failed: the card says the result is not here yet, beside Open in Journal,
  // as a wait that runs out does; the read's console warning and notice are the case's own.
  lost: {
    mode: 'simple-check-on',
    seeded: 'gathering-outcome-lost',
    allowed: [
      /the gathering outcome could not read the Journal/,
      /this attempt.s result is not shown here/,
    ],
    claim: `${OUTCOME('lost')}:has([data-gathering-outcome-message]):has([data-gathering-outcome-journal])`,
  },
  // A timed start waits, and says when the run is ready: the reply names its running record.
  'timed-started': {
    mode: 'simple-check-on',
    seeded: 'gathering-outcome-timed',
    claim: `${OUTCOME('waiting')}:has([data-gathering-outcome-ready-at])`,
  },
  // A Routed attempt marks "Your roll" on the tier it reached.
  routed: {
    mode: 'routed-player',
    seeded: 'gathering-outcome-routed',
    scrollTo: `${COLUMN} [data-gathering-drops]`,
    claim: `${COLUMN}:has([data-gathering-outcome]) [data-gathering-drops] [data-outcome-rolled="true"]`,
  },
});

/** The case `id` names it: `player-gathering-outcome-<state>-<width>`. */
export function outcomeCase({ id, states = STATES }) {
  const [, state, width] = /^player-gathering-outcome-(.+)-(\d+)$/.exec(id);
  const {
    mode,
    seeded,
    env = 'hb-env-ridge',
    taskId = 'hb-task-ridgemoss',
    attempt = ATTEMPT,
    scrollTo,
    claim,
    allowed,
  } = states[state];
  const position = POSITIONS[width];
  return playerCase({
    id,
    label: `Player app — gathering outcome, ${state.replaceAll('-', ' ')}, at ${width}px`,
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'gathering',
      ...(mode && { gatheringSystemMode: mode }),
      ...(seeded && { rollPromptState: seeded }),
    },
    steps: [
      envCard(env),
      ...(taskId ? [pick(taskId)] : []),
      attempt,
      { selector: `${COLUMN} [data-gathering-outcome]`, scroll: true },
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
    ],
    expectSelector: claim,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: OUTCOME_SOURCES,
    ...(allowed && { allowedConsoleErrors: allowed }),
  });
}

export const CASES = Object.freeze([
  outcomeCase({
    id: 'player-gathering-outcome-failed-cost-1280',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-failed-cost-1064',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-failed-cost-1024',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-blind-opaque-1280',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-blind-opaque-1064',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-blind-opaque-1024',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-d100-1064',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-d100-1024',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-timed-started-1064',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-timed-started-1024',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-routed-1280',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-routed-1024',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-blind-discovered-1280',
  }),
  outcomeCase({
    id: 'player-gathering-outcome-lost-1280',
  }),
]);
