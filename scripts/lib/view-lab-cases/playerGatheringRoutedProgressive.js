/**
 * A Routed or Progressive task's check and outcomes in the player's Gathering tab, under the
 * `routed-player` and `progressive-check-refused` seeds of the `gatheringSystemMode` lab flag, each
 * at 1280px, 1064px (the narrowest width that keeps three columns) and 1024px (the window's least
 * width), the id carrying the width. Scrape Ridge Moss's outcomes with real yields, a failing one
 * the failure policy awards and then does not, fixed roll bands, Forage for Herbs discovered in
 * Shadow Thicket, a blind place, six outcomes with a long name, a dice amount, a set of three
 * results and one outcome no set lists, a Progressive check card above its award steps, and a
 * Progressive check the start gate refuses, for the player and for a GM. Last, the Journal's yield
 * preview of a Routed run whose outcome yields a long-named component, at the window's own width.
 */

import { JOURNAL_SOURCES, PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const envCard = (id) => ({ selector: `.gathering-env-card[data-environment-id="${id}"]` });
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const SOURCES = [
  /^src\/ui\/svelte\/apps\/gathering\//,
  PLAYER_DETAIL_HEADER,
  /^src\/ui\/presenters\/gathering(TaskCheckCard|RoutedTiers|TaskProjection)\.js$/,
  /^src\/systems\/(gatheringProgressiveRefusal|runJournalOutcomeBands)\.js$/,
];
const DETAIL = '[data-gathering-task-detail]';
const tier = (id, part) => `${DETAIL} [data-outcome-tier="${id}"] ${part}`;
const POSITIONS = Object.freeze({
  1280: null,
  1064: { width: 1064, height: 860 },
  1024: { width: 1024, height: 860 },
});

/** Each state: its seed, the place and task it picks, what it scrolls to, its claim, its viewer. */
const STATES = Object.freeze({
  'routed-detail': {
    mode: 'routed-player',
    scrollTo: `${DETAIL} [data-gathering-drops]`,
    claim: tier('hb-tier-barren', '[data-outcome-yield]'),
  },
  'routed-fixed-bands': {
    mode: 'routed-player-fixed',
    scrollTo: `${DETAIL} [data-gathering-drops]`,
    claim: tier('hb-band-found', '[data-outcome-yield]'),
  },
  'routed-failure-off': {
    mode: 'routed-player-failure-off',
    scrollTo: `${DETAIL} [data-gathering-drops]`,
    claim: tier('hb-tier-barren', '[data-outcome-empty]'),
  },
  'routed-blind-discovered': {
    mode: 'routed-player-blind',
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    scrollTo: `${DETAIL} [data-gathering-drops]`,
    claim: tier('hb-tier-steady', '[data-outcome-yield]'),
  },
  'routed-long': {
    mode: 'routed-player-long',
    scrollTo: `${DETAIL} [data-gathering-drops]`,
    claim: tier('hb-tier-legendary', '[data-outcome-empty]'),
  },
  'progressive-check': {
    mode: 'progressive-steps',
    scrollTo: `${DETAIL} [data-gathering-check-card]`,
    claim: `${DETAIL}:has([data-gathering-check-card="rolls"]):has([data-gathering-award-steps])`,
  },
  'progressive-check-refused': {
    mode: 'progressive-check-refused',
    claim: `${DETAIL}:has([data-gathering-attempt-blocked="true"])`,
  },
  'progressive-check-refused-gm': {
    mode: 'progressive-check-refused',
    viewer: 'gm',
    claim: `${DETAIL}:has([data-gathering-attempt-blocked="true"])`,
  },
});

/** The case `id` names it: `player-gathering-<state>-<width>`. */
function modeCase({ id }) {
  const [, state, width] = /^player-gathering-(.+)-(\d+)$/.exec(id);
  const {
    mode,
    env = 'hb-env-ridge',
    taskId = 'hb-task-ridgemoss',
    scrollTo,
    claim,
    viewer,
  } = STATES[state];
  const position = POSITIONS[width];
  return playerCase({
    id,
    label: `Player app — Gathering ${state.replaceAll('-', ' ')} at ${width}`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: mode, ...(viewer && { viewer }) },
    steps: [
      envCard(env),
      pick(taskId),
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
    ],
    expectSelector: claim,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  modeCase({
    id: 'player-gathering-routed-detail-1280',
  }),
  modeCase({
    id: 'player-gathering-routed-detail-1064',
  }),
  modeCase({
    id: 'player-gathering-routed-detail-1024',
  }),
  modeCase({
    id: 'player-gathering-routed-fixed-bands-1280',
  }),
  modeCase({
    id: 'player-gathering-routed-fixed-bands-1064',
  }),
  modeCase({
    id: 'player-gathering-routed-fixed-bands-1024',
  }),
  modeCase({
    id: 'player-gathering-routed-failure-off-1280',
  }),
  modeCase({
    id: 'player-gathering-routed-failure-off-1064',
  }),
  modeCase({
    id: 'player-gathering-routed-failure-off-1024',
  }),
  modeCase({
    id: 'player-gathering-routed-blind-discovered-1280',
  }),
  modeCase({
    id: 'player-gathering-routed-blind-discovered-1064',
  }),
  modeCase({
    id: 'player-gathering-routed-blind-discovered-1024',
  }),
  modeCase({
    id: 'player-gathering-routed-long-1280',
  }),
  modeCase({
    id: 'player-gathering-routed-long-1064',
  }),
  modeCase({
    id: 'player-gathering-routed-long-1024',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-1280',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-1064',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-1024',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-refused-1280',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-refused-1064',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-refused-1024',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-refused-gm-1280',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-refused-gm-1064',
  }),
  modeCase({
    id: 'player-gathering-progressive-check-refused-gm-1024',
  }),
  playerCase({
    id: 'player-journal-routed-long-yield',
    label: "Player Journal — a Routed run's yield preview with a long-named yield",
    smokeLabels: [],
    reaches: 'beyond',
    query: {
      tab: 'journal',
      journalCaseState: 'gathering-journal-check-prompt',
      gatheringTaskMode: 'routed',
      gatheringSystemMode: 'journal-long-yield',
    },
    steps: [
      { selector: '[data-run-id="lab-v1-gathering-journal-check-prompt"]' },
      { selector: '[data-journal-detail] [data-outcome-ladder]', scroll: true },
    ],
    expectTab: 'journal',
    expectSelector:
      '[data-journal-detail] [data-outcome-tier="lab-abundant"] [data-outcome-yield]:has-text("Smouldering Slopes")',
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [JOURNAL_SOURCES, /^src\/ui\/presenters\/gatheringRoutedTiers\.js$/],
  }),
]);
