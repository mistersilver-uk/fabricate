/**
 * A gathering choice as the player meets it: Tend the Slow Bloom's Success set offering a pick
 * under crafting's caption, at 1280, 1064 and 1024; the task's notice while a finished run of it
 * owes the gatherer a pick; Forage for Herbs found in blind Shadow Thicket, which lists no group,
 * and under Routed and d100 draws the set that held only the pick as its heading alone;
 * and in the Journal the owed gathering run, its list chip and award face at both widths, and the
 * same run once the Bitterbark was picked.
 */

import { JOURNAL_SOURCES, PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SLOWBLOOM = 'hb-task-slowbloom';
const envCard = (id) => ({ selector: `.gathering-env-card[data-environment-id="${id}"]` });
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const GROUP = '[data-gathering-outcomes="rolls"] .fab-outcome-yield.is-group';
const NOTICE = '[data-gathering-award-pending]';
const GATHERING_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/gathering\//,
  PLAYER_DETAIL_HEADER,
  /^src\/ui\/presenters\/(?:gatheringTaskProjection|gatheringTaskCheckCard|journalYieldRows|resultOutputRows)\.js$/,
  /^src\/systems\/gatheringTaskRowRunFields\.js$/,
]);
const AWARD_SOURCES = Object.freeze([
  JOURNAL_SOURCES,
  /^src\/ui\/svelte\/apps\/journal\/RunAwardChoice\.svelte$/,
  /^src\/ui\/presenters\/(?:gatheringRunAwardChoice|runAwardChoiceProjection|RunJournalBuilder)\.js$/,
  /^src\/systems\/(?:gatheringAwardChoiceSettle|gatheringRunCredits)\.js$/,
]);
const NARROW = Object.freeze({ width: 1024, height: 860 });
const MID = Object.freeze({ width: 1064, height: 860 });

/** What each task screen is: its seed query, place, task, what it scrolls to and its claim. */
const SCREENS = Object.freeze({
  headers: {
    query: { gatheringSystemMode: 'choice-simple-upto-player' },
    taskId: SLOWBLOOM,
    scrollTo: GROUP,
    expectSelector: `${GROUP}:has(.fab-outcome-yield-detail)`,
  },
  pending: {
    query: {
      gatheringSystemMode: 'choice-simple-anyone',
      journalCaseState: 'gathering-award-choice',
    },
    taskId: SLOWBLOOM,
    scrollTo: NOTICE,
    expectSelector: `${NOTICE}:has(button)`,
  },
  blind: {
    query: { gatheringSystemMode: 'choice-blind-discovered' },
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    scrollTo: '[data-gathering-outcomes="rolls"]',
    expectSelector: '[data-gathering-outcomes="rolls"]:not(:has(.is-group))',
  },
  'blind-routed': {
    query: { gatheringSystemMode: 'choice-blind-routed' },
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    scrollTo: '[data-gathering-outcomes="rolls"]',
    expectSelector: '[data-gathering-outcomes="rolls"]:not(:has(.is-group, [data-outcome-empty]))',
  },
  'blind-d100': {
    query: { gatheringSystemMode: 'choice-blind-d100' },
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    scrollTo: '[data-gathering-outcomes="d100-failure"]',
    expectSelector:
      '[data-gathering-outcomes="d100-failure"]:not(:has(.is-group, [data-outcome-empty]))',
  },
});

/** One player gathering case of a {@link SCREENS} entry, at `position` when given. */
function taskCase({ id, label, screen, position = null }) {
  const { query, env = 'hb-env-ridge', taskId, scrollTo, expectSelector } = SCREENS[screen];
  return playerCase({
    id,
    label: position ? `${label}, at ${position.width}px` : label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', ...query },
    steps: [envCard(env), pick(taskId), { selector: scrollTo, scroll: true }],
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: GATHERING_SOURCES,
  });
}

const HEADERS = 'Player app — Gathering task whose Success set offers a pick, under its caption';
const PENDING = 'Player app — Gathering task while a finished run of it owes a pick';
const BLIND = 'Player app — Gathering task found in a blind place, its pick not listed';
const BLIND_ONLY = 'found in a blind place, a set holding only a pick drawn as its heading';

