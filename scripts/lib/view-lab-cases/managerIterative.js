/**
 * The iterative library: its rail entries, the Counters and Actions screens and the Crafting Action
 * editor, on the lab's `lab-ironworks` system (issue 3009).
 */

import { chooseSelectOption, managerCase } from './caseFactories.js';

/** The one claim every case in this file makes: the whole `iterative/` directory. */
const ITERATIVE_SOURCES =
  /^src\/ui\/(?:svelte\/apps\/manager\/iterative\/|model\/iterative(?:LibraryNames|RecipeIssues)\.js$)/;

const COUNTERS_STEPS = ['Crafting', { selector: '#manager-crafting-nav-counters' }];
const ACTIONS_STEPS = ['Crafting', { selector: '#manager-crafting-nav-actions' }];
const FILTER = (key) => ({ selector: `[data-iterative-filter="${key}"]` });

/** One iterative frame: `Ironworks` in `state`, reached through the rail, claimed by the directory. */
function iterativeCase({ state = 'populated', width = 1280, ...entry }) {
  return managerCase({
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    position: { width, height: 900 },
    kinds: ['manager', 'iterative'],
    sourceMatches: [ITERATIVE_SOURCES],
    ...entry,
    query: { system: 'lab-ironworks', iterative: state, ...entry.query },
  });
}

const openCounter = (id) => ({
  selector: `[data-iterative-counter="${id}"] [data-sortable-disclosure]`,
});
const openBody = (id) =>
  `[data-iterative-counter="${id}"] .fabricate-sortable-list-body:not([hidden])`;

const openAction = (id) => [
  ...ACTIONS_STEPS,
  { selector: `[data-iterative-action="${id}"] .fabricate-list-row-open` },
];
const openEffect = (id) => ({
  selector: `[data-iterative-effect="${id}"] [data-sortable-disclosure]`,
});

/** One Crafting Action editor frame: `Ironworks` in `state`, with action `id` open from the browser. */
const editorCase = ({ state, open = 'strike', steps = [], ...entry }) =>
  iterativeCase({
    ...(state && { state }),
    steps: [...openAction(open), ...steps],
    expectView: 'iterative-action-edit',
    ...entry,
  });

const MATERIAL = (id) => `[data-iterative-section="costs"] [data-iterative-material="${id}"]`;
const toMaterial = (id) => ({ selector: MATERIAL(id), scroll: true });

const KINDLE = '[data-iterative-effect="kindle"]';

/** The action editor's status effects, Active status rule and free-action note (issue 3089). */
function statusEffectCases() {
  const status = ({ suffix, label, steps, expectSelector, ...entry }) =>
    editorCase({
      id: `manager-iterative-action-edit-${suffix}`,
      label: `Manager — Iterative action editor, ${label}`,
      state: 'sessionRules',
      open: 'stoke',
      steps,
      expectSelector,
      ...entry,
    });
  return [
    status({
      suffix: 'status-apply',
      label: 'a status effect applying',
      steps: [
        openEffect('kindle'),
        { selector: `${KINDLE} [data-iterative-effect-status-op]`, scroll: true },
      ],
      expectSelector: `${KINDLE} [data-iterative-effect-status-op="apply"].is-active`,
    }),
    status({
      suffix: 'status-remove',
      label: 'a status effect removing',
      steps: [
        openEffect('kindle'),
        { selector: `${KINDLE} [data-iterative-effect-status-op="remove"]`, scroll: true },
        { selector: `${KINDLE} [data-iterative-effect-status-op="remove"]` },
      ],
      expectSelector: `${KINDLE} [data-iterative-effect-status-op="remove"].is-active`,
    }),
    status({
      suffix: 'status-missing',
      label: 'a status effect naming a deleted status',
      state: 'sessionRulesInvalid',
      steps: [
        openEffect('kindle'),
        { selector: `${KINDLE} [data-iterative-effect-status]`, scroll: true },
      ],
      expectSelector: `${KINDLE} [data-iterative-effect-status][aria-invalid="true"]`,
    }),
    status({
      suffix: 'status-rule',
      label: 'an Active status availability rule',
      open: 'hammer',
      steps: [{ selector: '[data-counter-rule-statuses]', scroll: true }],
      expectSelector: '[data-counter-rule-statuses]',
    }),
    status({
      suffix: 'free-note',
      label: 'the free-action note',
      open: 'fitHilt',
      steps: [{ selector: '[data-iterative-session-note="off"]', scroll: true }],
      expectSelector: '[data-iterative-session-note="off"]',
    }),
  ];
}

