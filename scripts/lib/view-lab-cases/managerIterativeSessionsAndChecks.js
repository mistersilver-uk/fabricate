/** The iterative library's Sessions screen, validation tab, Checks editor and Check, Circumstances, Adjustments and prerequisites cards. */

import { chooseSelectOption } from './caseFactories.js';
import { ITERATIVE_SOURCES, editorCase, iterativeCase } from './managerIterative.js';

const VALIDATION_STEPS = ['System Overview', { selector: '#system-tab-validation' }];

const SESSIONS_STEPS = ['Crafting', { selector: '#manager-crafting-nav-sessions' }];
const SUPPLY_ROW = (id) => `[data-iterative-supply-row="${id}"]`;
const stepUp = (id) => ({ selector: `${SUPPLY_ROW(id)} [data-stepper-increment]` });
const searchFor = (term) => ({ selector: '[data-iterative-supply-search]', fill: term });
const SAVE = { selector: '[data-iterative-supply-save]' };
const CIRCUMSTANCE = (id) => `[data-iterative-circumstance-row="${id}"]`;
const BONUS_STEPPER = `${CIRCUMSTANCE('good')} [data-iterative-circumstance-field="bonus"] [data-stepper-increment]`;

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
      suffix: '-rules-narrow',
      label: 'a circumstance follower on a roll at 880px',
      state: 'circumstancesRolledFollower',
      width: 880,
      steps: [{ selector: CIRCUMSTANCE('good'), scroll: true }],
      expectSelector: `${CIRCUMSTANCE('good')} [data-iterative-circumstance-field="bonus"]`,
      expectCenterHit: BONUS_STEPPER,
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
      expectCenterHit: `${STATUS('veneration')} [data-iterative-status-body] [data-stepper-increment]`,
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
      label: 'a status, always open',
      steps: [{ selector: STATUS('roaring'), scroll: true }],
      expectSelector: `${STATUS('roaring')} [data-iterative-status-stacks]`,
    }),
    rules({
      suffix: '-status-duplicate',
      label: 'a status name another holds',
      state: 'sessionRulesInvalid',
      steps: [{ selector: STATUS('roaringAgain'), scroll: true }],
      expectSelector: `${STATUS('roaringAgain')} [data-iterative-name-error="duplicate"]`,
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
      expectSelector: `${CIRCUMSTANCE('good')} [data-iterative-circumstance-follow="rolled"]`,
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
  /^src\/ui\/svelte\/apps\/manager\/systemValidationGroups\.js$/,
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
  // Crafting › Validation: the same report, reached through the rail and scrolled in its own route.
  iterativeCase({
    id: 'manager-iterative-validation',
    label: 'Manager — Iterative Crafting Validation, blocking issues',
    state: 'invalid',
    steps: ['Crafting', { selector: '#manager-crafting-nav-validation' }],
    expectView: 'iterative-validation',
    // The report's action group, under a rail that badges Validation with its blocking issues.
    expectSelector:
      '[data-manager-view="iterative-validation"]:has([data-crafting-nav-issues="validation"]) [data-system-overview] [data-system-overview-group="action"]',
    expectCenterHit:
      '[data-overview-issue="iterativeUnknownCounter"] [data-overview-link="action"]',
    expectScrollable: '.manager-system-validation',
    // Short enough that the six-issue report overflows its route.
    position: { width: 1280, height: 600 },
    sourceMatches: [
      ...OVERVIEW_SOURCES,
      /^src\/ui\/svelte\/apps\/manager\/crafting\/craftingNav\.js$/,
      // Its header, trail and absent buttons are the shell's header units.
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
    ],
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