const OWED_RUN = 'lab-gathering-award-choice';
const CLAIMED_RUN = 'lab-gathering-award-claimed';
const FACE = '[data-journal-detail] [data-award-face]';

const journalCase = (entry) =>
  playerCase({
    smokeLabels: [],
    reaches: 'beyond',
    position: { width: 1240, height: 880 },
    expectTab: 'journal',
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: AWARD_SOURCES,
    ...entry,
  });

export const CASES = Object.freeze([
  taskCase({
    id: 'gathering-task-detail-yields-choice-headers',
    label: HEADERS,
    screen: 'headers',
  }),
  taskCase({
    id: 'gathering-task-detail-yields-choice-headers-1064',
    label: HEADERS,
    screen: 'headers',
    position: MID,
  }),
  taskCase({
    id: 'gathering-task-detail-yields-choice-headers-narrow',
    label: HEADERS,
    screen: 'headers',
    position: NARROW,
  }),
  taskCase({
    id: 'gathering-task-detail-award-pending',
    label: PENDING,
    screen: 'pending',
  }),
  taskCase({
    id: 'gathering-task-detail-award-pending-1064',
    label: PENDING,
    screen: 'pending',
    position: MID,
  }),
  taskCase({
    id: 'gathering-task-detail-award-pending-narrow',
    label: PENDING,
    screen: 'pending',
    position: NARROW,
  }),
  taskCase({
    id: 'gathering-task-detail-blind-choice-hidden',
    label: BLIND,
    screen: 'blind',
  }),
  taskCase({
    id: 'gathering-task-detail-blind-choice-hidden-1064',
    label: BLIND,
    screen: 'blind',
    position: MID,
  }),
  taskCase({
    id: 'gathering-task-detail-blind-choice-hidden-narrow',
    label: BLIND,
    screen: 'blind',
    position: NARROW,
  }),
  taskCase({
    id: 'gathering-task-detail-blind-choice-routed',
    label: `Player app — Routed gathering task ${BLIND_ONLY}`,
    screen: 'blind-routed',
  }),
  taskCase({
    id: 'gathering-task-detail-blind-choice-d100',
    label: `Player app — d100 gathering task ${BLIND_ONLY}`,
    screen: 'blind-d100',
  }),
  journalCase({
    id: 'journal-gathering-run-award-choice',
    label: 'Player Journal — a finished gathering run owing a pick, listed and opened',
    query: { tab: 'journal', journalCaseState: 'gathering-award-choice' },
    steps: [{ selector: `.journal-run-card[data-run-id="${OWED_RUN}"]` }],
    // The list row's "Choose your reward" chip, and the opened run's notice over its face.
    expectSelector:
      `body:has([data-journal-list="active"] [data-run-id="${OWED_RUN}"] [data-run-attention="reward"])` +
      ` [data-journal-detail]:has([data-journal-award-pending="true"]) [data-award-face]`,
    expectCenterHit: '[data-award-alternative="lab-choice-bark"] button',
  }),
  journalCase({
    id: 'journal-gathering-run-award-choice-narrow',
    label: 'Player Journal — the gathering award face at the narrow Journal width',
    query: { tab: 'journal', journalCaseState: 'gathering-award-choice' },
    position: { width: 1024, height: 760 },
    steps: [
      { selector: `.journal-run-card[data-run-id="${OWED_RUN}"]` },
      { selector: '[data-award-face]', scroll: true },
    ],
    expectSelector: `${FACE}:has([data-award-confirm]:disabled)`,
    kinds: ['player', 'journal', 'gathering', 'responsive'],
  }),
  journalCase({
    id: 'journal-gathering-run-award-claimed',
    label: 'Player Journal — the gathering run once its pick was claimed',
    query: { tab: 'journal', journalCaseState: 'gathering-award-claimed' },
    steps: [{ selector: `[data-history-run-id="${CLAIMED_RUN}"]` }],
    expectSelector:
      '[data-journal-detail]:has([data-journal-history-detail]):has([title="Bitterbark"])' +
      ':not(:has([data-award-face]))',
  }),
]);