/** The Costs card's Materials in the editor, and their chips and faults in the Actions browser. */
function materialCases() {
  const editor = (suffix, label, entry) =>
    editorCase({
      id: `manager-iterative-action-edit-materials${suffix}`,
      label: `Manager — Iterative action editor, ${label}`,
      ...entry,
    });
  return [
    editor('', 'materials, a choice group', {
      state: 'materials',
      open: 'stoke',
      steps: [toMaterial('fuel')],
      expectSelector: `${MATERIAL('fuel')} [data-recipe-any-one-of]`,
      expectCenterHit: `${MATERIAL('fuel')} [data-recipe-add="alternative"]`,
    }),
    editor('-single', 'materials, one option', {
      state: 'materials',
      open: 'normalise',
      steps: [toMaterial('bed')],
      expectSelector: `${MATERIAL('bed')}:not(:has([data-recipe-any-one-of]))`,
      expectCenterHit: `${MATERIAL('bed')} .manager-recipe-or-trigger`,
    }),
    editor('-none', 'no materials', {
      state: 'materials',
      open: 'hammer',
      steps: [{ selector: '[data-iterative-materials-empty]', scroll: true }],
      expectSelector: '[data-iterative-section="costs"] [data-iterative-materials-empty]',
    }),
    editor('-kinds', 'material adder offering component and currency', {
      state: 'materialsCurrency',
      open: 'stoke',
      steps: [
        { selector: '[data-recipe-add="material"]', scroll: true },
        { selector: '[data-recipe-add="material"]' },
      ],
      expectSelector:
        '[data-iterative-section="costs"] [data-recipe-add="material"][aria-expanded="true"]',
      expectCenterHit: ['[data-recipe-add="material"]', '[data-recipe-add="material-currency"]'],
    }),
    editor('-currency', 'material with a currency option', {
      state: 'materialsCurrency',
      open: 'normalise',
      steps: [toMaterial('bed')],
      expectSelector: '[data-iterative-material="bed"] [data-recipe-option-currency]',
    }),
    editor('-fault', 'material naming a missing component', {
      state: 'materialsFault',
      open: 'normalise',
      steps: [toMaterial('bed')],
      expectSelector: `[data-iterative-blocking-notice] ~ ${MATERIAL('bed')}:has([data-recipe-option-missing="iw-gone"]) [data-issue-code="iterativeUnknownMaterial"]`,
    }),
    editor('-currency-off', 'material paid in currency while it is off', {
      state: 'materialsCurrencyOff',
      open: 'normalise',
      steps: [toMaterial('bed')],
      expectSelector:
        '[data-iterative-material="bed"] [data-issue-code="iterativeMaterialCurrencyOff"]',
    }),
    iterativeCase({
      id: 'manager-iterative-actions-materials',
      label: 'Manager — Iterative Actions, material chips',
      state: 'materials',
      steps: ACTIONS_STEPS,
      expectView: 'iterative-actions',
      expectSelector: '[data-iterative-action="stoke"] [data-iterative-action-materials]',
    }),
    iterativeCase({
      id: 'manager-iterative-actions-materials-fault',
      label: 'Manager — Iterative Actions, a material fault blocks the row',
      state: 'materialsFault',
      steps: ACTIONS_STEPS,
      expectView: 'iterative-actions',
      expectSelector: '[data-iterative-action="normalise"][data-iterative-action-blocking]',
    }),
    // The bulk remove note counting the actions whose materials name Charcoal: stoke and normalise.
    iterativeCase({
      id: 'manager-iterative-components-bulk-delete-materials',
      label: 'Manager — Components bulk delete, actions keeping a material',
      state: 'materials',
      steps: [
        { selector: '#manager-nav-component-rules' },
        { selector: 'label:has(input[data-component-select="iw-charcoal"])' },
        { selector: '[data-component-bulk-remove]', scroll: true },
      ],
      expectView: 'components',
      expectSelector:
        '.fabricate-manager [data-component-bulk-remove-note="proceed"][data-component-bulk-remove-actions="2"]',
      sourceMatches: [
        ITERATIVE_SOURCES,
        /^src\/ui\/svelte\/apps\/manager\/components\/(ComponentBulkEditPanel\.svelte|componentDeleteImpactCopy\.js)$/,
      ],
    }),
  ];
}

const VALIDATION_STEPS = ['System Overview', { selector: '#system-tab-validation' }];

const SESSIONS_STEPS = ['Crafting', { selector: '#manager-crafting-nav-sessions' }];
const SUPPLY_ROW = (id) => `[data-iterative-supply-row="${id}"]`;
const stepUp = (id) => ({ selector: `${SUPPLY_ROW(id)} [data-stepper-increment]` });
const searchFor = (term) => ({ selector: '[data-iterative-supply-search]', fill: term });
const SAVE = { selector: '[data-iterative-supply-save]' };

/** One Sessions screen frame (issue 3081): Ironworks in `state`, reached through the rail. */
const sessionsCase = ({ suffix, label, state = 'sessions', steps = [], ...entry }) =>
  iterativeCase({
    id: `manager-iterative-sessions${suffix}`,
    label: `Manager — Iterative Sessions, ${label}`,
    state,
    steps: [...SESSIONS_STEPS, ...steps],
    expectView: 'iterative-sessions',
    ...entry,
  });

/** The Sessions screen's states: each source, the bank, the table's draft, search, pages and Saves. */
function sessionsCases() {
  const modes = [
    ['none', 'sessionsNone', 'No limit'],
    ['time', 'sessionsTime', 'Game time'],
    ['gm', 'sessionsGm', 'GM grants'],
    ['both', 'sessions', 'Both'],
  ].map(([mode, state, label]) =>
    sessionsCase({
      suffix: `-${mode}`,
      label: `source ${label}`,
      state,
      expectSelector: `[data-iterative-supply-mode="${mode}"].is-active`,
    })
  );
  return [
    iterativeCase({
      id: 'manager-iterative-rail-sessions',
      label: 'Manager — Iterative rail with Sessions',
      state: 'sessions',
      steps: ['Crafting'],
      expectView: 'recipes',
      expectSelector: '#manager-crafting-nav-sessions',
      expectCenterHit: '#manager-crafting-nav-sessions',
    }),
    ...modes,
    sessionsCase({
      suffix: '-uncapped',
      label: 'bank with no limit',
      state: 'sessionsTime',
      steps: [{ selector: '[data-iterative-supply-bank="none"]' }],
      expectSelector: '[data-iterative-supply-bank-limit] :disabled',
    }),
    sessionsCase({
      suffix: '-dirty',
      label: 'a changed row',
      steps: [stepUp('lab-actor-brenna')],
      expectSelector: `${SUPPLY_ROW('lab-actor-brenna')}.is-tone-info[data-dirty] [data-iterative-supply-undo]:not(:disabled)`,
      expectCenterHit: `${SUPPLY_ROW('lab-actor-brenna')} [data-iterative-supply-undo]`,
    }),
    sessionsCase({
      suffix: '-narrow',
      label: 'a changed row at 880px',
      width: 880,
      steps: [
        stepUp('lab-actor-brenna'),
        { selector: '[data-iterative-supply-start]', scroll: true },
      ],
      expectSelector: `${SUPPLY_ROW('lab-actor-brenna')}.is-tone-info[data-dirty]`,
      expectCenterHit: [SAVE.selector, '[data-iterative-supply-start] [data-stepper-increment]'],
    }),
    sessionsCase({
      suffix: '-add-all',
      label: '+1 to the searched rows',
      steps: [searchFor('Ash')],
      expectSelector: '[data-iterative-supply-add-all][data-count="2"]',
      expectCenterHit: '[data-iterative-supply-add-all]',
    }),
    sessionsCase({
      suffix: '-filtered-empty',
      label: 'a search that matches nothing',
      steps: [searchFor('zz')],
      expectSelector: '[data-iterative-supply-empty="search"]',
    }),
    sessionsCase({
      suffix: '-paged',
      label: 'the second page',
      steps: [{ selector: '[data-iterative-supply-table] [data-pagination-next]' }],
      expectSelector: `[data-iterative-supply-table]:has([data-pagination-page]:has-text("Page 2 of 2")) ${SUPPLY_ROW('lab-actor-vosk')}`,
    }),
    sessionsCase({
      suffix: '-no-characters',
      label: 'no player characters',
      state: 'sessionsNoCharacters',
      expectSelector:
        '[data-iterative-supply-empty="roster"]:not(:has([data-iterative-supply-search]))',
    }),
    sessionsCase({
      suffix: '-saving',
      label: 'a Save in flight',
      steps: [searchFor('Vosk'), stepUp('lab-actor-vosk'), SAVE],
      expectSelector: '[data-iterative-supply-save][aria-busy="true"]:has-text("Saving…")',
    }),
    sessionsCase({
      suffix: '-save-failed',
      label: 'a row the Save refused',
      steps: [
        stepUp('lab-actor-idrin'),
        SAVE,
        { selector: '[data-iterative-supply-failed]', scroll: true },
      ],
      expectSelector: `[data-iterative-supply-failed="actor-not-found"] ~ [data-iterative-supply-table] ${SUPPLY_ROW('lab-actor-idrin')}.is-tone-danger[data-dirty]`,
      expectCenterHit: '[data-iterative-supply-failed] [data-notice-action]',
    }),
    sessionsCase({
      suffix: '-not-active-gm',
      label: 'a Save refused for want of the active GM',
      steps: [searchFor('Wren'), stepUp('lab-actor-wren'), SAVE],
      expectSelector: '[data-iterative-supply-failed="active-gm-required"]',
    }),
    sessionsCase({
      suffix: '-invalid',
      label: 'a policy kept as authored',
      state: 'sessionsInvalid',
      expectSelector:
        '[data-iterative-blocking-notice][data-issue-code="iterativeSessionSupplyInvalid"]',
      expectCenterHit: '[data-iterative-blocking-notice] [data-notice-action]',
    }),
    iterativeCase({
      id: 'manager-iterative-validation-sessions',
      label: 'Manager — System edit validation tab, the Sessions group',
      state: 'sessionsInvalid',
      steps: VALIDATION_STEPS,
      expectView: 'system-edit',
      expectSelector:
        '[data-system-overview-group="sessions"] [data-overview-issue="iterativeSessionSupplyInvalid"]',
      sourceMatches: OVERVIEW_SOURCES,
    }),
  ];
}

