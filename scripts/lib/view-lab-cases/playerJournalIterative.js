/**
 * The player Journal's iterative workpieces, on the lab's `workpiece` Ironworks (issue 3011): the
 * list, every state of the Workpiece view a player can reach, and the history a closed one leaves.
 */

import { JOURNAL_SOURCES } from './caseConstants.js';
import { playerCase, responsiveLayout } from './caseFactories.js';

/**
 * The world every frame here renders: Ironworks as `workpiece`, or a material state over it
 * through `extra.iterative` (issue 3070), in one of the `iterative-*` run states.
 */
const workpiece = (state, extra = {}) => ({
  tab: 'journal',
  iterative: 'workpiece',
  journalCaseState: `iterative-${state}`,
  ...extra,
});

/** The Workpiece view's own sources, beyond the Journal's: its components, presenters and store. */
const WORKPIECE_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/journal\/(?:iterative\/|CraftingYieldPreview\.svelte$|RunNoticeEvidence\.svelte$|runStateNotice\.js$)/,
  /^src\/ui\/presenters\/iterative\//,
  /^src\/ui\/svelte\/stores\/(?:journalStore|iterativeAttempt)/,
]);

const notice = (kind, reason) =>
  `[data-iterative-notice="${kind}"][data-iterative-reason="${reason}"]`;
const checkOffNotice = '[data-iterative-notice="result"][data-iterative-result="no-check"]';
const card = (action, note) =>
  `[data-iterative-action="${action}"][data-iterative-card-note="${note}"]`;
const press = (action) => ({ selector: `[data-iterative-action="${action}"] button` });
const BEGIN = { selector: '[data-run-action="begin"]' };
const ARM_CANCEL = { selector: '[data-run-action="cancel-arm"]' };
const openRecord = (runId) => ({ selector: `[data-history-run-id="${runId}"]` });
const FUEL = '[data-iterative-material-choice="fuel"]';
const STOKE = '[data-iterative-action="stoke"]';
const NORMALISE = '[data-iterative-action="normalise"]';
// The second row of cards, so the stoke card's whole picker stands in the frame above it.
const toSecondRow = { selector: NORMALISE, scroll: true };

/** One Workpiece frame, `beyond` unless it names the one state the smoke's player reaches. */
const workpieceCase = (entry) =>
  playerCase({
    reaches: 'beyond',
    smokeLabels: [],
    expectTab: 'journal',
    kinds: ['player', 'journal', 'iterative'],
    sourceMatches: [JOURNAL_SOURCES, ...WORKPIECE_SOURCES],
    ...entry,
  });

const CAPTION = '[data-iterative-actions-caption]';
const NOTICE_VERDICT = '[data-iterative-notice="verdict"]';

/**
 * One frame of the player Journal's Session Supply or Post-goal Rest (issue 3081): the `scenario`
 * run state over the lab's `iterative` state, proving the one positive selector it names.
 */
const supplyCase = ({ id, label, scenario, iterative, steps = [], ...rest }) =>
  workpieceCase({
    id: `player-journal-iterative-${id}`,
    label: `Player Journal — ${label}`,
    query: workpiece(scenario, { iterative }),
    steps,
    ...rest,
  });

/** The pool chip frames: the Active list of the `list` scenario over each supply state. */
const chipCase = (id, label, iterative, expectSelector) =>
  supplyCase({ id, label, scenario: 'list', iterative, expectSelector });

/** The card frames: the `cards` scenario over a supply state, scrolled to the card it names. */
const cardsCase = ({ id, label, scenario = 'cards', iterative, scroll, expectSelector }) =>
  supplyCase({
    id,
    label,
    scenario,
    iterative,
    steps: [{ selector: scroll ?? expectSelector, scroll: true }],
    expectSelector,
  });

/** A refused press of the hammer, answered by the lab's reply seam for `reason`. */
const refusedCase = (id, label, reason) =>
  supplyCase({
    id,
    label,
    scenario: `refusal-session-supply-${reason}`,
    iterative: 'supply',
    steps: [
      press('hammer'),
      { selector: notice('refusal', `session-supply-${reason}`), scroll: true },
    ],
    expectSelector: notice('refusal', `session-supply-${reason}`),
  });

