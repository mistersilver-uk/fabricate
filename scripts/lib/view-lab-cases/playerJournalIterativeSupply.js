/** The player Journal's iterative supply, rest, status, circumstance, prerequisite and check-off frames. */

import {
  BEGIN,
  card,
  checkOffNotice,
  notice,
  press,
  workpiece,
  workpieceCase,
} from './playerJournalIterative.js';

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
    'sessions not limited, so no supply chip',
    'supplyUnlimited',
    '[data-journal-list="active"]:not(:has([data-iterative-supply])) .journal-run-list'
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
  statusCase({
    id: 'status-rule-not-in-cards',
    label: 'workpiece cards needing statuses not active',
    scenario: 'statuses-not-in',
    steps: [{ selector: '[data-iterative-action="hammer"]', scroll: true }],
    expectSelector: `[data-workpiece]:has([data-iterative-status-chip="sealed"]) ${card('planish', 'needs')}`,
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
  // Issue 3212: each banner state beneath the statuses row, over a library with statuses.
  ...[
    ['', 'working', 'statuses', 'a worked step'],
    ['ended-', 'ended', 'statuses', 'a step that has ended'],
    ['resting-', 'resting', 'restingStatuses', 'a resting step'],
    ['due-', 'due', 'restingStatuses', 'a step whose rest is over'],
  ].map(([prefix, state, iterative, of]) =>
    circumstanceCase({
      id: `${prefix}statuses`,
      label: `circumstance of ${of}, beneath its statuses`,
      state,
      iterative,
      steps: [{ selector: STATUS_ROW, scroll: true }],
      expectSelector: `[data-iterative-step-card]:has(${STATUS_ROW} + .fab-well[data-iterative-circumstance-state="${state}"])`,
    })
  ),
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