const EVERY_SESSION = (id) => `[data-iterative-every-session="${id}"]`;
const STATUS = (id) => `[data-iterative-status="${id}"]`;

/** The Every session and Statuses cards (issue 3089), over the status library in `labWorkpieceStatuses.js`. */
function sessionRulesCases() {
  const rules = ({ suffix, label, state = 'sessionRules', ...entry }) =>
    sessionsCase({
      suffix,
      label,
      state,
      ...entry,
    });
  return [
    rules({
      suffix: '-every-session',
      label: 'Every session, populated',
      expectSelector: `${EVERY_SESSION('strain')} [data-counter-rule="0"]`,
      steps: [{ selector: `${EVERY_SESSION('strain')} [data-counter-rule="0"]`, scroll: true }],
    }),
    rules({
      suffix: '-every-session-empty',
      label: 'Every session, empty',
      state: 'sessionRulesEmpty',
      expectSelector: '[data-iterative-every-session-empty]',
      steps: [{ selector: '[data-iterative-add-every-session]', scroll: true }],
    }),
    rules({
      suffix: '-every-session-invalid',
      label: 'Every session, a malformed amount',
      state: 'sessionRulesInvalid',
      expectSelector: `${EVERY_SESSION('cool')} [aria-invalid="true"]`,
      steps: [{ selector: `${EVERY_SESSION('cool')} [aria-invalid="true"]`, scroll: true }],
    }),
    rules({
      suffix: '-statuses',
      label: 'Statuses, populated',
      expectSelector: `${STATUS('veneration')} [data-iterative-status-usage]`,
      steps: [{ selector: STATUS('veneration'), scroll: true }],
    }),
    rules({
      suffix: '-statuses-empty',
      label: 'Statuses, empty',
      state: 'sessionRulesEmpty',
      expectSelector: '[data-iterative-status-list-empty]',
      steps: [{ selector: '[data-iterative-add-status]', scroll: true }],
    }),
    rules({
      suffix: '-status-open',
      label: 'a status open',
      steps: [{ selector: `${STATUS('roaring')} [data-sortable-disclosure]` }],
      expectSelector: `${STATUS('roaring')} .fabricate-sortable-list-body:not([hidden]) [data-iterative-status-stacks]`,
    }),
    rules({
      suffix: '-status-duplicate',
      label: 'a status name another holds',
      state: 'sessionRulesInvalid',
      steps: [{ selector: `${STATUS('roaringAgain')} [data-sortable-disclosure]` }],
      expectSelector: `${STATUS('roaringAgain')} .fabricate-sortable-list-body:not([hidden]) [data-iterative-name-error="duplicate"]`,
    }),
    iterativeCase({
      id: 'manager-iterative-rail-sessions-count',
      label: 'Manager — Iterative rail, the Sessions count',
      state: 'sessionRules',
      steps: ['Crafting'],
      expectView: 'recipes',
      expectSelector: '[id="manager-crafting-nav-sessions"] .manager-nav-count:text-is("6")',
    }),
    iterativeCase({
      id: 'manager-system-edit-validation-statuses',
      label: 'Manager — System edit validation tab, the Statuses group',
      state: 'sessionRulesInvalid',
      steps: VALIDATION_STEPS,
      expectView: 'system-edit',
      expectSelector:
        '[data-system-overview-group="statusesAdjustmentsAndValues"] [data-overview-issue="iterativeStatusNameInvalid"]',
      sourceMatches: OVERVIEW_SOURCES,
    }),
  ];
}

const CIRCUMSTANCE = (id) => `[data-iterative-circumstance-row="${id}"]`;
const CIRCUMSTANCES_CARD = { selector: '[data-iterative-circumstances]', scroll: true };