const SUPPLY_CASES = [
  chipCase(
    'supply',
    'sessions to spend, next in, banked',
    'supply',
    '[data-iterative-supply="lab-ironworks"][data-iterative-supply-tone="accent"][data-iterative-supply-sub="next"][data-iterative-supply-bank]'
  ),
  chipCase(
    'supply-uncapped',
    'sessions to spend, no bank',
    'supplyUncapped',
    '[data-iterative-supply-sub="next"]:not([data-iterative-supply-bank])'
  ),
  chipCase(
    'supply-empty',
    'no sessions, the GM grants more',
    'supplyEmpty',
    '[data-iterative-supply-tone="warning"][data-iterative-supply-sub="granted"]'
  ),
  chipCase(
    'supply-capped',
    'sessions banked to the limit',
    'supplyFull',
    '[data-iterative-supply-sub="full"]'
  ),
  chipCase(
    'supply-unlimited',
    'sessions not limited',
    'supplyUnlimited',
    '[data-iterative-supply-tone="neutral"][data-iterative-supply-sub="unlimited"]'
  ),
  chipCase(
    'supply-two-systems',
    'two systems, each with its own chip',
    'supplyTwoSystems',
    '[data-iterative-supply="lab-glassworks"][data-iterative-supply-named]'
  ),
  cardsCase({
    id: 'supply-unreadable',
    label: 'sessions that cannot be counted',
    iterative: 'supplyInvalid',
    expectSelector: `${card('hammer', 'supplyUnavailable')}[data-iterative-card-state="disabled"]`,
  }),
  cardsCase({
    id: 'supply-caption',
    label: 'actions caption with sessions left',
    iterative: 'supply',
    expectSelector: `${CAPTION}[data-iterative-actions-caption="limited"]`,
  }),
  cardsCase({
    id: 'no-sessions',
    label: 'action cards with no session to spend',
    iterative: 'supplyEmpty',
    expectSelector: `${card('hammer', 'noSessions')}[data-iterative-card-state="disabled"]`,
  }),
  supplyCase({
    id: 'no-sessions-badge',
    label: 'run badge with no session to spend',
    scenario: 'cards',
    iterative: 'supplyEmpty',
    expectSelector: '[data-run-attention="noSessions"]',
  }),
  cardsCase({
    id: 'no-sessions-hint',
    label: 'actions hint with no session left',
    iterative: 'supplyEmpty',
    expectSelector: `${CAPTION}[data-iterative-actions-caption="empty"] .fab-notice.is-warning`,
  }),
  cardsCase({
    scenario: 'finished',
    id: 'no-sessions-free',
    label: 'a free action still takeable with no session left',
    iterative: 'supplyEmpty',
    expectSelector: '[data-iterative-action="fitHilt"][data-iterative-card-state="ready"]',
  }),
  refusedCase('supply-refused', 'press refused, no sessions left', 'empty'),
  refusedCase('supply-unavailable', 'press refused, sessions cannot be counted', 'unavailable'),
];

const REST_CASES = [
  supplyCase({
    id: 'rest',
    label: 'workpiece resting, its verdict',
    scenario: 'resting',
    iterative: 'resting',
    expectSelector: `${NOTICE_VERDICT}[data-iterative-verdict="resting"]`,
  }),
  supplyCase({
    id: 'rest-badge',
    label: 'resting run in the Active list',
    scenario: 'resting',
    iterative: 'resting',
    expectSelector: '[data-run-attention="resting"]',
  }),
  supplyCase({
    id: 'rest-cards',
    label: 'action cards of a resting step',
    scenario: 'resting',
    iterative: 'resting',
    steps: [{ selector: '[data-iterative-card-note="resting"]', scroll: true }],
    expectSelector: '[data-iterative-card-note="resting"]',
  }),
  supplyCase({
    id: 'rest-tag',
    label: 'step tag of a resting step',
    scenario: 'resting',
    iterative: 'resting',
    expectSelector: '[data-iterative-step-tag="resting"]',
  }),
  supplyCase({
    id: 'rest-cancel',
    label: 'no cancel while the rest is pending',
    scenario: 'resting',
    iterative: 'resting',
    expectSelector: '[data-run-action-bar]:not(:has([data-run-action="cancel-arm"]))',
  }),
  supplyCase({
    id: 'rest-hint',
    label: 'workpiece hint naming the rest ahead',
    scenario: 'rest-ahead',
    iterative: 'restAhead',
    expectSelector: '[data-iterative-hint-rest]',
  }),
  supplyCase({
    id: 'rest-frozen',
    label: 'a later step that rests, viewed',
    scenario: 'resting',
    iterative: 'resting',
    steps: [
      { selector: '[data-stage-nav-index="1"]' },
      { selector: '[data-iterative-step-view="future"]', scroll: true },
    ],
    expectSelector: '[data-iterative-step-view="future"] [data-stage-fact="rest"]',
  }),
  supplyCase({
    id: 'rest-due',
    label: 'rest over, not yet handed over',
    scenario: 'rest-due',
    iterative: 'restDue',
    expectSelector: '[data-iterative-verdict="restDue"]',
    expectCenterHit: '[data-run-action="cancel-arm"]',
  }),
  supplyCase({
    id: 'rested',
    label: 'rest settled, the verdict and its yield',
    scenario: 'rested',
    iterative: 'rested',
    expectSelector: '[data-iterative-verdict="succeeded"] [data-list-row]',
  }),
];

