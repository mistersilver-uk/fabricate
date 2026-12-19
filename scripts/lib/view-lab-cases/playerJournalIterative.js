/**
 * The player Journal's iterative workpieces, on the lab's `workpiece` Ironworks: the
 * list, every state of the Workpiece view a player can reach, and the history a closed one leaves.
 */

import { JOURNAL_SOURCES } from './caseConstants.js';
import { playerCase, responsiveLayout } from './caseFactories.js';

/**
 * The world every frame here renders: Ironworks as `workpiece`, or a material state over it
 * through `extra.iterative`, in one of the `iterative-*` run states.
 */
export const workpiece = (state, extra = {}) => ({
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

export const notice = (kind, reason) =>
  `[data-iterative-notice="${kind}"][data-iterative-reason="${reason}"]`;
export const checkOffNotice = '[data-iterative-notice="result"][data-iterative-result="no-check"]';
export const card = (action, note) =>
  `[data-iterative-action="${action}"][data-iterative-card-note="${note}"]`;
export const press = (action) => ({ selector: `[data-iterative-action="${action}"] button` });
export const BEGIN = { selector: '[data-run-action="begin"]' };
const ARM_CANCEL = { selector: '[data-run-action="cancel-arm"]' };
const openRecord = (runId) => ({ selector: `[data-history-run-id="${runId}"]` });
const FUEL = '[data-iterative-material-choice="fuel"]';
const STOKE = '[data-iterative-action="stoke"]';
const NORMALISE = '[data-iterative-action="normalise"]';
// The second row of cards, so the stoke card's whole picker stands in the frame above it.
const toSecondRow = { selector: NORMALISE, scroll: true };
// The inputs a step waiting to start takes, drawn in a stage card above the progress.
const START_INPUTS = '[data-iterative-start-inputs]';
const START_TOOLS = `${START_INPUTS} [data-stage-io="tools"]`;
// The Choose one band whose stock the player picks: the frame taken, and the stock beside it.
const CHOICE_FRAME = '[data-journal-stage-band] [data-choice-band-frame]';
const START_CHOICE = `${START_INPUTS} ${CHOICE_FRAME}[aria-checked="true"]`;
const OTHER_STOCK = `${START_INPUTS} ${CHOICE_FRAME}[aria-checked="false"]`;
/**
 * The posted craft card's sections, as the crafting chat cases name them. The card draws Created,
 * then Consumed, then Tools used, so two sections each listing two entries, one after the other
 * below the one-row Created, are the summed inputs and the two distinct Tools.
 */
const CHAT_SECTION = '.fabricate-craft-chat .fabricate-craft-chat__section';
const TWO_ENTRIES = '.fabricate-craft-chat__grid > li + li';
/** The card's presenter, and the run card's receipt the card reads a run's inputs from. */
const RUN_CARD_SOURCES = [
  /^src\/ui\/presenters\/CraftingChatCard\.js$/,
  /^src\/systems\/iterative\/iterativeRunCard\.js$/,
];
/** The held chip an any-one-of alternative takes; the stage card is a broad signal already. */
const STAGE_TOOL_SOURCES = [/^src\/ui\/svelte\/util\/toolAlternativeChip\.js$/];

/** One Workpiece frame, `beyond` unless it names the one state the smoke's player reaches. */
export const workpieceCase = (entry) =>
  playerCase({
    reaches: 'beyond',
    smokeLabels: [],
    expectTab: 'journal',
    kinds: ['player', 'journal', 'iterative'],
    sourceMatches: [JOURNAL_SOURCES, ...WORKPIECE_SOURCES],
    ...entry,
  });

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
    id: 'player-journal-iterative-circumstance-other-window',
    label: 'Player Journal — workpiece action another window took, in its circumstance',
    query: workpiece('circumstance-stale'),
    steps: [press('hammer'), { selector: notice('stale', 'stale-run'), scroll: true }],
    expectSelector:
      '[data-iterative-sessions] [data-iterative-session-other-window] [data-iterative-session-circumstance="good"]',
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
  // A step waiting to start offers its stock choices beside the control that starts it.
  workpieceCase({
    id: 'player-journal-iterative-step-start-inputs',
    label: 'Player Journal — workpiece step waiting to start, choosing its stock',
    query: workpiece('start-inputs', { iterative: 'startChoice' }),
    steps: [],
    expectSelector: `${START_INPUTS}:not(:has([data-stage-io="tools"])):has(${CHOICE_FRAME}[aria-checked="true"]) ${CHOICE_FRAME}[aria-checked="false"]`,
    expectCenterHit: [OTHER_STOCK, '[data-run-action="begin"]'],
  }),
  workpieceCase({
    id: 'player-journal-iterative-step-start-inputs-tools',
    label: 'Player Journal — workpiece step waiting to start, with the Tool it needs',
    query: workpiece('start-inputs', { iterative: 'startChoiceTools' }),
    steps: [],
    expectSelector: `${START_INPUTS}:has(${CHOICE_FRAME}) [data-stage-io="tools"] [data-list-row]`,
    expectCenterHit: [START_CHOICE, '[data-run-action="begin"]'],
    sourceMatches: [JOURNAL_SOURCES, ...WORKPIECE_SOURCES, ...STAGE_TOOL_SOURCES],
  }),
  // The card the run's last step end posts: both steps' inputs summed by Item, each Tool once.
  workpieceCase({
    id: 'player-journal-iterative-chat-card-run-end',
    label: 'Player Journal — workpiece run ended, its card listing the whole run’s inputs',
    query: workpiece('run-card', { chatLog: '1' }),
    steps: [press('hammer')],
    expectSelector: `${CHAT_SECTION}:has(> ${TWO_ENTRIES}) ~ .fabricate-craft-chat__section > ${TWO_ENTRIES}`,
    expectVisible: '[data-view-lab-chat-log] .fabricate-craft-chat',
    sourceMatches: [JOURNAL_SOURCES, ...WORKPIECE_SOURCES, ...RUN_CARD_SOURCES],
  }),
  // Each Tool's chip says whether the character holds it, holds it broken, or lacks it.
  workpieceCase({
    id: 'player-journal-stage-tools-held',
    label: 'Player Journal — stage Tools held, needing repair, and unavailable',
    query: workpiece('start-inputs', { iterative: 'startTools' }),
    steps: [{ selector: START_TOOLS, scroll: true }],
    expectSelector:
      `${START_TOOLS}:has(.manager-chip.is-positive):has(.manager-chip.is-warning)` +
      ' .manager-chip.is-danger',
    sourceMatches: [JOURNAL_SOURCES, ...WORKPIECE_SOURCES, ...STAGE_TOOL_SOURCES],
  }),
  // An any-one-of pair under its caption, one alternative held and the other not.
  workpieceCase({
    id: 'player-journal-stage-tools-any-one-of',
    label: 'Player Journal — stage Tools, any one of two',
    query: workpiece('start-inputs', { iterative: 'startAnyOneOf' }),
    steps: [{ selector: START_TOOLS, scroll: true }],
    expectSelector: `${START_TOOLS} [data-stage-io-group]:has([data-list-row] + [data-list-row])`,
    sourceMatches: [JOURNAL_SOURCES, ...WORKPIECE_SOURCES, ...STAGE_TOOL_SOURCES],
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
    id: 'player-journal-iterative-header-long-system',
    label: 'Player Journal — workpiece header with a long system name',
    query: workpiece('cards', { iterative: 'longSystemName' }),
    steps: [],
    expectSelector: '[data-workpiece] [data-player-detail-header] .player-detail-header-meta',
    expectNoHorizontalOverflow: ['.player-detail-header-meta'],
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
    expectSelector: `${STOKE} ${FUEL}:not([aria-disabled="true"], :disabled)`,
    expectCenterHit: FUEL,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-open',
    label: 'Player Journal — workpiece material select, its options listed',
    query: workpiece('cards', { iterative: 'materials' }),
    steps: [toSecondRow, { selector: FUEL }],
    expectSelector: `${FUEL}[aria-expanded="true"]`,
    expectCenterHit: '[data-popover-option="charcoal"]',
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-one-short',
    label: 'Player Journal — workpiece material with one option short',
    query: workpiece('cards', { iterative: 'materialsOneShort' }),
    // One option left to pick, and the select still opens to list the other refused.
    steps: [toSecondRow, { selector: FUEL }],
    expectSelector: `[data-popover-option="charcoal"][aria-selected="true"]`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-picked',
    label: 'Player Journal — workpiece material picked by the player',
    query: workpiece('cards', { iterative: 'materials' }),
    steps: [toSecondRow, { selector: FUEL }, { selector: '[data-popover-option="charcoal"]' }],
    expectSelector: `${FUEL}[aria-expanded="false"]`,
    expectCenterHit: FUEL,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-short',
    label: 'Player Journal — workpiece material no option covers',
    query: workpiece('cards', { iterative: 'materialsShort' }),
    // No option is covered, and the select still opens so they can be browsed, each refused.
    steps: [toSecondRow, { selector: FUEL }],
    expectSelector: `[data-popover-option="coal"][aria-disabled="true"]`,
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
    expectSelector: `${STOKE}[data-iterative-card-state="busy"] ${FUEL}:not(:disabled)`,
  }),
  workpieceCase({
    id: 'player-journal-iterative-materials-narrow',
    label: 'Player Journal — workpiece material choice, stacked',
    query: workpiece('cards', { iterative: 'materials' }),
    steps: [toSecondRow],
    expectSelector: `${STOKE} ${FUEL}`,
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
]);