/** The Circumstances card (issue 3090), over the Ironworks states in `labIterativeCircumstances.js`. */
function circumstancesCases() {
  const card = ({ suffix, label, state = 'circumstancesOn', steps = [], ...entry }) =>
    sessionsCase({
      suffix: `-circumstances${suffix}`,
      label: `Circumstances, ${label}`,
      state,
      steps: [CIRCUMSTANCES_CARD, ...steps],
      ...entry,
    });
  return [
    card({
      suffix: '',
      label: 'on',
      expectSelector: `[data-iterative-circumstances][data-enabled] ${CIRCUMSTANCE('good')}`,
    }),
    card({
      suffix: '-off',
      label: 'off',
      state: 'circumstancesOff',
      expectSelector: '[data-iterative-circumstances]:not([data-enabled]) .manager-empty.is-inline',
    }),
    card({
      suffix: '-empty',
      label: 'on with none',
      state: 'circumstancesEmpty',
      expectSelector:
        '[data-iterative-circumstances][data-enabled] [data-issue-code="iterativeCircumstancesEmpty"]',
    }),
    card({
      suffix: '-start-missing',
      label: 'no first session',
      state: 'circumstancesStartMissing',
      expectSelector:
        '[data-iterative-circumstances] [data-issue-code="iterativeCircumstanceStartMissing"]',
    }),
    card({
      suffix: '-follower',
      label: 'a follower on a roll',
      state: 'circumstancesRolledFollower',
      steps: [{ selector: `${CIRCUMSTANCE('good')} [data-sortable-disclosure]` }],
      expectSelector: `${CIRCUMSTANCE('good')} .fabricate-sortable-list-body:not([hidden]) [data-iterative-circumstance-follow="rolled"]`,
    }),
    card({
      suffix: '-tint',
      label: 'the colour popover open',
      steps: [{ selector: `${CIRCUMSTANCE('good')} .manager-color-picker-trigger` }],
      expectSelector: `${CIRCUMSTANCE('good')} .manager-color-picker-trigger[aria-expanded="true"]`,
    }),
    card({
      suffix: '-invalid',
      label: 'kept as authored',
      state: 'circumstancesInvalid',
      expectSelector:
        '[data-iterative-circumstances] [data-iterative-blocking-notice][data-issue-code="iterativeCircumstancesInvalid"]',
    }),
    card({
      suffix: '-delete',
      label: 'deleting a circumstance in use',
      steps: [{ selector: '[data-iterative-circumstance-delete="normal"]' }],
      query: { dialog: 'open' },
      expectSelector: '.application.dialog [data-iterative-delete-uses="circumstance"]',
    }),
    editorCase({
      id: 'manager-iterative-action-edit-rule-circumstance',
      label: 'Manager — Iterative action editor, a Circumstance availability rule',
      state: 'circumstancesRule',
      steps: [{ selector: '[data-iterative-availability] [data-counter-rule]', scroll: true }],
      expectSelector:
        '[data-iterative-availability] [data-counter-rule] [data-counter-rule-circumstances]',
    }),
    iterativeCase({
      id: 'manager-iterative-rail-sessions-count-circumstances',
      label: 'Manager — Iterative rail, the Sessions count with circumstances on',
      state: 'circumstancesOn',
      steps: ['Crafting'],
      expectView: 'recipes',
      // Three circumstances and Ironworks' one Action Adjustment.
      expectSelector: '[id="manager-crafting-nav-sessions"] .manager-nav-count:text-is("4")',
    }),
    iterativeCase({
      id: 'manager-system-edit-validation-circumstances',
      label: 'Manager — System edit validation tab, the circumstance codes',
      state: 'circumstancesFaults',
      steps: VALIDATION_STEPS,
      expectView: 'system-edit',
      expectSelector:
        '[data-system-overview-group="sessions"] [data-overview-issue="iterativeCircumstanceRangesOverlap"]',
      sourceMatches: OVERVIEW_SOURCES,
    }),
  ];
}

const OVERVIEW_SOURCES = [
  ITERATIVE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/SystemOverviewView\.svelte$/,
];

const CHECK_CARD = '[data-iterative-section="check"]';
const DIFFICULTY_PICK = `${CHECK_CARD} [data-iterative-difficulty-select]`;
const TO_CHECK_CARD = { selector: CHECK_CARD, scroll: true };

/** One Action editor frame on the Check card (issue 3087): `open` in check `state`, scrolled to it. */
const difficultyCase = ({
  suffix,
  label,
  state = 'checkTiered',
  open = 'strike',
  steps = [],
  ...entry
}) =>
  editorCase({
    id: `manager-iterative-difficulty-${suffix}`,
    label: `Manager — Iterative action editor, difficulty, ${label}`,
    state,
    open,
    steps: [TO_CHECK_CARD, ...steps],
    ...entry,
  });

/** The Check card's difficulty field and the states that draw no control. */
function difficultyCases() {
  const field = (suffix, label, state, unit) =>
    difficultyCase({
      suffix,
      label,
      state,
      expectSelector: `${CHECK_CARD} [data-iterative-difficulty][data-iterative-difficulty-field="${unit}"]`,
    });
  return [
    difficultyCase({
      suffix: 'default',
      label: 'the default',
      expectSelector: '[data-iterative-difficulty="system"]',
      expectCenterHit: DIFFICULTY_PICK,
    }),
    difficultyCase({
      suffix: 'tier',
      label: 'a tier',
      open: 'stoke',
      expectSelector: '[data-iterative-difficulty="action"][data-iterative-difficulty-tier]',
    }),
    difficultyCase({
      suffix: 'custom',
      label: 'Custom',
      steps: chooseSelectOption(DIFFICULTY_PICK, '__custom'),
      expectSelector: 'input[data-iterative-difficulty-custom]:not(:disabled)',
      expectCenterHit: `${CHECK_CARD} [data-iterative-difficulty-pick] [data-stepper-increment]`,
    }),
    difficultyCase({
      suffix: 'outcomes',
      label: 'the outcomes at that difficulty',
      expectSelector:
        '[data-iterative-difficulty-outcomes][data-outcome-ladder] [data-outcome-tier]',
    }),
    difficultyCase({
      suffix: 'adjust',
      label: 'an adjustment example',
      state: 'checkAdjust',
      expectSelector: '[data-iterative-difficulty-example]',
    }),
    field('count', 'successes needed', 'checkCount', 'successes'),
    field('under', 'a Target', 'checkUnder', 'target'),
    difficultyCase({
      suffix: 'fixed',
      label: 'a fixed check draws no control',
      state: 'populated',
      expectSelector: `${CHECK_CARD}[data-iterative-difficulty-anchor="fixed"]`,
    }),
    difficultyCase({
      suffix: 'unusable',
      label: 'an unusable check draws no control',
      state: 'noCheck',
      expectSelector: `${CHECK_CARD}[data-iterative-difficulty-anchor="unusable"]`,
    }),
    difficultyCase({
      suffix: 'unknown',
      label: 'a tier the check lacks',
      state: 'checkUnknownTier',
      open: 'stoke',
      expectSelector: `${CHECK_CARD} [data-issue-code="iterativeUnknownDifficultyTier"]`,
    }),
    editorCase({
      id: 'manager-iterative-check-off',
      label: 'Manager — Iterative action editor, the check is off',
      state: 'checkOff',
      steps: [TO_CHECK_CARD],
      expectSelector: `${CHECK_CARD} [data-iterative-check-off-note]`,
      expectCenterHit: `${CHECK_CARD} [data-iterative-open-checks]`,
    }),
  ];
}