/** The statuses row, THEN and the status sentences (issue 3089), over the lab's `statuses` library. */
const STATUS_ROW = '[data-iterative-statuses]';
const SESSIONS = '[data-iterative-sessions]';
const statusCase = (entry) => supplyCase({ iterative: 'statuses', ...entry });
const STATUS_CASES = [
  statusCase({
    id: 'statuses',
    label: 'workpiece statuses, stacked and counting down',
    scenario: 'statuses',
    steps: [{ selector: STATUS_ROW, scroll: true }],
    expectSelector: '[data-iterative-status-chip="veneration"]',
  }),
  statusCase({
    id: 'statuses-none',
    label: 'workpiece statuses, none active',
    scenario: 'statuses-none',
    steps: [{ selector: STATUS_ROW, scroll: true }],
    expectSelector: `${STATUS_ROW}[data-iterative-statuses-empty]`,
  }),
  supplyCase({
    id: 'statuses-absent',
    label: 'workpiece in a system with no statuses',
    scenario: 'cards',
    iterative: 'workpiece',
    expectSelector: `[data-workpiece] [data-iterative-step-card]:not(:has(${STATUS_ROW}))`,
  }),
  statusCase({
    id: 'then-ledger',
    label: 'workpiece result, what every session then changed',
    scenario: 'statuses-then',
    steps: [press('stoke'), { selector: notice('result', 'no-check'), scroll: true }],
    expectSelector: '[data-iterative-ledger] [data-iterative-ledger-then]',
  }),
  statusCase({
    id: 'then-sessions',
    label: 'workpiece sessions, changed then every session',
    scenario: 'statuses-then',
    steps: [{ selector: SESSIONS, scroll: true }],
    expectSelector: `${SESSIONS} [data-iterative-session-then]`,
  }),
  statusCase({
    id: 'status-notice',
    label: 'workpiece result, the statuses it changed',
    scenario: 'statuses-then',
    steps: [press('stoke'), { selector: notice('result', 'no-check'), scroll: true }],
    expectSelector: '[data-iterative-notice="result"][data-iterative-status-sentences]',
  }),
  statusCase({
    id: 'status-rule-card',
    label: 'workpiece card needing a status',
    scenario: 'statuses-none',
    steps: [{ selector: '[data-iterative-action="hammer"]', scroll: true }],
    expectSelector: card('hammer', 'needs'),
  }),
];

/**
 * The circumstance banner, ledger bonus, next session and needs (issue 3090), each a
 * `circumstance-*` run state over the `workpiece` world, or the rest world `iterative` names.
 */
const BANNER = '[data-iterative-circumstance-state]';
const WELL = '.fab-well[data-iterative-circumstance]';
const toBanner = { selector: BANNER, scroll: true };
const circumstanceCase = ({ id, label, state, iterative = 'workpiece', ...rest }) =>
  supplyCase({
    id: id ? `circumstance-${id}` : 'circumstance',
    label,
    scenario: `circumstance-${state}`,
    iterative,
    ...rest,
  });