const MODIFIER = (id) => `[data-iterative-adjustment="${id}"]`;
const RECIPE_VALUE = (id) => `[data-iterative-recipe-value="${id}"]`;
const MODIFIERS_CARD = { selector: '[data-iterative-adjustments-card]', scroll: true };
const RECIPE_VALUES_CARD = { selector: '[data-iterative-recipe-values-card]', scroll: true };

/** The action editor's Character prerequisites (issue 3088), over `labIterativeRequirements.js`. */
function prerequisiteCases() {
  const CARD = '[data-iterative-action-prerequisites]';
  const card = ({ suffix, label, state, ...entry }) =>
    editorCase({
      id: `manager-iterative-action-prerequisite${suffix}`,
      label: `Manager — Iterative action editor, ${label}`,
      state,
      steps: [{ selector: CARD, scroll: true }],
      ...entry,
    });
  return [
    card({
      suffix: 's',
      label: 'character prerequisites chosen',
      state: 'actionPrerequisites',
      expectSelector: `${CARD} .fabricate-set-picker:has([data-set-picker-token="lab-guild-crafter"])`,
      expectCenterHit: `${CARD} [data-iterative-prerequisites-add]`,
    }),
    card({
      suffix: 's-empty',
      label: 'no character prerequisite chosen',
      state: 'actionPrerequisitesEmpty',
      expectSelector: `${CARD}:has(.fabricate-set-picker) [data-iterative-prerequisites-empty]`,
    }),
    card({
      suffix: 's-none',
      label: 'no character prerequisites in the world',
      state: 'actionPrerequisitesNone',
      expectSelector: `${CARD} [data-iterative-prerequisites-manage]`,
      expectCenterHit: `${CARD} [data-iterative-prerequisites-manage]`,
    }),
    card({
      suffix: '-unknown',
      label: 'a character prerequisite no longer in the world',
      state: 'actionPrerequisiteUnknown',
      expectSelector: '[data-iterative-prerequisite-missing] .fab-notice.is-danger',
      expectCenterHit: '[data-iterative-prerequisite-missing] .fab-notice-button',
    }),
    card({
      suffix: '-only-unknown',
      label: 'only a character prerequisite no longer in the world',
      state: 'actionPrerequisiteOnlyUnknown',
      expectSelector: `${CARD}:not(:has([data-iterative-prerequisites-empty])) [data-iterative-prerequisite-missing]`,
    }),
    card({
      suffix: 's-open',
      label: 'the character prerequisite picker open',
      state: 'actionPrerequisitesEmpty',
      steps: [
        { selector: CARD, scroll: true },
        { selector: `${CARD} [data-iterative-prerequisites-add]` },
      ],
      // The panel is portaled to the manager root.
      expectSelector:
        '.fabricate-set-picker-popover [data-popover-option="lab-guild-crafter"] .fabricate-set-picker-option-meta',
      expectCenterHit: '.fabricate-set-picker-popover [data-popover-option="lab-guild-crafter"]',
    }),
  ];
}