const CIRCUMSTANCE_CASES = [
  circumstanceCase({
    label: 'this session’s circumstance, then always another',
    state: 'working',
    steps: [toBanner],
    expectSelector:
      '.fab-well[data-iterative-circumstance="good"][data-iterative-circumstance-next="always"] .manager-chip.has-tint',
  }),
  circumstanceCase({
    id: 'follow',
    label: 'this session’s circumstance, then another on a roll',
    state: 'follow',
    steps: [toBanner],
    expectSelector: '[data-iterative-circumstance-next="rolled"]',
  }),
  circumstanceCase({
    id: 'rolled',
    label: 'this session’s circumstance, the next one rolled',
    state: 'rolled',
    steps: [toBanner],
    expectSelector: '[data-iterative-circumstance-next="roll"]',
  }),
  circumstanceCase({
    id: 'narrow',
    label: 'this session’s circumstance with a long authored name, stacked',
    state: 'narrow',
    steps: [toBanner],
    expectSelector: `${WELL} .manager-chip.has-tint`,
    expectContained: [
      { container: WELL, target: `${WELL} .manager-chip` },
      { container: WELL, target: `${WELL} p:nth-of-type(1)` },
      { container: WELL, target: `${WELL} p:nth-of-type(2)` },
    ],
    expectNoHorizontalOverflow: [WELL],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'journal', 'iterative', 'responsive'],
  }),
  circumstanceCase({
    id: 'ended',
    label: 'circumstance of a step that has ended',
    state: 'ended',
    steps: [toBanner],
    expectSelector: '.fab-well[data-iterative-circumstance-state="ended"]',
  }),
  circumstanceCase({
    id: 'resting',
    label: 'circumstance of a resting step',
    state: 'resting',
    iterative: 'resting',
    steps: [toBanner],
    expectSelector: '.fab-well[data-iterative-circumstance-state="resting"]',
  }),
  circumstanceCase({
    id: 'due',
    label: 'circumstance once the rest is over',
    state: 'due',
    iterative: 'restDue',
    steps: [toBanner],
    expectSelector: '[data-iterative-circumstance-state="due"]',
  }),
  circumstanceCase({
    id: 'ledger',
    label: 'result ledger stating the circumstance’s bonus',
    state: 'ledger',
    steps: [press('hammer'), { selector: notice('result', 'check-passed'), scroll: true }],
    expectSelector:
      '[data-iterative-notice="result"] [data-iterative-ledger] [data-iterative-ledger-bonus]',
  }),
  circumstanceCase({
    id: 'penalty',
    label: 'result ledger stating the circumstance’s penalty',
    state: 'penalty',
    steps: [press('hammer'), { selector: notice('result', 'check-passed'), scroll: true }],
    expectSelector: '[data-iterative-ledger] [data-iterative-ledger-bonus="-2"]',
  }),
  circumstanceCase({
    id: 'next-notice',
    label: 'result naming the next session’s circumstance',
    state: 'ledger',
    steps: [press('hammer'), { selector: notice('result', 'check-passed'), scroll: true }],
    expectSelector: '[data-iterative-notice="result"][data-iterative-next-circumstance="normal"]',
  }),
  circumstanceCase({
    id: 'table',
    label: 'sessions naming each one’s circumstance',
    state: 'ledger',
    steps: [press('hammer'), { selector: SESSIONS, scroll: true }],
    expectSelector: `${SESSIONS} [data-iterative-session-circumstance="good"]`,
  }),
  circumstanceCase({
    id: 'needs',
    label: 'card needing a circumstance',
    state: 'needs',
    steps: [{ selector: '[data-iterative-action="planish"]', scroll: true }],
    expectSelector: card('planish', 'needs'),
  }),
];

/**
 * The prerequisite note and refusal, a step start's contributions and an Action Adjustment's
 * ledger note (issue 3088, D-10), each its own run state over the `workpiece` world.
 */