/** The Adjustments and Recipe values cards (issue 3088), over the Ironworks states in `labIterativeModifiers.js`. */
function modifiersCases() {
  const card = ({ id, label, state = 'modifiers', steps = [], ...entry }) =>
    iterativeCase({
      id: `manager-iterative-${id}`,
      label: `Manager — Iterative Sessions, ${label}`,
      state,
      steps: [...SESSIONS_STEPS, ...steps],
      expectView: 'iterative-sessions',
      ...entry,
    });
  return [
    card({
      id: 'modifiers',
      label: 'Adjustments, populated',
      steps: [MODIFIERS_CARD],
      expectSelector: `${MODIFIER('forgeBonus')} [data-rule-sentence]`,
    }),
    card({
      id: 'modifiers-empty',
      label: 'Adjustments, empty',
      state: 'modifiersEmpty',
      steps: [MODIFIERS_CARD],
      expectSelector: '[data-iterative-adjustments-empty]',
    }),
    card({
      id: 'modifier-from',
      label: 'an Action Adjustment’s actions picker open',
      steps: [
        { selector: `${MODIFIER('steadyHands')} [data-iterative-adjustment-from]`, scroll: true },
        { selector: `${MODIFIER('steadyHands')} [data-iterative-adjustment-from]` },
      ],
      expectSelector: '[data-popover-group="categories"]',
    }),
    card({
      id: 'modifier-from-folded',
      label: 'an Action Adjustment’s actions picker open over a category stored in another case',
      state: 'modifierFromFolded',
      steps: [
        { selector: `${MODIFIER('steadyHands')} [data-iterative-adjustment-from]`, scroll: true },
        { selector: `${MODIFIER('steadyHands')} [data-iterative-adjustment-from]` },
      ],
      expectSelector: '[data-popover-option="category:Fire"][aria-selected="true"]',
    }),
    card({
      id: 'modifier-invalid',
      label: 'an Action Adjustment amount that does not parse',
      state: 'modifierInvalid',
      steps: [MODIFIERS_CARD],
      expectSelector: `${MODIFIER('forgeBonus')} .manager-iterative-fault`,
    }),
    card({
      id: 'modifier-always',
      label: 'an Action Adjustment with no While rule',
      steps: [
        { selector: `${MODIFIER('steadyHands')} [data-iterative-adjustment-always]`, scroll: true },
      ],
      expectSelector: `${MODIFIER('steadyHands')} [data-iterative-adjustment-always]`,
    }),
    card({
      id: 'modifier-matches-nothing',
      label: 'an Action Adjustment that matches nothing',
      state: 'modifierMatchesNothing',
      steps: [MODIFIERS_CARD],
      expectSelector: `${MODIFIER('slagTithe')} [data-issue-code="iterativeAdjustmentMatchesNothing"]`,
    }),
    card({
      id: 'recipe-values',
      label: 'Recipe values, populated',
      state: 'recipeValues',
      steps: [RECIPE_VALUES_CARD],
      expectSelector: `${RECIPE_VALUE('quality')} [data-iterative-recipe-value-token]`,
    }),
    card({
      id: 'recipe-values-empty',
      label: 'Recipe values, empty',
      state: 'modifiersEmpty',
      steps: [RECIPE_VALUES_CARD],
      expectSelector: '[data-iterative-recipe-values-empty]',
    }),
    card({
      id: 'recipe-value-invalid',
      label: 'a recipe value with no name',
      state: 'recipeValueInvalid',
      steps: [RECIPE_VALUES_CARD],
      expectSelector: `${RECIPE_VALUE('quality')} .manager-iterative-fault`,
    }),
    card({
      id: 'recipe-value-delete',
      label: 'deleting a recipe value in use',
      state: 'recipeValues',
      steps: [
        { selector: '[data-iterative-recipe-value-remove="quality"]', scroll: true },
        { selector: '[data-iterative-recipe-value-remove="quality"]' },
      ],
      query: { dialog: 'open' },
      expectSelector: '.application.dialog [data-iterative-delete-uses="recipeValue"]',
    }),
    iterativeCase({
      id: 'manager-iterative-rail-sessions-count-modifiers',
      label: 'Manager — Iterative rail, the Sessions count with Adjustments and recipe values',
      state: 'modifiers',
      steps: ['Crafting'],
      expectView: 'recipes',
      // Two Action Adjustments; the two recipe values do not count.
      expectSelector: '[id="manager-crafting-nav-sessions"] .manager-nav-count:text-is("2")',
    }),
    iterativeCase({
      id: 'manager-iterative-validation-modifiers',
      label: 'Manager — System edit validation tab, an unreadable Action Adjustment',
      state: 'modifierInvalid',
      steps: VALIDATION_STEPS,
      expectView: 'system-edit',
      expectSelector:
        '[data-system-overview-group="statusesAdjustmentsAndValues"] [data-overview-issue="iterativeInvalidAdjustment"]',
      sourceMatches: OVERVIEW_SOURCES,
    }),
  ];
}

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-iterative-rail',
    label: 'Manager — Iterative Crafting rail',
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-ironworks', iterative: 'populated' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-counters' }],
    expectView: 'iterative-counters',
    // The route root wearing its own view token, which no other iterative case satisfies.
    expectSelector: '[data-iterative-route][data-iterative-view="iterative-counters"]',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'iterative'],
    sourceMatches: [
      ITERATIVE_SOURCES,
      /^src\/ui\/svelte\/apps\/manager\/crafting\/craftingNav\.js$/,
    ],
  }),
  iterativeCase({
    id: 'manager-iterative-counters',
    label: 'Manager — Iterative Counters',
    reaches: 'window',
    smokeLabels: ['manager-iterative-counters'],
    steps: COUNTERS_STEPS,
    expectView: 'iterative-counters',
    expectSelector: '[data-iterative-counters] [data-iterative-counter-list]',
    expectCenterHit: '[data-iterative-counter="heat"] [data-sortable-move="down"]',
  }),
  iterativeCase({
    id: 'manager-iterative-counters-searched',
    label: 'Manager — Iterative Counters searched',
    steps: [
      ...COUNTERS_STEPS,
      { selector: '[data-iterative-counters] .fabricate-search input', fill: 'he' },
    ],
    expectView: 'iterative-counters',
    // The one row left, with neither a grip nor a rocker to reorder it by.
    expectSelector:
      '[data-iterative-counter-list]:not(:has([data-sortable-grip])) [data-iterative-counter="heat"]',
    expectCenterHit: '[data-iterative-counter="heat"] [data-iterative-counter-delete]',
  }),
  iterativeCase({
    id: 'manager-iterative-counter-limit-none',
    label: 'Manager — Iterative Counter, No limit',
    steps: [...COUNTERS_STEPS, openCounter('slag')],
    expectView: 'iterative-counters',
    expectSelector: openBody('slag'),
  }),
  iterativeCase({
    id: 'manager-iterative-counter-limit-per-recipe',
    label: 'Manager — Iterative Counter, Per recipe',
    steps: [...COUNTERS_STEPS, openCounter('heat')],
    expectView: 'iterative-counters',
    expectSelector: `${openBody('heat')} [data-iterative-counter-clear="min"]`,
    expectCenterHit: '[data-iterative-counter="heat"] [data-sortable-disclosure]',
  }),
  iterativeCase({
    id: 'manager-iterative-counter-limit-global',
    label: 'Manager — Iterative Counter, Global',
    steps: [...COUNTERS_STEPS, openCounter('temper')],
    expectView: 'iterative-counters',
    expectSelector: openBody('temper'),
  }),
  iterativeCase({
    id: 'manager-iterative-counters-empty',
    label: 'Manager — Iterative Counters empty',
    state: 'empty',
    steps: COUNTERS_STEPS,
    expectView: 'iterative-counters',
    expectSelector: '[data-iterative-counters-state="empty"] [data-iterative-add-counter]',
  }),
  iterativeCase({
    id: 'manager-iterative-counter-duplicate-name',
    label: 'Manager — Iterative Counter duplicate name',
    state: 'duplicate',
    steps: COUNTERS_STEPS,
    expectView: 'iterative-counters',
    expectSelector: '[data-iterative-counter] [data-iterative-duplicate-chip]',
  }),
  iterativeCase({
    id: 'manager-iterative-counter-bounds-inverted',
    label: 'Manager — Iterative Counter min above max',
    state: 'inverted',
    steps: [...COUNTERS_STEPS, openCounter('temper')],
    expectView: 'iterative-counters',
    expectSelector: '[data-iterative-bounds-error]',
  }),
  iterativeCase({
    id: 'manager-iterative-counter-delete-in-use',
    label: 'Manager — Iterative Counter delete in use',
    steps: [
      ...COUNTERS_STEPS,
      { selector: '[data-iterative-counter="heat"] [data-iterative-counter-delete]' },
    ],
    // `dialog: 'open'` leaves the confirmation standing: the dialog is the state.
    query: { dialog: 'open' },
    expectView: 'iterative-counters',
    expectSelector: '.application.dialog:has(ul li)',
  }),
  iterativeCase({
    id: 'manager-iterative-counters-filtered-empty',
    label: 'Manager — Iterative Counters filtered to nothing',
    steps: [
      ...COUNTERS_STEPS,
      { selector: '[data-iterative-counters] .fabricate-search input', fill: 'zzz' },
    ],
    expectView: 'iterative-counters',
    expectSelector: '[data-clear-filters="counters"]',
  }),
  iterativeCase({
    id: 'manager-iterative-counters-narrow',
    label: 'Manager — Iterative Counters at 880px',
    width: 880,
    steps: [...COUNTERS_STEPS, openCounter('heat')],
    expectView: 'iterative-counters',
    expectSelector: `[data-iterative-counter-list] ${openBody('heat')}`,
  }),
  iterativeCase({
    id: 'manager-iterative-library-unsupported',
    label: 'Manager — Iterative library newer than this build',
    state: 'newer',
    steps: COUNTERS_STEPS,
    expectView: 'iterative-counters',
    expectSelector: '[data-iterative-unsupported-notice]',
  }),
  iterativeCase({
    id: 'manager-iterative-actions',
    label: 'Manager — Iterative Actions list',
    reaches: 'window',
    smokeLabels: ['manager-iterative-actions'],
    steps: ACTIONS_STEPS,
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-arrangement="list"] [data-iterative-action="stoke"]',
    expectCenterHit: '[data-iterative-action="strike"] .fabricate-list-row-open',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-grid',
    label: 'Manager — Iterative Actions grid',
    steps: [...ACTIONS_STEPS, { selector: '[data-iterative-view-option="grid"]' }],
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-arrangement="grid"] [data-iterative-action="stoke"]',
    expectCenterHit: '[data-iterative-action="strike"] .fabricate-list-row-open',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-empty',
    label: 'Manager — Iterative Actions empty, no counters',
    state: 'empty',
    steps: ACTIONS_STEPS,
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-actions-empty="no-counters"]',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-empty-with-counters',
    label: 'Manager — Iterative Actions empty, with counters',
    state: 'noActions',
    steps: ACTIONS_STEPS,
    expectView: 'iterative-actions',
    expectSelector:
      '[data-iterative-actions-empty="no-actions"] [data-iterative-empty-new-action]:enabled',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-filtered',
    label: 'Manager — Iterative Actions filtered by check and category',
    steps: [
      ...ACTIONS_STEPS,
      FILTER('rollsCheck'),
      ...chooseSelectOption('[data-iterative-category]', 'Forging'),
    ],
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-action-list] > [data-iterative-action="strike"]:only-child',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-filtered-empty',
    label: 'Manager — Iterative Actions filtered to nothing',
    // Rolls the check and does not: no action is both, so the filters leave nothing.
    steps: [...ACTIONS_STEPS, FILTER('rollsCheck'), FILTER('noCheck')],
    expectView: 'iterative-actions',
    expectSelector: '[data-clear-filters="actions"]',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-has-issues',
    label: 'Manager — Iterative Actions with a blocking issue',
    state: 'invalid',
    steps: ACTIONS_STEPS,
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-action="smelt"] [data-iterative-blocking-chip]',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-paged',
    label: 'Manager — Iterative Actions, second page',
    state: 'paged',
    steps: [...ACTIONS_STEPS, { selector: '[data-iterative-actions] [data-pagination-next]' }],
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-action-list] > [data-iterative-action="drill10"]',
  }),
  iterativeCase({
    id: 'manager-iterative-actions-narrow',
    label: 'Manager — Iterative Actions at 880px',
    width: 880,
    steps: ACTIONS_STEPS,
    expectView: 'iterative-actions',
    expectSelector: '[data-iterative-action-list] > [data-iterative-action="quench"]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit',
    label: 'Manager — Iterative action editor, valid and ready',
    reaches: 'window',
    smokeLabels: ['manager-iterative-action-edit'],
    steps: [{ selector: '[data-iterative-open-checks]', scroll: true }],
    expectSelector: '[data-iterative-check-facts][data-iterative-check-direction="over"]',
    expectCenterHit: '[data-iterative-open-checks]',
  }),
  iterativeCase({
    id: 'manager-iterative-action-new',
    label: 'Manager — Iterative action editor, new draft',
    steps: [...ACTIONS_STEPS, { selector: '[data-iterative-new-action]' }],
    expectView: 'iterative-action-edit',
    expectSelector: '[data-iterative-action-dirty]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-unknown-counter',
    label: 'Manager — Iterative action editor, unknown counter',
    state: 'invalid',
    open: 'smelt',
    steps: [{ selector: '[data-iterative-cost] [data-issue-code]', scroll: true }],
    expectSelector: '[data-iterative-cost] [data-issue-code="iterativeUnknownCounter"]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-malformed-expression',
    label: 'Manager — Iterative action editor, malformed expression',
    state: 'invalid',
    open: 'refine',
    steps: [{ selector: '[data-iterative-cost] [data-issue-code]', scroll: true }],
    expectSelector: '[data-iterative-cost] [data-issue-code="iterativeInvalidExpression"]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-check-missing',
    label: 'Manager — Iterative action editor, check not set up',
    state: 'noCheck',
    steps: [{ selector: '[data-iterative-check-missing] [data-notice-action]', scroll: true }],
    expectSelector: '[data-iterative-check-missing] [data-notice-action]',
    expectCenterHit: '[data-iterative-check-missing] [data-notice-action]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-no-check',
    label: 'Manager — Iterative action editor, no check, check fact warned',
    state: 'noCheck',
    open: 'stoke',
    steps: [openEffect('warm'), { selector: '[data-iterative-effect-no-check]', scroll: true }],
    expectSelector: '[data-iterative-effect-no-check]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-check-count-under',
    label: 'Manager — Iterative action editor, check counts, under',
    state: 'countUnder',
    steps: [{ selector: '[data-iterative-check-facts]', scroll: true }],
    expectSelector:
      '[data-iterative-check-facts][data-iterative-check-product="count"][data-iterative-check-direction="under"]',
  }),
  ...statusEffectCases(),
  editorCase({
    id: 'manager-iterative-action-edit-no-effects',
    label: 'Manager — Iterative action editor, no effects',
    open: 'quench',
    steps: [{ selector: '[data-iterative-add-effect]', scroll: true }],
    expectSelector: '[data-iterative-effects-empty]',
    expectCenterHit: '[data-iterative-add-effect]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-effect-expanded',
    label: 'Manager — Iterative action editor, effect with a workpiece rule',
    steps: [
      openEffect('shape'),
      { selector: '[data-iterative-effect="shape"] [data-iterative-effect-rules]', scroll: true },
    ],
    expectSelector:
      '[data-iterative-effect="shape"] .fabricate-sortable-list-body:not([hidden]) [data-iterative-effect-rules] [data-counter-rule]',
    expectCenterHit:
      '[data-iterative-effect="shape"] [data-iterative-effect-rules] [data-rule-row-remove]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-effect-fault',
    label: 'Manager — Iterative action editor, collapsed effect with a fault',
    state: 'invalid',
    open: 'refine',
    steps: [{ selector: '[data-iterative-effect="burn"] [data-issue-code]', scroll: true }],
    expectSelector: '[data-iterative-effect="burn"] [data-issue-code="iterativeUnknownCounter"]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-free',
    label: 'Manager — Iterative action editor, free action',
    open: 'quench',
    expectSelector: '[data-iterative-uses-session][aria-pressed="false"]',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-icon-picker',
    label: 'Manager — Iterative action editor, icon picker open',
    steps: [{ selector: '[data-iterative-action-icon] .essence-icon-picker-trigger' }],
    expectSelector: '.fabricate-icon-picker-popover .essence-icon-picker-option',
    expectCenterHit: '.fabricate-icon-picker-popover .essence-icon-picker-option',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-category-create',
    label: 'Manager — Iterative action editor, category typed near an existing one',
    steps: [{ selector: '#iterative-action-new-category', fill: 'Forgin' }],
    expectSelector: '[data-iterative-action-categories] .manager-vocabulary-hint.is-warning',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-discard-confirm',
    label: 'Manager — Iterative action editor, discard prompt',
    steps: [
      { selector: '[data-iterative-action-label]', fill: 'Strike hard' },
      { selector: '[data-iterative-action-back]' },
    ],
    query: { dialog: 'open' },
    expectSelector: '.application.dialog',
  }),
  editorCase({
    id: 'manager-iterative-action-delete-in-use',
    label: 'Manager — Iterative action editor, delete an action in use',
    steps: [{ selector: '[data-iterative-action-delete]' }],
    query: { dialog: 'open' },
    expectSelector: '.application.dialog [data-iterative-delete-uses="action"]',
  }),
  // Issue 3010: the in-progress note, over two Tempered Blade workpieces that can take Strike.
  editorCase({
    id: 'manager-iterative-action-edit-in-progress',
    label: 'Manager — Iterative action editor, workpieces in progress',
    query: { iterativeRecipes: 'midRun' },
    expectSelector: '[data-iterative-editor] > [data-iterative-in-progress="2"]:first-child',
  }),
  editorCase({
    id: 'manager-iterative-action-edit-narrow',
    label: 'Manager — Iterative action editor, at 880px',
    width: 880,
    expectSelector: '[data-iterative-editor] [data-iterative-section="identity"]',
  }),
  // Issue 3070: Action Materials over the workpiece library (`labIterativeMaterials.js`).
  ...materialCases(),
  // Issue 3081: the Sessions screen over the workpiece library (`labIterativeSupply.js`).
  ...sessionsCases(),
  // Issue 3089: the Every session and Statuses cards (`labWorkpieceStatuses.js`).
  ...sessionRulesCases(),
  iterativeCase({
    id: 'manager-system-edit-validation-iterative-ready',
    label: 'Manager — System edit validation tab, iterative ready',
    state: 'ready',
    steps: VALIDATION_STEPS,
    expectView: 'system-edit',
    expectSelector: '[data-system-overview] [data-system-overview-empty]',
    sourceMatches: OVERVIEW_SOURCES,
  }),
  iterativeCase({
    id: 'manager-system-edit-validation-iterative',
    label: 'Manager — System edit validation tab, iterative groups',
    state: 'invalid',
    steps: VALIDATION_STEPS,
    expectView: 'system-edit',
    // The counter group, directly before the action group: the order the tab promises.
    expectSelector:
      '[data-system-overview-group="counter"] + [data-system-overview-group="action"] [data-overview-link="action"]',
    expectCenterHit:
      '[data-overview-issue="iterativeUnknownCounter"] [data-overview-link="action"]',
    sourceMatches: OVERVIEW_SOURCES,
  }),
  iterativeCase({
    id: 'manager-system-edit-validation-iterative-supply',
    label: 'Manager — System edit validation tab, session supply unreadable',
    state: 'supplyInvalid',
    steps: VALIDATION_STEPS,
    expectView: 'system-edit',
    expectSelector: '[data-system-overview] [data-overview-issue="iterativeSessionSupplyInvalid"]',
    sourceMatches: OVERVIEW_SOURCES,
  }),
  iterativeCase({
    id: 'manager-iterative-checks-crafting',
    label: 'Manager — Checks crafting, iterative',
    steps: ['Checks', { selector: '#manager-checks-nav-crafting' }],
    expectView: 'checks-crafting',
    // The mode callout the routed editor opens under, which names the iterative mode alone.
    expectSelector: '[data-checks-mode-callout="crafting:iterative"]',
    sourceMatches: [ITERATIVE_SOURCES, /^src\/ui\/svelte\/apps\/manager\/checks\//],
  }),
  ...difficultyCases(),
  // Issue 3090: the Circumstances card (`labIterativeCircumstances.js`).
  ...circumstancesCases(),
  // Issue 3088: the Adjustments and Recipe values cards (`labIterativeModifiers.js`).
  ...modifiersCases(),
  // Issue 3088: the action editor's Character prerequisites (`labIterativeRequirements.js`).
  ...prerequisiteCases(),
]);