const STARTED_PART = '[data-iterative-started-with] [data-start-part="heat"]';
const REQUIREMENT_CASES = [
  supplyCase({
    id: 'prerequisite-card',
    label: 'card needing a character prerequisite',
    scenario: 'prerequisite-card',
    iterative: 'workpiece',
    steps: [{ selector: '[data-iterative-action="planish"]', scroll: true }],
    expectSelector: card('planish', 'prerequisite'),
  }),
  supplyCase({
    id: 'prerequisite-refused',
    label: 'press refused for a character prerequisite',
    scenario: 'refusal-prerequisite-unmet',
    iterative: 'workpiece',
    steps: [press('hammer'), { selector: notice('refusal', 'prerequisite-unmet'), scroll: true }],
    expectSelector: '[data-iterative-reason="prerequisite-unmet"]',
  }),
  supplyCase({
    id: 'start-rules',
    label: 'started with, naming what the consumed bar added',
    scenario: 'start-rules',
    iterative: 'workpiece',
    expectSelector: STARTED_PART,
  }),
  supplyCase({
    id: 'step-started-rules',
    label: 'next step started, naming what the consumed bar added',
    scenario: 'step-started-rules',
    iterative: 'workpiece',
    steps: [BEGIN],
    expectSelector: '[data-iterative-notice="started"] [data-start-part="heat"]',
  }),
  supplyCase({
    id: 'modifier-ledger',
    label: 'result ledger naming the Modifier applied',
    scenario: 'adjusted',
    iterative: 'workpiece',
    steps: [press('stoke'), { selector: notice('result', 'no-check'), scroll: true }],
    expectSelector: '[data-iterative-notice="result"] [data-iterative-ledger-adjusted="heat"]',
  }),
];

export const CASES = Object.freeze([
  workpieceCase({
    id: 'player-journal-iterative-list',
    label: 'Player Journal — iterative workpieces in the list',
    query: workpiece('list'),
    steps: [],
    expectSelector: '[data-run-id="iw-run-boundary"] [data-run-attention="stepDone"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-history',
    label: 'Player Journal — iterative records in the finished list',
    query: workpiece('history'),
    steps: [openRecord('iw-run-failed')],
    expectSelector: '[data-history-run-id="iw-run-failed"] [data-history-outcome="failed"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-resume',
    label: 'Player Journal — workpiece picked up again',
    query: workpiece('resume'),
    steps: [],
    expectSelector: notice('resume', 'success'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-idle',
    label: 'Player Journal — workpiece idle with progress',
    query: workpiece('idle'),
    steps: [
      { selector: '[data-run-id="iw-run-spear"]' },
      { selector: '[data-run-id="iw-run-longsword"]' },
    ],
    expectSelector: '[data-workpiece] [data-iterative-idle]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-fresh',
    label: 'Player Journal — workpiece fresh, no sessions',
    query: workpiece('fresh'),
    steps: [{ selector: '[data-iterative-sessions][data-iterative-rows="0"]', scroll: true }],
    expectSelector: '[data-iterative-sessions][data-iterative-rows="0"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-cards',
    label: 'Player Journal — workpiece action cards',
    reaches: 'window',
    smokeLabels: ['player-journal-iterative-cards'],
    query: workpiece('cards'),
    steps: [{ selector: card('planish', 'cost'), scroll: true }],
    expectSelector: card('planish', 'cost'),
    expectCenterHit: '[data-iterative-action="hammer"] button',
  }),
  // The documentation's twin of the window case above: the same state, as a frame the docs may show.
  workpieceCase({
    id: 'player-journal-iterative-cards-docs',
    label: 'Player Journal — workpiece action cards (documentation frame)',
    query: workpiece('cards'),
    steps: [{ selector: card('planish', 'cost'), scroll: true }],
    expectSelector: `[data-workpiece] ${card('planish', 'cost')}`,
    expectCenterHit: '[data-iterative-action="hammer"] button',
  }),
  workpieceCase({
    id: 'player-journal-iterative-no-action',
    label: 'Player Journal — workpiece with no action to take',
    query: workpiece('no-action'),
    steps: [{ selector: '[data-workpiece][data-iterative-enabled="0"]', scroll: true }],
    expectSelector: '[data-workpiece][data-iterative-enabled="0"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-result',
    label: 'Player Journal — workpiece result after a failed check',
    query: workpiece('result'),
    steps: [press('hammer'), { selector: notice('result', 'check-failed'), scroll: true }],
    expectSelector: notice('result', 'check-failed'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-result-nocheck',
    label: 'Player Journal — workpiece result with no check',
    query: workpiece('result-nocheck'),
    steps: [press('stoke'), { selector: notice('result', 'no-check'), scroll: true }],
    expectSelector: notice('result', 'no-check'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-busy',
    label: 'Player Journal — workpiece saving a press',
    query: workpiece('busy'),
    steps: [press('hammer')],
    expectSelector: notice('busy', 'success'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-busy-card',
    label: 'Player Journal — workpiece pressed card saving',
    query: workpiece('busy'),
    steps: [
      press('hammer'),
      {
        selector: '[data-iterative-action="hammer"][data-iterative-card-state="busy"]',
        scroll: true,
      },
    ],
    expectSelector: '[data-iterative-action="hammer"][data-iterative-card-state="busy"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-unanswered',
    label: 'Player Journal — workpiece press with no answer yet',
    query: workpiece('unanswered'),
    steps: [press('hammer'), { selector: notice('unanswered', 'command-timeout'), scroll: true }],
    expectSelector: notice('unanswered', 'command-timeout'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-stale',
    label: 'Player Journal — workpiece stale press',
    query: workpiece('stale'),
    steps: [press('hammer'), { selector: notice('stale', 'stale-run'), scroll: true }],
    expectSelector: notice('stale', 'stale-run'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-error',
    label: 'Player Journal — workpiece check that cannot roll',
    query: workpiece('error'),
    steps: [press('hammer'), { selector: notice('check', 'roll-unavailable'), scroll: true }],
    expectSelector: notice('check', 'roll-unavailable'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-thrown',
    label: 'Player Journal — workpiece press that threw',
    query: workpiece('throw'),
    steps: [press('hammer'), { selector: notice('unanswered', 'thrown'), scroll: true }],
    expectSelector: notice('unanswered', 'thrown'),
    allowedConsoleErrors: [/Fabricate \| Error taking an Iterative Attempt/],
  }),
  workpieceCase({
    id: 'player-journal-iterative-refusal-cost',
    label: 'Player Journal — workpiece refused for a cost',
    query: workpiece('refusal-cost-unaffordable'),
    steps: [press('hammer'), { selector: notice('refusal', 'cost-unaffordable'), scroll: true }],
    expectSelector: notice('refusal', 'cost-unaffordable'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-refusal-requirement',
    label: 'Player Journal — workpiece refused for a requirement',
    query: workpiece('refusal-action-unavailable'),
    steps: [press('hammer'), { selector: notice('refusal', 'action-unavailable'), scroll: true }],
    expectSelector: notice('refusal', 'action-unavailable'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-refusal-untracked',
    label: 'Player Journal — workpiece refused for an untracked counter',
    query: workpiece('refusal-unknown-counter'),
    steps: [press('hammer'), { selector: notice('refusal', 'unknown-counter'), scroll: true }],
    expectSelector: notice('refusal', 'unknown-counter'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-step-done',
    label: 'Player Journal — workpiece step done, start the next',
    query: workpiece('step-done'),
    steps: [press('hammer'), { selector: "[data-iterative-notice='verdict']", scroll: true }],
    expectSelector: notice('verdict', 'success'),
    expectCenterHit: '[data-run-action="begin"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-starting',
    label: 'Player Journal — workpiece starting the next step',
    query: workpiece('starting'),
    steps: [BEGIN],
    expectSelector: '[data-run-action="begin"][aria-busy="true"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-begin-refused',
    label: 'Player Journal — workpiece start refused',
    query: workpiece('begin-stale'),
    steps: [BEGIN],
    expectSelector: '[data-journal-command-error]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-step-started',
    label: 'Player Journal — workpiece next step started',
    query: workpiece('step-started'),
    steps: [BEGIN],
    expectSelector: notice('started', 'success'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-routes',
    label: 'Player Journal — workpiece routed results',
    query: workpiece('routes'),
    steps: [],
    expectSelector:
      '[data-iterative-step-card="1"][data-iterative-step-view="live"] [data-outcome-reached]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-finished',
    label: 'Player Journal — workpiece finished, its verdict and yield',
    query: workpiece('finished'),
    steps: [press('fitHilt'), { selector: '[data-journal-verdict]', scroll: true }],
    expectSelector: '[data-journal-verdict] [data-list-row]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-failed',
    label: 'Player Journal — workpiece failed with a set',
    query: workpiece('failed'),
    steps: [press('hammer'), { selector: '[data-journal-verdict]', scroll: true }],
    expectSelector: '[data-journal-verdict="failed"] [data-list-row]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-failed-nothing',
    label: 'Player Journal — workpiece failed, nothing produced',
    query: workpiece('failed-nothing'),
    steps: [press('hammer'), { selector: '[data-journal-verdict]', scroll: true }],
    expectSelector: '[data-journal-verdict]:not(:has([data-list-row]))',
  }),
  workpieceCase({
    id: 'player-journal-iterative-record',
    label: 'Player Journal — workpiece record reopened',
    query: workpiece('record'),
    steps: [openRecord('iw-run-made')],
    expectSelector: '[data-iterative-record] [data-iterative-sessions]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-cancel',
    label: 'Player Journal — workpiece cancel, multi-step without refunds',
    query: workpiece('cancel'),
    steps: [ARM_CANCEL],
    expectSelector: '[data-workpiece][data-iterative-refund="off"] [data-run-cancel-decision]',
    expectCenterHit: '[data-run-action="cancel-keep"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-cancel-single-refund',
    label: 'Player Journal — workpiece cancel, single step with refunds',
    query: workpiece('cancel-single-refund'),
    steps: [ARM_CANCEL],
    expectSelector: '[data-workpiece][data-iterative-refund="on"] [data-run-cancel-decision]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-single',
    label: 'Player Journal — workpiece single step',
    query: workpiece('single'),
    steps: [],
    expectSelector: '[data-workpiece][data-iterative-steps="1"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-past-step',
    label: 'Player Journal — workpiece viewing a past step',
    query: workpiece('past-step'),
    steps: [
      { selector: '[data-stage-nav-index="0"]' },
      { selector: '[data-iterative-step-card="0"][data-iterative-step-view="past"]', scroll: true },
    ],
    expectSelector: '[data-iterative-step-card="0"][data-iterative-step-view="past"]',
    expectCenterHit: '[data-stage-nav-index="1"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-future-step',
    label: 'Player Journal — workpiece viewing a future step',
    query: workpiece('future-step'),
    steps: [
      { selector: '[data-stage-nav-index="1"]' },
      {
        selector: '[data-iterative-step-card="1"][data-iterative-step-view="future"]',
        scroll: true,
      },
    ],
    expectSelector: '[data-iterative-step-card="1"][data-iterative-step-view="future"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-waiting',
    label: 'Player Journal — workpiece timed step waiting',
    query: workpiece('waiting'),
    steps: [{ selector: card('hammer', 'waiting'), scroll: true }],
    expectSelector: card('hammer', 'waiting'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-authority',
    label: 'Player Journal — workpiece whose run authority is unavailable',
    query: workpiece('authority'),
    steps: [{ selector: '[data-journal-action-blocker]', scroll: true }],
    expectSelector: '[data-journal-action-blocker]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-unsupported',
    label: 'Player Journal — workpiece from an unsupported version',
    query: workpiece('unsupported'),
    steps: [],
    expectSelector: '[data-journal-unsupported]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-gm',
    label: 'Player Journal — workpiece seen by the GM',
    query: workpiece('gm', { viewer: 'gm' }),
    steps: [],
    expectSelector: '[data-workpiece][data-iterative-viewer="gm"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-redacted',
    label: 'Player Journal — workpiece redacted, checked privately',
    query: workpiece('redacted'),
    steps: [],
    expectSelector: '[data-workpiece][data-iterative-redacted="true"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-sessions',
    label: 'Player Journal — workpiece paged sessions',
    query: workpiece('sessions'),
    steps: [{ selector: '[data-iterative-sessions][data-iterative-rows="8"]', scroll: true }],
    expectSelector: '[data-iterative-sessions][data-iterative-rows="8"]',
    expectCenterHit: '[data-iterative-sessions] [data-pagination-next]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials',
    label: 'Player Journal — workpiece materials, a chip and a choice',
    query: workpiece('cards', { iterative: 'materials' }),
    steps: [toSecondRow],
    expectSelector: `${STOKE} ${FUEL} [data-choice-id="coal"][aria-checked="true"]`,
    expectCenterHit: `${FUEL} [data-choice-id="charcoal"]`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-one-short',
    label: 'Player Journal — workpiece material with one option short',
    query: workpiece('cards', { iterative: 'materialsOneShort' }),
    steps: [toSecondRow],
    expectSelector: `${FUEL}:has([data-choice-id="charcoal"][aria-checked="true"]) [data-choice-id="coal"]:disabled`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-picked',
    label: 'Player Journal — workpiece material picked by the player',
    query: workpiece('cards', { iterative: 'materials' }),
    steps: [toSecondRow, { selector: `${FUEL} [data-choice-id="charcoal"]` }],
    expectSelector: `${FUEL} [data-choice-id="charcoal"][aria-checked="true"]`,
    // The group's centre falls between its two options, where a click must open nothing.
    expectCenterHit: `${FUEL} [role="radiogroup"]`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-short',
    label: 'Player Journal — workpiece material no option covers',
    query: workpiece('cards', { iterative: 'materialsShort' }),
    steps: [toSecondRow],
    expectSelector: `${card('stoke', 'materials')}[data-iterative-card-state="disabled"] ${FUEL}:not(:has([aria-checked="true"]))`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-chip-short',
    label: 'Player Journal — workpiece one-option material short',
    query: workpiece('cards', { iterative: 'materialsShort' }),
    steps: [toSecondRow],
    expectSelector: `${NORMALISE} [data-iterative-material="bed"].is-danger`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-unavailable',
    label: 'Player Journal — workpiece material the system lacks',
    query: workpiece('cards', { iterative: 'materialsGone' }),
    steps: [toSecondRow],
    expectSelector: `${card('stoke', 'setup')}[data-iterative-card-state="disabled"]`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-used',
    label: 'Player Journal — workpiece result, what it used up',
    query: workpiece('result-nocheck', { iterative: 'materials' }),
    steps: [press('stoke'), { selector: notice('result', 'no-check'), scroll: true }],
    expectSelector: `${notice('result', 'no-check')} [data-iterative-ledger-used]`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-refused',
    label: 'Player Journal — workpiece refused for a material under the claim',
    query: workpiece('refusal-material-short', { iterative: 'materials' }),
    steps: [press('stoke'), { selector: notice('refusal', 'material-short'), scroll: true }],
    expectSelector: notice('refusal', 'material-short'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-busy',
    label: 'Player Journal — workpiece material choice while saving',
    query: workpiece('busy', { iterative: 'materials' }),
    steps: [press('stoke'), toSecondRow],
    expectSelector: `${STOKE}[data-iterative-card-state="busy"] ${FUEL} [role="radio"]:disabled`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-narrow',
    label: 'Player Journal — workpiece material choice, stacked',
    query: workpiece('cards', { iterative: 'materials' }),
    steps: [toSecondRow],
    expectSelector: `${STOKE} ${FUEL}:has([data-choice-id="coal"][aria-checked="true"]) [data-choice-id="charcoal"]`,
    expectNoHorizontalOverflow: [`${STOKE} .fabricate-list-row-aside`],
    position: { width: 1024, height: 860 },
    kinds: ['player', 'journal', 'iterative', 'responsive'],
  }),
  workpieceCase({
    id: 'player-journal-iterative-narrow',
    label: 'Player Journal — workpiece stacked',
    query: workpiece('narrow'),
    steps: [{ selector: '[data-iterative-step-card]', scroll: true }],
    expectSelector: '[data-workpiece]',
    // The stacked detail sits under the list, so the frame scrolls to the workpiece itself.
    position: { width: 1024, height: 860 },
    kinds: ['player', 'journal', 'iterative', 'responsive'],
    expectLayout: responsiveLayout('.journal-view-container', '.journal-view-grid'),
  }),
  ...SUPPLY_CASES,
  ...REST_CASES,
  ...STATUS_CASES,
  ...CIRCUMSTANCE_CASES,
  ...REQUIREMENT_CASES,
  // Issue 3087: a workpiece begun with the check off reads no check on its card, notice and sessions.
  workpieceCase({
    id: 'player-journal-iterative-check-off-card',
    label: 'Player Journal — workpiece card with the check off',
    query: workpiece('check-off'),
    steps: [{ selector: card('hammer', 'none'), scroll: true }],
    expectSelector: card('hammer', 'none'),
  }),
  workpieceCase({
    id: 'player-journal-iterative-check-off-notice',
    label: 'Player Journal — workpiece result landed with the check off',
    query: workpiece('check-off'),
    steps: [press('hammer'), { selector: checkOffNotice, scroll: true }],
    expectSelector: checkOffNotice,
  }),
  workpieceCase({
    id: 'player-journal-iterative-check-off-sessions',
    label: 'Player Journal — workpiece sessions with a landed attempt',
    query: workpiece('check-off-landed'),
    steps: [{ selector: '[data-iterative-session-check="none"]', scroll: true }],
    expectSelector: '[data-iterative-session-check="none"]',
  }),
]);
