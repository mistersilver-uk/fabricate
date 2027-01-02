// ratchet-exempt(file-size): the cases of this registry stay beside their siblings; this round added the any-one-of Tools frame and the goal long-name frame
/**
 * System scope: the recipe editor tabs, its crafting-modifier states and the Access route.
 */

import {
  ACCESS_ROSTER_SEARCH_MISS_TERM,
  ANCHORED_POPOVER_SOURCES,
  CHECKS_ROUTE_MODEL_PATTERN,
  PROGRESSIVE_STAGE_LIST_MATCH,
  REQUIREMENT_SUGGESTION,
  STAGE_COMPLICATION_LIST_MATCH,
  TYPEAHEAD_COMBOBOX_SOURCE,
  VOCABULARY_USAGE_MATCH,
} from './caseConstants.js';
import { chooseSelectOption, managerCase } from './caseFactories.js';

/** The access rail's player and character rows. */
const RECIPE_ACCESS_ROSTER_MATCH = /^src\/ui\/model\/recipeAccessRoster\.js$/;

/** A component row's name field: the two other kinds that share the field mark themselves. */
const COMPONENT_NAME_FIELD =
  '.manager-recipe-option-name-field:not([data-recipe-option-essence]):not([data-recipe-option-currency])';

/** A recipe ingredient tag row's catalogue, opened over the herbalism system's vocabulary. */
const TAG_PICKER_STEPS = Object.freeze([
  'Crafting',
  { selector: '[data-recipe-edit="hb-r-tincture"]' },
  { selector: '#recipe-tab-ingredients' },
  { selector: '[data-recipe-option-tags]', scroll: true },
  { selector: '[data-recipe-option-tags] [data-recipe-add-tag]' },
]);

/** The tag picker over `ve`, which no tag in the vocabulary is named (`solvent`, `vessel`, `salve`). */
const NEW_TAG_STEPS = Object.freeze([
  ...TAG_PICKER_STEPS,
  { selector: '.fabricate-picker-popover .manager-travel-popover-search input', fill: 've' },
]);

/** The first ingredient set's first requirement, a bare row, so each control matches one element. */
const FIRST_INGREDIENT_ROW =
  '.manager-recipe-ingredient-set-groups > [data-recipe-group]:first-child [data-recipe-option]';

/** The `n`th flat result row of a result set, as a child and from the page. */
const RESULT_ROW_CHILD = (n) => `[data-recipe-result-item]:nth-child(${n})`;
const RESULT_ROW = (n) => `.manager-recipe-ingredient-set-groups > ${RESULT_ROW_CHILD(n)}`;
const RESULT_ROWS = '.manager-recipe-ingredient-set-groups > [data-recipe-result-item]';

/** A flat result list's row geometry: one line per row, and every remove and toggle in a column. */
const FLAT_RESULT_GEOMETRY = Object.freeze({
  containerSelector: '.manager-recipe-ingredient-set-groups',
  oneLineRows: RESULT_ROWS,
  alignedRight: `${RESULT_ROWS} .manager-recipe-option-remove`,
  alignedLeft: `${RESULT_ROWS} [role="radiogroup"]`,
});

/** Add a component result through the `Result` adder: the empty row it appends names it by search. */
const ADD_COMPONENT_RESULT = (row, name) => [
  { selector: '[data-recipe-add="result-item"]' },
  { selector: `${RESULT_ROW(row)} [data-recipe-option-search]`, fill: name },
  { selector: `${RESULT_ROW(row)} [data-recipe-option-search]`, press: 'Enter' },
];

/** The horseshoe's results with a currency and two knowledge rewards authored. */
const REWARD_RESULTS_STEPS = Object.freeze([
  'Crafting',
  { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
  { selector: '#recipe-tab-results' },
]);
const REWARD_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\//,
  /^src\/systems\/learnedKnowledgeObservability\.js$/,
]);
const BOUNTY_ROW = '[data-recipe-result-item]:has([data-recipe-reward-body])';

/** A result choice group's box, by its group id. */
const RESULT_GROUP = (id) => `[data-recipe-result-group="${id}"]`;
/** What only some cells draw: N, repeats and a member's range cell. */
const CELL_CONTROLS =
  '[data-recipe-group-count], [data-recipe-group-repeats], [data-recipe-range-cell]';
/** The `n`th member row of a result choice group, counted from 1. */
const GROUP_MEMBER = (id, n) =>
  `${RESULT_GROUP(id)} .manager-recipe-result-group-members > [data-recipe-result-member]:nth-child(${n})`;
/** Convert the `n`th flat row of the set matching `set` through its `or…`, adding `kind`. */
const CONVERT_ROW = (set, n, kind) => [
  { selector: `${set} ${RESULT_ROW(n)} .manager-recipe-or-trigger` },
  { selector: `.manager-recipe-or-menu [data-menu-item="alternative-${kind}"]` },
];
const GROUP_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\//,
]);

/** The two-slot editor's failed-check set: both reserved slots are `is-reserved`. */
const FAILURE_SET = '[data-recipe-set-role="failure"]';

/** A routed recipe's Results tab, with the lab world seeded into `state`. */
const ROUTED_RESULTS = (system, recipeId, state) => ({
  query: state ? { system, resultRowState: state } : { system },
  steps: [
    'Crafting',
    { selector: `[data-recipe-edit="${recipeId}"]` },
    { selector: '#recipe-tab-results' },
  ],
});
/** The two-slot editor's failure-results toggle, its policy callout and that callout's link. */
const FAILURE_TOGGLE_CARD = '[data-recipe-section="failure-results"]';
const FAILURE_TOGGLE = '[data-recipe-field="failureResults"]';
const FAILURE_POLICY = '[data-recipe-failure-results-policy]';
const FAILURE_CHECKS = '[data-recipe-failure-results-checks]';
/** `ROUTED_RESULTS`, then each selector: scrolled to if the toggle card or callout, else clicked. */
const FAILURE_RESULTS = (system, recipeId, state, ...steps) => {
  const base = ROUTED_RESULTS(system, recipeId, state);
  return { ...base, steps: [...base.steps, ...steps] };
};
/** A step that scrolls a selector into view, and one that clicks it. */
const SCROLL_TO = (selector) => ({ selector, scroll: true });
const CLICK = (selector) => ({ selector });
/** A result set's card in the editor, by its result set id. */
const RESULT_SET = (id) => `[data-recipe-result-set-id="${id}"]`;
const SET_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\//,
]);

/** Step mode's first option and the single-step Duration's chip and first stepper, as the pointer meets them. */
const STEP_MODE_OPTION = '[data-recipe-step-mode-option]';
const DURATION_HITS = Object.freeze([
  '[data-recipe-section="duration"] [data-recipe-duration-summary]',
  '[data-recipe-section="duration"] [data-recipe-duration-unit] [data-stepper-input]',
]);

/** A routed recipe's Overview scrolled to its routing card, the lab world seeded. */
const ROUTING_CARD = '[data-recipe-section="routing"]';
const ROUTING_OVERVIEW = (system, recipeId, state, lastRow = '') => ({
  query: state ? { system, resultRowState: state } : { system },
  steps: [
    'Crafting',
    { selector: `[data-recipe-edit="${recipeId}"]` },
    { selector: '#recipe-tab-overview' },
    { selector: ROUTING_CARD, scroll: true },
    // A tall card centres on its middle, so the row a case is named for is brought in after it.
    ...(lastRow
      ? [{ selector: `${ROUTING_CARD} [data-routing-overview-row="${lastRow}"]`, scroll: true }]
      : []),
  ],
});
/** One line per row, every select at one x, and the marker column at its 84px. */
const ROUTING_GEOMETRY = (scope = ROUTING_CARD) => ({
  containerSelector: `${scope} .fabricate-routing-overview-list`,
  oneLineRows: `${scope} .fabricate-routing-overview-row`,
  alignedLeft: `${scope} .fabricate-routing-overview-target`,
  minInlineSize: { selector: `${scope} .fabricate-routing-overview-markers`, pixels: 84 },
});
const ROUTING_HITS = Object.freeze([
  `${ROUTING_CARD} .fabricate-routing-overview-select .fabricate-select-trigger`,
  `${ROUTING_CARD} [data-recipe-routing-add="resultGroup"]`,
]);
/** A routing row by key, and the same row inside the card. */
const ROW = (key) => `[data-routing-overview-row="${key}"]`;
const ROUTING_ROW = (key) => `${ROUTING_CARD} ${ROW(key)}`;

/** A progressive stage list's row geometry, its name field held at the row's stated minimum. */
const STAGE_ROWS = '[data-recipe-result-row] [data-recipe-result-item]';
const STAGE_RESULT_GEOMETRY = Object.freeze({
  containerSelector: '[data-recipe-set]:has([data-recipe-result-row])',
  oneLineRows: STAGE_ROWS,
  alignedRight: '[data-recipe-result-row] [data-recipe-remove="result-item"]',
  minInlineSize: { selector: `${STAGE_ROWS} .manager-recipe-option-name-field`, pixels: 180 },
});

/** The Ironworks recipe editor: every case seeds its recipes and claims the editor. */
const ITERATIVE_RECIPE_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/iterative\/(?!preview\/)/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeOverviewTab\.svelte$/,
]);
const COUNTERS_CARD = '[data-recipe-section="iterative-counters"]';
const COUNTER_ROW = (key) => `${COUNTERS_CARD} [data-iterative-counter-row="${key}"]`;
const STEP_CARD = '[data-recipe-section="iterative-step"]';
const STEPS_CARD = '[data-recipe-section="steps"]';
const STEP_ROW = (id) => `${STEPS_CARD} [data-recipe-step-id="${id}"]`;
const STEP_END = (end) => `[data-iterative-step-end="${end}"]`;
const ACTION_BOX = (id) => `${STEP_CARD} label:has([data-iterative-step-action="${id}"])`;
/** A step's rest editor, under `scope`; its duration field's frames are its broad-signal override's. */
const REST = (scope) => `${scope} [data-iterative-step-rest]`;
/** A multi-step iterative recipe also claims the Steps card and the step list it draws. */
const ITERATIVE_STEPS_SOURCES = Object.freeze([
  ...ITERATIVE_RECIPE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/RecipeStepsCard\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeStepAccordion\.svelte$/,
]);
/** An iterative recipe's Results tab claims the tab and its result card too. */
const ITERATIVE_RESULTS_SOURCES = Object.freeze([
  ...ITERATIVE_RECIPE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeResultsTab\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeResultGroupCard\.svelte$/,
]);
/** An iterative recipe's Validation tab claims the tab and the readiness it reads. */
const ITERATIVE_VALIDATION_SOURCES = Object.freeze([
  ...ITERATIVE_RECIPE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeValidationTab\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/recipeReadiness\.js$/,
]);
const VALIDATION_STEPS_GROUP = '[data-recipe-tab="validation"] [data-validation-group="steps"]';
const VALIDATION_RESULTS_GROUP = '[data-recipe-tab="validation"] [data-validation-group="results"]';
const RESULTS_TAB = '[data-recipe-tab="results"]';
const RESULT_SET_ROW = (id) => `${RESULTS_TAB} [data-iterative-result-set="${id}"]`;
const OPEN_RESULTS = { selector: '#recipe-tab-results' };
const INGREDIENTS_TAB = '[data-recipe-tab="ingredients"]';
/** A step's ingredients section in the Ingredients tab's step list, relative to the tab. */
const INGREDIENTS_STEP = (id) =>
  `[data-recipe-step-id="${id}"] [data-recipe-section="step-${id}-ingredients"]`;
/** A Fixed Start cell's controls, which hold one line. */
const FIXED_START = `${COUNTERS_CARD} .fab-picker-row-amount-formula:not(:has([data-recipe-option-formula]))`;
const FIXED_START_GEOMETRY = Object.freeze({
  containerSelector: COUNTERS_CARD,
  oneLineRows: FIXED_START,
  alignedRight: `${COUNTERS_CARD} [data-iterative-counter-remove]`,
});

/** One Ironworks recipe Overview frame: `recipeId` open, scrolled to the Counters table. */
function iterativeRecipeCase({
  recipeId,
  recipes = 'authoring',
  width = 1280,
  steps = [],
  ...entry
}) {
  return managerCase({
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    position: { width, height: 900 },
    query: { system: 'lab-ironworks', iterative: 'populated', iterativeRecipes: recipes },
    steps: [
      'Crafting',
      { selector: `[data-recipe-edit="${recipeId}"]` },
      { selector: '#recipe-tab-overview' },
      { selector: COUNTERS_CARD, scroll: true },
      ...steps,
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: ITERATIVE_RECIPE_SOURCES,
    ...entry,
  });
}

/** One result's macro drop zone in an iterative result set. */
const MACRO_ZONE = (id) =>
  `[data-iterative-result-macro="${id}"][data-item-drop-zone="iterative-result-macro"]`;
const MACRO_UNLINK = (id) => `${MACRO_ZONE(id)} [data-iterative-result-macro-unlink]`;

/** Each set's Result macros, linked, empty, missing, on members, and while off. */
function resultMacroCases() {
  const results = (id, zone, entry) =>
    iterativeRecipeCase({
      recipeId: 'iw-r-sword',
      recipes: 'resultMacros',
      steps: [OPEN_RESULTS, SCROLL_TO(zone)],
      sourceMatches: ITERATIVE_RESULTS_SOURCES,
      id: `manager-recipe-edit-iterative-results-${id}`,
      ...entry,
    });
  const linked = MACRO_ZONE('iw-sword-g1-bar');
  return [
    results('macros-off', RESULT_SET_ROW('g1'), {
      label: 'Manager — Recipe edit iterative results, property macros off',
      recipes: 'resultMacrosOff',
      expectSelector: `${RESULTS_TAB} [data-iterative-result-set="g1"]:not(:has([data-iterative-result-macros]))`,
    }),
    results('macro-unlinked', MACRO_ZONE('iw-sword-g2-blade'), {
      label: 'Manager — Recipe edit iterative results, a result with no macro',
      expectSelector: `${MACRO_ZONE('iw-sword-g2-blade')}:not(.is-linked)`,
      expectCenterHit: MACRO_ZONE('iw-sword-g2-blade'),
    }),
    ...[
      { suffix: '', position: { width: 1280, height: 900 } },
      { suffix: '-narrow', position: { width: 1024, height: 640 } },
    ].map(({ suffix, position }) =>
      results(`macros${suffix}`, linked, {
        label: `Manager — Recipe edit iterative results, a linked result macro${suffix ? ' at 1024px' : ''}`,
        position,
        // The wide frame also proves the currency-only set's line; the narrow one, the zone alone.
        expectSelector: suffix
          ? `${RESULT_SET_ROW('g1')} ${linked}.is-linked`
          : `${RESULTS_TAB}:has([data-iterative-result-set="g3"] [data-iterative-result-macros-empty]) ` +
            `${linked}.is-linked`,
        expectCenterHit: [linked, MACRO_UNLINK('iw-sword-g1-bar')],
        ...(suffix && {
          expectLayout: {
            controls: [{ selector: linked, styles: 'display: grid; border-style: solid' }],
          },
        }),
      })
    ),
    results('macro-missing', MACRO_ZONE('iw-sword-g1-fail-bar'), {
      label: 'Manager — Recipe edit iterative results, a result macro that no longer resolves',
      expectSelector: `${RESULT_SET_ROW('g1-fail')} [data-item-drop-state="missing"]`,
      expectCenterHit: [MACRO_ZONE('iw-sword-g1-fail-bar'), MACRO_UNLINK('iw-sword-g1-fail-bar')],
    }),
    results('macro-members', MACRO_ZONE('iw-blade-pick-bar'), {
      label: 'Manager — Recipe edit iterative results, macros on a choice group’s members',
      recipeId: 'iw-r-blade',
      expectSelector: `${RESULTS_TAB}:has(${MACRO_ZONE('iw-blade-pick-blank')}) ${MACRO_ZONE('iw-blade-pick-bar')}.is-linked`,
      expectCenterHit: [MACRO_ZONE('iw-blade-pick-bar'), MACRO_UNLINK('iw-blade-pick-bar')],
    }),
  ];
}

const DIFFICULTY_CARD = '[data-iterative-action-difficulty]';
const DIFFICULTY_ROW = (id) => `[data-iterative-action-difficulty-row="${id}"]`;
const DIFFICULTY_ADD = '[data-iterative-action-difficulty-add]';
/** The Action difficulty card also draws the picker, which lives beside the Action editor. */
const DIFFICULTY_SOURCES = Object.freeze([
  ...ITERATIVE_RECIPE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/iterative\/(ActionDifficultyPick\.svelte|iterativeDifficultyModel\.js)$/,
]);

/** One Ironworks recipe Overview frame in check `state`, scrolled to the Action difficulty card. */
const difficultyCase = ({
  suffix,
  label,
  state = 'checkTiered',
  recipeId = 'iw-r-blade',
  ...entry
}) =>
  managerCase({
    id: `manager-recipe-edit-iterative-difficulty-${suffix}`,
    label: `Manager — Recipe edit iterative, action difficulty, ${label}`,
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    position: { width: entry.width ?? 1280, height: 900 },
    query: { system: 'lab-ironworks', iterative: state },
    steps: [
      'Crafting',
      { selector: `[data-recipe-edit="${recipeId}"]` },
      { selector: '#recipe-tab-overview' },
      { selector: entry.scrollTo ?? DIFFICULTY_CARD, scroll: true },
      ...(entry.steps ?? []),
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: DIFFICULTY_SOURCES,
    expectSelector: entry.expectSelector,
    ...(entry.expectCenterHit && { expectCenterHit: entry.expectCenterHit }),
  });

const overrideField = (unit) =>
  `${DIFFICULTY_ROW('strike')} [data-iterative-difficulty-field="${unit}"]`;

/** The recipe Overview's Action difficulty card: its rows, adder and the states that hide it. */
function difficultyCases() {
  return [
    difficultyCase({
      suffix: 'none',
      label: 'no overrides',
      state: 'checkNoTiers',
      expectSelector: `${DIFFICULTY_CARD} [data-iterative-action-difficulty-empty]`,
    }),
    difficultyCase({
      suffix: 'override',
      label: 'an override row',
      expectSelector: DIFFICULTY_ROW('strike'),
      expectCenterHit: `${DIFFICULTY_ROW('strike')} [data-iterative-action-difficulty-stop]`,
    }),
    difficultyCase({
      suffix: 'override-narrow',
      label: 'an override row at 960px',
      width: 960,
      expectSelector: `${DIFFICULTY_ROW('strike')} [data-iterative-difficulty-pick]`,
    }),
    difficultyCase({
      suffix: 'custom',
      label: 'a Custom override',
      steps: chooseSelectOption(
        `${DIFFICULTY_ROW('strike')} [data-iterative-difficulty-select]`,
        '__custom'
      ),
      expectSelector: `${DIFFICULTY_ROW('strike')} input[data-iterative-difficulty-custom]`,
    }),
    difficultyCase({
      suffix: 'add',
      label: 'the adder open',
      recipeId: 'iw-r-hinge',
      steps: [{ selector: DIFFICULTY_ADD }],
      expectSelector: `${DIFFICULTY_ADD}[aria-expanded="true"]`,
    }),
    difficultyCase({
      suffix: 'adder-none',
      label: 'the adder with no action to offer',
      state: 'checkAdderNone',
      expectSelector: `${DIFFICULTY_CARD}:has(${DIFFICULTY_ADD}[aria-disabled="true"]) [data-iterative-action-difficulty-add-reason="none-rolls"]`,
      expectCenterHit: DIFFICULTY_ADD,
    }),
    difficultyCase({
      suffix: 'inert',
      label: 'an override that does nothing',
      recipeId: 'iw-r-hinge',
      expectSelector: `${DIFFICULTY_ROW('quench')} .manager-iterative-fault`,
    }),
    // An override row in each non-DC unit: `[suffix, label, state, unit]`.
    ...[
      ['adjust', 'a Difficulty Adjustment', 'checkAdjust', 'adjustment'],
      ['count', 'successes needed', 'checkCount', 'successes'],
      ['under', 'a Target', 'checkUnder', 'target'],
    ].map(([suffix, label, state, unit]) =>
      difficultyCase({ suffix, label, state, expectSelector: overrideField(unit) })
    ),
    difficultyCase({
      suffix: 'off',
      label: 'hidden while the check is off',
      state: 'checkOff',
      scrollTo: '[data-recipe-section="iterative-step"]',
      expectSelector:
        '[data-recipe-tab="overview"]:has([data-recipe-section="iterative-step"]):not(:has([data-iterative-action-difficulty]))',
    }),
  ];
}

/** The Requirements tab also claims the strip, the shared sub-line and the prerequisite picks. */
const REQUIREMENTS_SOURCES = Object.freeze([
  ...ITERATIVE_RECIPE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/(RecipeEditorTabs\.svelte|recipeEditTabs\.js|controllerSubline\.js)$/,
  /^src\/ui\/svelte\/apps\/manager\/iterative\/(MissingPrerequisiteNotices\.svelte|prerequisitePicks\.js)$/,
]);
const REQUIREMENTS_TAB = '[data-recipe-tab="requirements"]';

/** The Requirements tab, over `labIterativeRequirements.js`. */
function requirementsCases() {
  const tab = ({ suffix, label, recipes, steps = [], ...entry }) =>
    iterativeRecipeCase({
      id: `manager-recipe-edit-iterative-${suffix}`,
      label: `Manager — Recipe edit iterative, ${label}`,
      recipeId: 'iw-r-blade',
      recipes,
      steps: [{ selector: '#recipe-tab-requirements' }, ...steps],
      sourceMatches: REQUIREMENTS_SOURCES,
      ...entry,
    });
  return [
    tab({
      suffix: 'requirements-none',
      label: 'no requirements',
      recipes: 'requirementsNone',
      expectSelector: `${REQUIREMENTS_TAB} [data-iterative-requirements-summary="none"]`,
      expectCenterHit: `${REQUIREMENTS_TAB} [data-iterative-requirements-manage]`,
    }),
    tab({
      suffix: 'requirements-library-empty',
      label: 'requirements, no world prerequisites',
      recipes: 'requirementsLibraryEmpty',
      expectSelector: `${REQUIREMENTS_TAB} [data-iterative-requirements-library-empty]`,
    }),
    tab({
      suffix: 'requirements',
      label: 'requirements and who can attempt it',
      recipes: 'requirements',
      steps: [SCROLL_TO('[data-iterative-attempt-roster]')],
      expectSelector: `${REQUIREMENTS_TAB} [data-iterative-attempt-row][data-meets="false"]`,
    }),
    tab({
      suffix: 'requirements-gone',
      label: 'a requirement no longer in the world',
      recipes: 'requirementsGone',
      steps: [SCROLL_TO('[data-iterative-requirement-missing]')],
      expectSelector: `${REQUIREMENTS_TAB} [data-iterative-requirement-missing] .fab-notice.is-danger`,
      expectCenterHit: '[data-iterative-requirement-missing] .fab-notice-button',
    }),
    tab({
      suffix: 'requirements-no-characters',
      label: 'requirements, no player characters',
      recipes: 'requirementsNoCharacters',
      steps: [SCROLL_TO('[data-iterative-attempt-empty]')],
      expectSelector: `${REQUIREMENTS_TAB} [data-iterative-attempt-empty]`,
    }),
    iterativeRecipeCase({
      id: 'manager-recipe-edit-iterative-validation-requirement-gone',
      label: 'Manager — Recipe edit iterative validation, a requirement no longer in the world',
      recipeId: 'iw-r-blade',
      recipes: 'requirementsGone',
      steps: [
        { selector: '#recipe-tab-validation' },
        SCROLL_TO('[data-issue^="iterativeUnknownPrerequisite:"]'),
      ],
      expectSelector:
        '[data-issue^="iterativeUnknownPrerequisite:"] [data-recipe-issue-view="requirements"]',
      expectCenterHit: '[data-recipe-issue-view="requirements"]',
      sourceMatches: [...ITERATIVE_VALIDATION_SOURCES, ...REQUIREMENTS_SOURCES],
    }),
  ];
}

const START_RULES_SOURCES = Object.freeze([
  ...ITERATIVE_RECIPE_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/recipe\/(RecipeIngredientsTab|RecipeIngredientsSection|RecipeIngredientSetCard)\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/component\/(StartRuleRows\.svelte|startRuleEdits\.js)$/,
]);
const START_RULES_LINE = (source) => `[data-iterative-start-rules="${source}"]`;

/** Tempered Blade's Iron Bar ingredient and its Starting counters line. */
function ingredientStartRulesCases() {
  const ingredient = ({
    suffix,
    label,
    iterative,
    recipes = 'authoring',
    line,
    steps = [],
    ...entry
  }) =>
    iterativeRecipeCase({
      id: `manager-recipe-edit-iterative-${suffix}`,
      label: `Manager — Recipe edit iterative ingredient, ${label}`,
      recipeId: 'iw-r-blade',
      recipes,
      query: { system: 'lab-ironworks', iterative, iterativeRecipes: recipes },
      steps: [{ selector: '#recipe-tab-ingredients' }, SCROLL_TO(START_RULES_LINE(line)), ...steps],
      sourceMatches: START_RULES_SOURCES,
      ...entry,
    });
  return [
    ingredient({
      suffix: 'ingredient-rules',
      label: 'the component’s starting counters',
      iterative: 'startRules',
      line: 'component',
      expectSelector: START_RULES_LINE('component'),
      expectCenterHit: '[data-start-rules-override]',
    }),
    ingredient({
      suffix: 'ingredient-override',
      label: 'starting counters set for this recipe',
      iterative: 'startRules',
      line: 'component',
      steps: [CLICK('[data-start-rules-override]'), SCROLL_TO(START_RULES_LINE('recipe'))],
      expectSelector: `${START_RULES_LINE('recipe')} [data-start-rule]`,
    }),
    ingredient({
      suffix: 'ingredient-override-seeded',
      label: 'starting counters the recipe already sets',
      iterative: 'startRules',
      recipes: 'ingredientOverride',
      line: 'recipe',
      expectSelector: `${START_RULES_LINE('recipe')} [data-start-rule="blade"]`,
    }),
    ingredient({
      suffix: 'ingredient-tag-option',
      label: 'a tag alternative, which draws no starting counters',
      iterative: 'startRules',
      recipes: 'ingredientTagOption',
      line: 'component',
      // The component row draws its Starting counters inside it; the tag row beside it draws none.
      expectSelector: `[data-recipe-option]:has(${START_RULES_LINE('component')}) + [data-recipe-option]:has([data-recipe-option-tags]):not(:has([data-iterative-start-rules])):last-child`,
    }),
    ingredient({
      suffix: 'ingredient-override-empty',
      label: 'an override with no rules',
      iterative: 'startRules',
      recipes: 'ingredientOverrideEmpty',
      line: 'recipe',
      expectSelector: `${START_RULES_LINE('recipe')} [data-iterative-start-rules-empty]`,
      expectCenterHit: '[data-start-rules-inherit]',
    }),
    ingredient({
      suffix: 'ingredient-no-rules',
      label: 'a component with no counter rules',
      iterative: 'populated',
      line: 'none',
      expectSelector: START_RULES_LINE('none'),
    }),
    ingredient({
      suffix: 'ingredient-untracked',
      label: 'a rule on a counter the recipe does not track',
      iterative: 'startRules',
      line: 'component',
      expectSelector: `${START_RULES_LINE('component')} [data-start-rule-untracked]`,
    }),
  ];
}

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-recipe-edit-normal',
    label: 'Manager — Recipe edit normal',
    smokeLabels: ['manager-recipe-edit-normal'],
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-overview' },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      CHECKS_ROUTE_MODEL_PATTERN,
    ],
  }),
  // The refused save's blocking notice, in the page position above the scrolling panel.
  managerCase({
    id: 'manager-recipe-edit-save-failed',
    label: 'Manager — Recipe edit save failed',
    smokeLabels: [],
    reaches: 'beyond',
    query: { saveFails: '1' },
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-field="name"]', fill: 'Moonlit Draught' },
      { selector: '.manager-header-actions .fabricate-button.is-primary' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-manager [data-recipe-editor] > [data-notice-position] > [role="alert"]',
    expectCenterHit: '[data-recipe-editor] > [data-notice-position] > [role="alert"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/],
  }),
  // The Check tier select names a roll-under Target, or a character value's adjustment.
  ...[
    [
      'manager-recipe-edit-check-tier-under',
      'roll-under-fixed',
      'Masterwork (Target 8)',
      'Target 12',
    ],
    [
      'manager-recipe-edit-check-tier-under-attribute',
      'roll-under-add',
      'Masterwork (−2)',
      'Character value',
    ],
  ].map(([id, state, text, subline]) =>
    managerCase({
      id,
      label: `Manager — Recipe edit check tier list, ${state.replaceAll('-', ' ')}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-smithing', checkPreviewState: state },
      steps: [
        'Crafting',
        { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
        { selector: '#recipe-tab-overview' },
        { selector: '[data-recipe-field="checkTierId"]' },
      ],
      expectView: 'recipe-edit',
      // The header subline names the check as the browser pill does, never a DC.
      expectSelector:
        `.fabricate-manager:has([data-recipe-edit-subline]:has-text("· ${subline}")) ` +
        `.fabricate-select-popover [data-popover-option="sm-tier-masterwork"]:has-text("${text}")`,
      kinds: ['manager', 'recipes'],
      sourceMatches: [
        /^src\/ui\/svelte\/apps\/manager\/recipe\/(?:RecipeOverviewTab\.svelte|recipeOverviewSelectOptions\.js)$/,
        /^src\/ui\/model\/recipeBrowserModel\.js$/,
        /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      ],
    })
  ),
  // A counting check's tier options name each tier's successes needed, and the default's.
  managerCase({
    id: 'manager-recipe-edit-check-tier-count',
    label: 'Manager — Recipe edit check tier list, success-counting check',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', checkPreviewState: 'dice-pool-recipes' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-field="checkTierId"]' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-manager:has([data-recipe-edit-subline]:has-text("· 1 success")) ' +
      '.fabricate-select-popover:has-text("Default · 3 successes")' +
      ':has([data-popover-option="sm-tier-apprentice"]:has-text("Apprentice work · 1 success"))' +
      ' [data-popover-option="sm-tier-masterwork"]:has-text("Masterwork · 5 successes")',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipe\/(?:RecipeOverviewTab\.svelte|recipeOverviewSelectOptions\.js)$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
    ],
  }),
  // Every frame below reaches its state by clicking the rule group rather than by authoring a second catalogued system.
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-inherit',
    label: 'Manager — Recipe edit crafting modifier inherit',
    // Beyond the smoke.
    reaches: 'beyond',
    smokeLabels: [],
    // The per-recipe check-modifier picker at rest.
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-policy-option="bySubject"] input' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-kiln"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-crafting-modifier-picker]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The picker cell and the inherited-names paragraph.
    expectSelector:
      '.fabricate-manager [data-recipe-editor] ' +
      '[data-recipe-crafting-modifier-picker] [data-recipe-crafting-modifier-inherited]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-custom-set',
    label: 'Manager — Recipe edit crafting modifier custom set',
    // Beyond the smoke: the walk never presses a rule card, so the picker's custom-set state has no counterpart.
    reaches: 'beyond',
    smokeLabels: [],
    // `hb-r-stillroom` authors three modifier ids, so the tri-state reads `Custom set` above a three-pill row.
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-policy-option="bySubject"] input' },
      { selector: '[data-crafting-modifier-max-picks-input]', fill: '' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-stillroom"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-crafting-modifier-picker]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The pill row is what `Custom set` adds over `Inherit`, and the absent cap sentence separates it from both capped neighbours.
    expectSelector:
      '.fabricate-manager [data-recipe-editor] ' +
      '[data-recipe-crafting-modifier-picker]:has([data-modifier-pill-select])' +
      ':not(:has([data-recipe-crafting-modifier-cap]))',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // The suppressed-pick state: the same custom set, after one pick is un-marked on the Checks tab.
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-suppressed',
    label: 'Manager — Recipe edit crafting modifier suppressed pick',
    // Beyond the smoke: the smoke's system authors no modifier picks under this rule, let alone an un-marked one.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-policy-option="bySubject"] input' },
      // Un-marks `hb-mod-medicine` selectable.
      { selector: '[data-crafting-modifier-eligibility-input="hb-mod-medicine"]' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-stillroom"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-crafting-modifier-picker]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The count, not merely the note: a click that toggled nothing leaves all three picks eligible and no note at all.
    expectSelector: '.fabricate-manager [data-recipe-crafting-modifier-suppressed="1"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // Two frames, because below the bound the Add menu is live and at the bound it goes dead.
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-cap-available',
    label: 'Manager — Recipe edit crafting modifier below the pick cap',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-policy-option="bySubject"] input' },
      { selector: '[data-crafting-modifier-max-picks-input]', fill: '5' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-stillroom"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-crafting-modifier-picker]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The reading, not merely a sentence: both frames render the same element, so a fill that did not land publishes the wrong one.
    expectSelector: '.fabricate-manager [data-recipe-crafting-modifier-cap="available"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-cap-reached',
    label: 'Manager — Recipe edit crafting modifier at the pick cap',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-policy-option="bySubject"] input' },
      { selector: '[data-crafting-modifier-max-picks-input]', fill: '3' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-stillroom"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-crafting-modifier-picker]', scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector: '.fabricate-manager [data-recipe-crafting-modifier-cap="reached"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-absent',
    label: 'Manager — Recipe edit crafting modifier absent',
    // Beyond the smoke: the walk photographs a system whose recipes do author picks, so absence has no counterpart.
    reaches: 'beyond',
    smokeLabels: [],
    // The negative frame the redesign turns on: under any rule but `bySubject` this tab renders nothing about check modifiers.
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-stillroom"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-section="identity"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // Absence in three directions, because each retired hook is a different way the surface could come back.
    expectSelector:
      '.fabricate-manager [data-recipe-editor]' +
      ':not(:has([data-recipe-crafting-modifier-picker]))' +
      ':not(:has([data-recipe-crafting-modifier]))' +
      ':not(:has([data-recipe-modifier-banner]))',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // Both cases used to photograph the `noPlaceholder` inert cause, which retires with the placeholder.
  managerCase({
    id: 'manager-checks-crafting-modifier-inert',
    label: 'Manager — Checks crafting modifiers inert',
    // Beyond the smoke: the walk never empties a check formula, so no counterpart frame of the notice exists.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      // Clearing the field reaches `noFormula`: a check slot that exists and rolls nothing.
      { selector: '[data-check-roll-formula]', fill: '' },
      { selector: '[data-checks-save]' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-inert]', scroll: true },
    ],
    expectView: 'checks-crafting',
    // The cause, not just the notice: both causes render through the same element with the same chrome.
    expectSelector: '.fabricate-manager [data-crafting-modifier-inert="noFormula"]',
    kinds: ['manager', 'checks'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/checks\//,
      /^src\/ui\/svelte\/apps\/manager\/.*Check/,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-crafting-modifier-inert',
    label: 'Manager — Recipe edit crafting modifier inert',
    // Beyond the smoke, for the same reason as the sibling above.
    reaches: 'beyond',
    smokeLabels: [],
    // The recipe end of the same fact, and the only check-modifier banner this tab has left.
    query: { system: 'lab-herbalism' },
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '#checks-section-modifiers' },
      { selector: '[data-crafting-modifier-policy-option="bySubject"] input' },
      // Back to The roll to clear the formula: the field and the catalogue it makes inert are two sections apart.
      { selector: '#checks-section-roll' },
      { selector: '[data-check-roll-formula]', fill: '' },
      { selector: '[data-checks-save]' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-kiln"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-modifier-inert]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The cause, and the withdrawal.
    expectSelector:
      '.fabricate-manager [data-recipe-editor]:has([data-recipe-modifier-inert="noFormula"])' +
      ':not(:has([data-recipe-crafting-modifier-picker]))',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      CHECKS_ROUTE_MODEL_PATTERN,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-books-scrolls',
    label: 'Manager — Recipe edit books scrolls',
    smokeLabels: ['manager-recipe-edit-books-scrolls'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // Pinned by row id rather than left on "whichever row is first".
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-greater-healing"]' },
      { selector: '#recipe-tab-books-scrolls' },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-tools',
    label: 'Manager — Recipe edit tools',
    smokeLabels: ['manager-recipe-edit-tools'],
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-tools' },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // A recipe-wide any-one-of Tools group: its box, its alternatives and its adder.
  managerCase({
    id: 'manager-recipe-edit-tools-any-one-of',
    label: 'Manager — Recipe edit tools, an any-one-of group',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing', resultRowState: 'tools-any-one-of' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-steel-ingot"]' },
      { selector: '#recipe-tab-tools' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-section="tools"] [data-recipe-group]:has([data-recipe-any-one-of]) [data-recipe-option] + [data-recipe-option]',
    expectCenterHit: [
      '[data-recipe-section="tools"] [data-recipe-group]:not(:has([data-recipe-any-one-of])) .manager-recipe-or-trigger',
      '[data-recipe-section="tools"] [data-recipe-group]:has([data-recipe-any-one-of]) [data-recipe-add="alternative"]',
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // An any-one-of Tools group holding two Tools needed together: the All-of box, its two rows and
  // its adder.
  managerCase({
    id: 'manager-recipe-edit-tools-pair',
    label: 'Manager — Recipe edit tools, an option of Tools needed together',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing', resultRowState: 'tools-pair' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-steel-ingot"]' },
      { selector: '#recipe-tab-tools' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-section="tools"] [data-recipe-group]:has([data-recipe-any-one-of]) [data-recipe-all-of] [data-recipe-all-of-part] + [data-recipe-all-of-part]',
    expectCenterHit: [
      '[data-recipe-section="tools"] [data-recipe-all-of] [data-recipe-add="all-of-part"]',
      '[data-recipe-section="tools"] [data-recipe-all-of] [data-recipe-all-of-ungroup]',
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-ingredients',
    label: 'Manager — Recipe edit ingredients',
    smokeLabels: ['manager-recipe-edit-ingredients'],
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-ingredients' },
    ],
    expectView: 'recipe-edit',
    // The converged row, named, at the library specimen's figures.
    expectSelector: '[data-recipe-option] [data-recipe-option-kind]',
    expectLayout: {
      controls: [
        {
          selector: `${FIRST_INGREDIENT_ROW} .manager-recipe-option-plate`,
          styles: 'width: 26px; height: 26px; border-top-left-radius: 6px',
        },
        {
          selector: `${FIRST_INGREDIENT_ROW} [data-recipe-option-chosen]`,
          styles: 'height: 34px; border-top-left-radius: 7px',
        },
        { selector: `${FIRST_INGREDIENT_ROW} .manager-recipe-or-trigger`, styles: 'height: 28px' },
      ],
    },
    expectContained: [
      {
        container: '[data-recipe-option]',
        target: '[data-recipe-option-kind]',
      },
      // And the set's one adder over the kind menu, the only child of its foot.
      {
        container: '[data-recipe-set]',
        target:
          '[data-recipe-set] .fabricate-set-card-adder:has(> :only-child [data-recipe-add="ingredient"][aria-haspopup="menu"])',
      },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // Only reachable frame for the open kind panel: the option list renders only while
  // open, and the portal occludes the closed-state frame behind it.
  managerCase({
    id: 'manager-recipe-edit-ingredients-kind-list',
    label: 'Manager — Recipe edit ingredient kind list',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    // The walk stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: '[data-recipe-option-kind]' },
    ],
    expectView: 'recipe-edit',
    // Three claims a closed-state frame fails: the panel exists, it is portaled to the application root, and its ticked column reaches the chosen row. The `inline` rung is read off the frame rather than asserted, because that class is built from the `size` prop and no literal of it exists in `src`.
    expectSelector:
      '.fabricate-manager > .fabricate-select-popover.fabricate-select-popover-ticked ' +
      '[data-popover-option="component"] .fabricate-select-tick',
    // The panel sits inside the application root rather than clipped by it, and its rows carry the kind words.
    expectContained: [
      { container: '.fabricate-manager', target: '.fabricate-select-popover' },
      { container: '.fabricate-select-popover', target: '.fabricate-select-label' },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/recipe\//, ...ANCHORED_POPOVER_SOURCES],
  }),
  // The name field's suggestion list, open over the tab panel that used to clip it.
  // The walk clicks the last suggestion first, which a clipped row cannot receive, then reopens the
  // list for the frame; clearing the row also lights the header's dirty chip.
  managerCase({
    id: 'manager-recipe-edit-ingredients-suggestions',
    label: 'Manager — Recipe edit ingredients, a name field suggestion list open',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: `${COMPONENT_NAME_FIELD} [data-recipe-option-clear]` },
      { selector: `${COMPONENT_NAME_FIELD} [data-recipe-option-search]`, fill: 'ingot' },
      { selector: `${REQUIREMENT_SUGGESTION}:last-child` },
      { selector: `${COMPONENT_NAME_FIELD} [data-recipe-option-clear]` },
      { selector: `${COMPONENT_NAME_FIELD} [data-recipe-option-search]`, fill: 'ingot' },
    ],
    expectView: 'recipe-edit',
    expectSelector: REQUIREMENT_SUGGESTION,
    expectContained: [
      { container: '.fabricate-manager', target: '.manager-recipe-option-suggestions' },
    ],
    // Focused in this frame, so the search measures its full-accent focus face.
    expectLayout: {
      controls: [
        {
          selector: '.manager-recipe-option-search',
          styles: 'height: 34px; border-top-color: var(--fab-accent)',
        },
      ],
    },
    expectCenterHit: `${REQUIREMENT_SUGGESTION}:last-child`,
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      TYPEAHEAD_COMBOBOX_SOURCE,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-ingredients-cost',
    label: 'Manager — Recipe edit ingredients cost',
    smokeLabels: ['manager-recipe-edit-ingredients-cost'],
    // The essence and currency-cost rows sit below the plain ingredients fold, so the currency row is scrolled into view.
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-tincture"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: '[data-recipe-option-currency]', scroll: true },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // The `Any one of` box: a requirement with two alternatives, its pill, its hint and its one adder.
  managerCase({
    id: 'manager-recipe-edit-ingredients-choice-group',
    label: 'Manager — Recipe edit ingredients, a choice group of two alternatives',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-tincture"]' },
      { selector: '#recipe-tab-ingredients' },
      {
        selector: '[data-recipe-group].has-alternatives [data-recipe-add="alternative"]',
        scroll: true,
      },
    ],
    expectView: 'recipe-edit',
    // Two member rows inside the box, adjacent with no separator and neither drawing a convert
    // control, and one menu adder at its foot.
    expectSelector:
      '[data-recipe-group].has-alternatives:has([data-recipe-any-one-of])' +
      ':has([data-recipe-option] + [data-recipe-option])' +
      ':not(:has(.manager-recipe-or-trigger, [data-menu-item^="alternative-"])) ' +
      '.manager-recipe-requirement-adds:has(> :only-child) [data-recipe-add="alternative"][aria-haspopup="menu"]',
    expectContained: [
      {
        container: '[data-recipe-group].has-alternatives',
        target: '[data-recipe-group].has-alternatives [data-recipe-option]',
      },
    ],
    // The dashed `Button` at its 28px rung, the stepper's height.
    expectLayout: {
      controls: [
        {
          selector: '[data-recipe-group].has-alternatives [data-recipe-add="alternative"]',
          styles: 'height: 28px; border-top-left-radius: 7px; border-top-style: dashed',
        },
      ],
    },
    expectCenterHit: '[data-recipe-group].has-alternatives [data-recipe-add="alternative"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // The read-only face: the system's currency feature is switched off first, so the authored cost
  // stays visible with a static unit, a `Currency off` tag and a static amount.
  managerCase({
    id: 'manager-recipe-edit-ingredients-currency-off',
    label: 'Manager — Recipe edit ingredients, a currency cost with the currency feature off',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: [
      'System Overview',
      { selector: '#system-tab-settings' },
      { selector: '.manager-feature-tile[data-feature-key="currency"] button' },
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-tincture"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: '[data-recipe-currency-readonly]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The static unit, the tag and the static amount on one row: a toggle that did not land leaves a stepper.
    expectSelector:
      '[data-recipe-option]:has([data-recipe-currency-readonly])' +
      ':has([data-recipe-currency-disabled]) [data-recipe-currency-readonly-amount]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-tag-picker',
    label: 'Manager — Recipe edit, the tag picker open over a system vocabulary',
    smokeLabels: [],
    // No case in the registry opened this popover, which is why it went on drawing a panel that is not the design's.
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: TAG_PICKER_STEPS,
    expectView: 'recipe-edit',
    // The panel and A row in it.
    expectSelector:
      '.fabricate-manager .fabricate-picker-popover.manager-travel-popover ' +
      '.manager-travel-popover-options .manager-travel-option',
    // Portaled, so containment is asserted against the application root: the panel escapes the editor's clipping on purpose.
    expectContained: [
      {
        container: '.fabricate-manager',
        target: '.fabricate-picker-popover .manager-travel-popover-search input',
      },
    ],
    expectLayout: {
      controls: [
        {
          selector: '[data-recipe-option-tags] [data-recipe-add-tag]',
          styles: 'height: 28px; border-top-style: dashed',
        },
      ],
    },
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ...ANCHORED_POPOVER_SOURCES,
      VOCABULARY_USAGE_MATCH,
    ],
  }),
  // A second tag picked from the catalogue, the panel closed through the tab so the pointer leaves
  // `+ Tag`: two `#` chips and the adder at the choice-group drawing's figures.
  managerCase({
    id: 'manager-recipe-edit-ingredients-tag-row-two-tags',
    label: 'Manager — Recipe edit ingredients, a tag row holding two tags',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: [
      ...TAG_PICKER_STEPS,
      { selector: '.fabricate-picker-popover [role="option"][title="#vessel"]' },
      { selector: '#recipe-tab-ingredients' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-option]:has([data-recipe-tag="solvent"]):has([data-recipe-tag="vessel"]) [data-recipe-tag-match]',
    expectLayout: {
      controls: [
        {
          selector: '[data-recipe-tag="vessel"]',
          styles:
            'height: 28px; border-top-left-radius: 999px; font-size: 11px; font-weight: 600; ' +
            'text-transform: none; color: var(--fab-purple-text)',
        },
        {
          selector: '[data-recipe-tag="vessel"] .manager-recipe-tag-remove',
          styles: 'font-size: 0.62rem',
        },
        { selector: '[data-recipe-option-tags]', styles: 'column-gap: 8px' },
        {
          selector: '[data-recipe-option-tags] [data-recipe-add-tag]',
          styles:
            'height: 28px; border-top-style: dashed; border-top-left-radius: 999px; ' +
            'font-size: 11px; font-weight: 600; padding-left: 12px; background-color: transparent',
        },
      ],
    },
    expectCenterHit: [
      '[data-recipe-tag="vessel"] [data-recipe-remove="tag"]',
      '[data-recipe-option-tags] [data-recipe-add-tag]',
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // The panel's footer offers the absent query as a new tag.
  managerCase({
    id: 'manager-recipe-edit-tag-picker-new-tag',
    label: 'Manager — Recipe edit, the tag picker offering a new tag',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: NEW_TAG_STEPS,
    expectView: 'recipe-edit',
    expectSelector: '.fabricate-picker-popover [data-popover-offer="tags"]',
    expectContained: [{ container: '.fabricate-manager', target: '[data-popover-offer="tags"]' }],
    expectCenterHit: '[data-popover-offer="tags"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // …and its press, through the root's `addTag` to the store: the refreshed vocabulary lists `ve`,
  // and the row holds it.
  managerCase({
    id: 'manager-recipe-edit-tag-picker-new-tag-created',
    label: 'Manager — Recipe edit, a new tag created from the tag picker',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: [
      ...NEW_TAG_STEPS,
      { selector: '.fabricate-picker-popover [data-popover-offer="tags"]' },
    ],
    expectView: 'recipe-edit',
    expectSelector: '.fabricate-picker-popover [role="option"][title="#ve"][aria-selected="true"]',
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-picker-popover' }],
    expectCenterHit: '.fabricate-picker-popover [role="option"][title="#ve"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-ingredients-or-menu',
    label: 'Manager — Recipe edit ingredients, the "or…" menu open',
    reaches: 'beyond',
    smokeLabels: [],
    // No case had opened this menu, which is why it shipped as four full sentences with no header and no colour.
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-tincture"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: '.manager-recipe-or-trigger' },
    ],
    expectView: 'recipe-edit',
    // Named on the last kind, not on the panel.
    expectSelector:
      '.fabricate-action-menu-panel.manager-recipe-or-menu [data-menu-item="alternative-currency"]',
    // The panel is portaled to the manager root, so containment against the scrolling editor pane would be a false claim.
    expectContained: [{ container: '.fabricate-manager', target: '.manager-recipe-or-menu' }],
    // …and it is actually on top: a menu drawn under its row is contained, visible and useless.
    expectCenterHit: '.manager-recipe-or-menu [data-menu-item="alternative-component"]',
    // The shared panel's 11 and items' 7, which the kind menu inherits.
    expectLayout: {
      controls: [
        { selector: '.manager-recipe-or-menu', styles: 'border-radius: 11px' },
        {
          selector: '.manager-recipe-or-menu [data-menu-item="alternative-component"]',
          styles: 'border-radius: 7px',
        },
      ],
    },
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // The kind menu opened from a choice group's Alternative adder: the menu the bare row's `or…`
  // opens, from the adder's start edge.
  managerCase({
    id: 'manager-recipe-edit-choice-group-menu',
    label:
      'Manager — Recipe edit ingredients, the kind menu opened from a choice group’s Alternative adder',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-tincture"]' },
      { selector: '#recipe-tab-ingredients' },
      {
        selector: '[data-recipe-group].has-alternatives [data-recipe-add="alternative"]',
        scroll: true,
      },
      { selector: '[data-recipe-group].has-alternatives [data-recipe-add="alternative"]' },
    ],
    expectView: 'recipe-edit',
    // The open menu, headed and named by its heading, opened from the box's adder.
    expectSelector:
      '.fabricate-manager:has([data-recipe-group].has-alternatives [data-recipe-add="alternative"][aria-expanded="true"]) ' +
      '.fabricate-action-menu-panel.manager-recipe-or-menu:has(.manager-action-menu-heading) ' +
      '[role="menu"][aria-labelledby] [data-menu-item="alternative-currency"]',
    expectContained: [{ container: '.fabricate-manager', target: '.manager-recipe-or-menu' }],
    expectCenterHit: '.manager-recipe-or-menu [data-menu-item="alternative-tag"]',
    expectLayout: {
      containerSelector: '.manager-recipe-ingredients-section',
      alignedLeft: '[data-recipe-add="alternative"][aria-expanded="true"], .manager-recipe-or-menu',
      // The shared panel's 11 and items' 7, which the kind menu inherits.
      controls: [
        { selector: '.manager-recipe-or-menu', styles: 'border-radius: 11px' },
        {
          selector: '.manager-recipe-or-menu [data-menu-item="alternative-tag"]',
          styles: 'border-radius: 7px',
        },
      ],
    },
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // An ingredient set's Ingredient adder open: the kind menu headed "Add an ingredient".
  managerCase({
    id: 'manager-recipe-edit-ingredients-adder-menu',
    label: 'Manager — Recipe edit ingredients, the Ingredient adder’s kind menu open',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-tincture"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: '[data-recipe-add="ingredient"]', scroll: true },
      { selector: '[data-recipe-add="ingredient"]' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-action-menu-panel.manager-recipe-ingredient-menu:has(.manager-action-menu-heading) ' +
      '[role="menu"][aria-labelledby] [data-menu-item="ingredient-tag"]',
    expectContained: [
      { container: '.fabricate-manager', target: '.manager-recipe-ingredient-menu' },
    ],
    expectCenterHit: '.manager-recipe-ingredient-menu [data-menu-item="ingredient-tag"]',
    // The menu opens from the adder's start edge, at the shared panel's 11 and items' 7.
    expectLayout: {
      containerSelector: '.manager-recipe-ingredients-section',
      alignedLeft:
        '[data-recipe-add="ingredient"][aria-expanded="true"], .manager-recipe-ingredient-menu',
      controls: [
        { selector: '.manager-recipe-ingredient-menu', styles: 'border-radius: 11px' },
        {
          selector: '.manager-recipe-ingredient-menu [data-menu-item="ingredient-tag"]',
          styles: 'border-radius: 7px',
        },
      ],
    },
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // A recipe routed by ingredients: each set's `Ingredient` adder above the full-width `Add ingredient set`.
  managerCase({
    id: 'manager-recipe-edit-ingredients-sets',
    label: 'Manager — Recipe edit ingredients, the Ingredient adder on each of several sets',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-jewelry' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="jw-r-cast"]' },
      { selector: '#recipe-tab-ingredients' },
      { selector: '[data-recipe-add="ingredient-set"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.manager-recipe-ingredient-sets .fabricate-set-card-adder:has(> :only-child [data-recipe-add="ingredient"][aria-haspopup="menu"])',
    expectCenterHit:
      '.manager-recipe-ingredient-set-item:last-child [data-recipe-add="ingredient"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // Routed by check: every ingredient set is named in its card, the unnamed one "Set 2".
  managerCase({
    id: 'manager-recipe-edit-ingredients-check-rename',
    label: 'Manager — Recipe edit ingredients, two sets named in a recipe routed by check',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-runework', resultRowState: 'check-two-sets' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="rw-r-blade"]' },
      { selector: '#recipe-tab-ingredients' },
    ],
    expectView: 'recipe-edit',
    expectSelector: '[data-recipe-set-id="rw-set-salvaged"] input[data-recipe-set-field="name"]',
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  // The Tools tab's per-set cards: each named route is a set card renamed in place.
  managerCase({
    id: 'manager-recipe-edit-tools-ingredient-sets',
    label: 'Manager — Recipe edit tools, a set card per routed ingredient set',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-jewelry' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="jw-r-cast"]' },
      { selector: '#recipe-tab-tools' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-tools-ingredient-set="jw-set-gold"] input[data-recipe-tools-set-field="name"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-validation',
    label: 'Manager — Recipe edit validation',
    smokeLabels: ['manager-recipe-edit-validation'],
    reaches: 'exact',
    query: {},
    // The recipe is named, and that is the whole difference between this frame and the one it replaces.
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-runeplate-draft"]' },
      { selector: '#recipe-tab-validation' },
    ],
    expectView: 'recipe-edit',
    // A representative frame for `EditorValidationSurface`.
    expectSelector: '[data-recipe-tab="validation"] [data-recipe-issue-view]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-multistep',
    label: 'Manager — Recipe edit multistep',
    smokeLabels: ['manager-recipe-edit-multistep'],
    // The Overview tab's editable steps accordion, with a per-step duration control on each header.
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-pattern-blade"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-section="steps"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-step-open',
    label: 'Manager — Recipe edit step open',
    // The after frame for the step row's moved geometry: the chevron is the sole opener
    // now, so this is the only case that reaches an OPEN step row and the only one that proves the
    // disclosure leads while the rocker trails.
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-pattern-blade"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-section="steps"]', scroll: true },
      { selector: ':nth-match([data-sortable-disclosure], 1)' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-manager .fabricate-sortable-list-row.is-expanded [data-sortable-disclosure][aria-expanded="true"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-step-narrow',
    label: 'Manager — Recipe edit steps at the declared floor',
    // The step rows at 1024x640: the row never wraps, so the grip, the badge and the trailing
    // cluster have to stay on one line at the narrow container.
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-pattern-blade"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-section="steps"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-manager .fabricate-sortable-list-row[data-recipe-step-id] [data-sortable-grip]',
    // The editor's own main, not the body, scrolls below the 1120px rung.
    expectScrollable: 'main.manager-recipe-edit-main',
    position: { width: 1024, height: 640 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-narrow',
    label: 'Manager — Recipe edit progressive results at the declared floor',
    // Anchored to `hb-r-grind`, the one progressive recipe in the fixture world: the ordered stage
    // list is a system-mode fact, and this selector is satisfied only by the converted state.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-grind"]' },
      { selector: '#recipe-tab-results' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-manager .fabricate-sortable-list-row[data-recipe-result-row] [data-sortable-move="down"]',
    expectLayout: STAGE_RESULT_GEOMETRY,
    position: { width: 1024, height: 640 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      STAGE_COMPLICATION_LIST_MATCH,
      PROGRESSIVE_STAGE_LIST_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-results',
    label: 'Manager — Recipe edit results',
    smokeLabels: ['manager-recipe-edit-results'],
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: '.fabricate-icon-button[aria-label^="Edit"]' },
      { selector: '#recipe-tab-results' },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-multistep',
    label: 'Manager — Recipe edit results multistep',
    smokeLabels: ['manager-recipe-edit-results-multistep'],
    // The Results tab's per-step sections: the frame that proves a multi-step recipe's Results is not an empty tab.
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-pattern-blade"]' },
      { selector: '#recipe-tab-results' },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-empty-step',
    label: 'Manager — Recipe edit results, empty intermediate step',
    // `sm-r-pattern-blade` steps 1 and 2 carry authored empty result groups, and the
    // card explains them instead of flagging a gap. The terminal step keeps the danger panel.
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-pattern-blade"]' },
      { selector: '#recipe-tab-results' },
      { selector: '[data-recipe-section="step-sm-step-draw-results"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-manager [data-recipe-section="step-sm-step-draw-results"]' +
      ' p[data-recipe-result-empty].manager-muted',
    expectContained: [
      {
        container: '.fabricate-manager',
        target: '[data-recipe-section="step-sm-step-draw-results"] p[data-recipe-result-empty]',
      },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // The fixed-or-rolled amount on recipe results: the horseshoe's own row Fixed, a
  // second rolled, a third opened on Rolled with nothing typed, which needs a roll and holds Save
  // (#3886), and a fourth holding an unrollable expression, captured after the field loses focus so
  // its invalid paint is the resting one.
  ...[
    {
      suffix: '',
      position: null,
      themeVariants: ['hearth-herb'],
      hit: `${RESULT_ROW(4)} [data-recipe-option-amount-mode="rolled"]`,
    },
    {
      suffix: '-narrow',
      position: { width: 1024, height: 640 },
      themeVariants: [],
      hit: `${RESULT_ROW(4)} .manager-recipe-option-remove`,
    },
  ].map(({ suffix, position, themeVariants, hit }) =>
    managerCase({
      id: `manager-recipe-edit-results-rolled${suffix}`,
      label: `Manager — Recipe edit results, rolled, opened and invalid amounts${suffix ? ', at the declared floor' : ''}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-smithing' },
      steps: [
        'Crafting',
        { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
        { selector: '#recipe-tab-results' },
        ...ADD_COMPONENT_RESULT(2, 'Iron Ingot'),
        ...ADD_COMPONENT_RESULT(3, 'Steel Ingot'),
        ...ADD_COMPONENT_RESULT(4, 'Silver Ingot'),
        { selector: `${RESULT_ROW(2)} [data-recipe-option-amount-mode="rolled"]` },
        { selector: `${RESULT_ROW(2)} [data-recipe-option-formula]`, fill: '1d4+1' },
        { selector: `${RESULT_ROW(3)} [data-recipe-option-amount-mode="rolled"]` },
        { selector: `${RESULT_ROW(4)} [data-recipe-option-amount-mode="rolled"]` },
        { selector: `${RESULT_ROW(4)} [data-recipe-option-formula]`, fill: 'max(, 2)' },
        // A click on the selected tab moves focus off the field without changing the screen.
        { selector: '#recipe-tab-results' },
        // The reserved success set's routing line pushes the fourth row to the floor's fold.
        { selector: hit, scroll: true },
      ],
      expectView: 'recipe-edit',
      // The first row Fixed, the next three on Rolled, and the third and fourth marked invalid.
      expectSelector:
        `.manager-recipe-ingredient-set-groups:not(:has(> ${RESULT_ROW_CHILD(1)} [data-recipe-option-formula]))` +
        `:has(> ${RESULT_ROW_CHILD(2)} [data-recipe-option-formula])` +
        `:not(:has(> ${RESULT_ROW_CHILD(2)} [data-recipe-option-invalid]))` +
        `:has(> ${RESULT_ROW_CHILD(3)} [data-recipe-option-invalid])` +
        ` > ${RESULT_ROW_CHILD(4)} [data-recipe-option-invalid]`,
      expectAttributes: [
        // A Rolled amount with no roll holds the recipe's Save, readable and saying why.
        {
          selector: '.manager-header-actions .fabricate-button.is-primary',
          name: 'aria-disabled',
          value: 'true',
        },
        {
          selector: `${RESULT_ROW(2)} [data-recipe-option-formula]`,
          name: 'aria-invalid',
          value: null,
        },
        {
          selector: `${RESULT_ROW(4)} [data-recipe-option-formula]`,
          name: 'aria-invalid',
          value: 'true',
        },
      ],
      expectLayout: FLAT_RESULT_GEOMETRY,
      expectContained: [1, 2, 3, 4].map((row) => ({
        container: RESULT_ROW(row),
        target: `${RESULT_ROW(row)} .manager-recipe-option-remove`,
      })),
      expectCenterHit: hit,
      expectNoHorizontalOverflow: '.manager-recipe-ingredient-set-groups',
      ...(position && { position }),
      ...(themeVariants.length > 0 && { themeVariants }),
      kinds: ['manager', 'recipes', ...(position ? ['responsive'] : [])],
      sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/recipe\//],
    })
  ),
  // A result naming no component (an item-only one, the one way a result row is unnamed) opens the
  // row's suggestion list beneath it, whose last suggestion must own its pointer target.
  managerCase({
    id: 'manager-recipe-edit-results-suggestions',
    label: 'Manager — Recipe edit results, an unnamed result row’s suggestion list open',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'unnamed' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
      { selector: '#recipe-tab-results' },
      { selector: `${RESULT_ROW(1)} [data-recipe-option-search]`, fill: 'ingot' },
    ],
    expectView: 'recipe-edit',
    expectSelector: REQUIREMENT_SUGGESTION,
    expectContained: [
      { container: '.fabricate-manager', target: '.manager-recipe-option-suggestions' },
    ],
    expectCenterHit: `${REQUIREMENT_SUGGESTION}:last-child`,
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      TYPEAHEAD_COMBOBOX_SOURCE,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  // Result kinds: a component, a labelled rolled bounty and two taught recipes, under a
  // Smithing that takes part in currency and observes learning, so every kind is offered.
  ...[
    { suffix: '', position: null },
    { suffix: '-narrow', position: { width: 1024, height: 640 } },
  ].map(({ suffix, position }) =>
    managerCase({
      id: `manager-recipe-edit-results-kinds${suffix}`,
      label: `Manager — Recipe edit results, a component, a currency and a recipe’s knowledge${suffix ? ', at the declared floor' : ''}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-smithing', resultRowState: 'reward-craft' },
      // At the floor, the help line's wrap is what the frame is for.
      steps: [
        ...REWARD_RESULTS_STEPS,
        ...(position ? [{ selector: '[data-recipe-knowledge-hint]', scroll: true }] : []),
      ],
      expectView: 'recipe-edit',
      // A knowledge row draws its help line, and the bounty rolls and opens its body.
      expectSelector:
        '.manager-recipe-ingredient-set-groups:has(> [data-recipe-result-item] [data-recipe-knowledge-hint])' +
        ` > ${BOUNTY_ROW} [data-recipe-option-formula]`,
      expectLayout: {
        containerSelector: '.manager-recipe-ingredient-set-groups',
        // The component row, the one with nothing beneath it, stays on one line.
        oneLineRows: `${RESULT_ROWS}:not(:has([data-recipe-reward-body], [data-recipe-knowledge-hint]))`,
        // A kind slot grown past the others by a longer kind word pushes its name field out.
        alignedLeft: `${RESULT_ROWS} .manager-recipe-option-name-field`,
        // "Recipe knowledge" reads whole in its kind slot, never cut to an ellipsis.
        unclipped: `${RESULT_ROWS} [data-recipe-option-kind] .fabricate-select-value`,
      },
      expectNoHorizontalOverflow: '.manager-recipe-ingredient-set-groups',
      ...(position && { position }),
      kinds: ['manager', 'recipes', ...(position ? ['responsive'] : [])],
      sourceMatches: [...REWARD_SOURCES],
    })
  ),
  // The currency naming body, both fields cleared: the closing line says so, and the row stays whole.
  managerCase({
    id: 'manager-recipe-edit-results-currency-body-empty',
    label: 'Manager — Recipe edit results, a currency reward with no description',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-craft' },
    steps: [
      ...REWARD_RESULTS_STEPS,
      { selector: '[data-recipe-reward-label]', fill: '' },
      { selector: '[data-recipe-reward-reason]', fill: '' },
      // A click on the selected tab moves focus off the field without changing the screen.
      { selector: '#recipe-tab-results' },
    ],
    expectView: 'recipe-edit',
    expectSelector: `${BOUNTY_ROW} [data-recipe-reward-closing]:has-text("No description — the player just sees")`,
    expectContained: [
      { container: BOUNTY_ROW, target: `${BOUNTY_ROW} [data-recipe-reward-closing]` },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [...REWARD_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-currency-body-filled',
    label: 'Manager — Recipe edit results, a currency reward with what it is called and why',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-craft' },
    steps: [...REWARD_RESULTS_STEPS, { selector: '[data-recipe-reward-body]', scroll: true }],
    expectView: 'recipe-edit',
    expectSelector: `${BOUNTY_ROW} [data-recipe-reward-closing]:has-text("The player sees: Guild bounty · ")`,
    expectCenterHit: `${BOUNTY_ROW} [data-recipe-reward-reason]`,
    kinds: ['manager', 'recipes'],
    sourceMatches: [...REWARD_SOURCES],
  }),
  // The `Result` adder's kind menu, headed "Add a result" over the three kinds this set offers.
  managerCase({
    id: 'manager-recipe-edit-results-adder-menu',
    label: 'Manager — Recipe edit results, the Result adder’s kind menu open',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-craft' },
    steps: [...REWARD_RESULTS_STEPS, { selector: '[data-recipe-add="result-item"]' }],
    expectView: 'recipe-edit',
    expectSelector:
      '.fabricate-action-menu-panel.manager-recipe-result-menu:has(.manager-action-menu-heading) ' +
      '[role="menu"][aria-labelledby] [data-menu-item="result-knowledge"]',
    // The menu opens from the adder's start edge, over the list it adds to and never the nav rail.
    expectLayout: {
      containerSelector: '.manager-recipe-results-section',
      oneLineRows: `${RESULT_ROWS}:not(:has([data-recipe-reward-body], [data-recipe-knowledge-hint]))`,
      alignedLeft: '[data-recipe-add="result-item"], .manager-recipe-result-menu',
      // The shared panel's 11 and items' 7, which the result menu inherits.
      controls: [
        { selector: '.manager-recipe-result-menu', styles: 'border-radius: 11px' },
        {
          selector: '.manager-recipe-result-menu [data-menu-item="result-currency"]',
          styles: 'border-radius: 7px',
        },
      ],
    },
    expectContained: [
      { container: '.manager-recipe-results-section', target: '.manager-recipe-result-menu' },
    ],
    expectCenterHit: '.manager-recipe-result-menu [data-menu-item="result-currency"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...REWARD_SOURCES, ...ANCHORED_POPOVER_SOURCES],
  }),
  // Result choice groups: a reward row converted through its `or…` opens on any one
  // of with the player choosing, and draws no N, no repeats and no range cell.
  managerCase({
    id: 'manager-recipe-edit-results-group-player-anyone',
    label: 'Manager — Recipe edit results, a reward row converted into a choice the player makes',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-craft' },
    steps: [...REWARD_RESULTS_STEPS, ...CONVERT_ROW('[data-recipe-set]', 1, 'currency')],
    expectView: 'recipe-edit',
    expectSelector:
      `[data-recipe-result-group]:not(:has(${CELL_CONTROLS})) ` +
      '[data-recipe-group-chooser="playerChooses"] input:checked',
    expectCenterHit: '[data-recipe-result-group] [data-recipe-group-chooser="rolled"]',
    expectNoHorizontalOverflow: '[data-recipe-result-group]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...GROUP_SOURCES],
  }),
  // Up to two, the player choosing among an ingot, a bounty and a recipe: N, and no repeats.
  managerCase({
    id: 'manager-recipe-edit-results-group-player-upto',
    label: 'Manager — Recipe edit results, a choice of up to two rewards the player makes',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-group' },
    steps: [
      ...REWARD_RESULTS_STEPS,
      { selector: RESULT_GROUP('sm-r-horseshoe-reward'), scroll: true },
      {
        selector:
          '[data-recipe-result-group="sm-r-horseshoe-reward"] [data-recipe-add="alternative"]',
        scroll: true,
      },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      `${RESULT_GROUP('sm-r-horseshoe-reward')}:not(:has([data-recipe-group-repeats], ` +
      '[data-recipe-range-cell])) [data-recipe-group-count]',
    expectCenterHit:
      '[data-recipe-result-group="sm-r-horseshoe-reward"] [data-recipe-add="alternative"]',
    expectNoHorizontalOverflow: RESULT_GROUP('sm-r-horseshoe-reward'),
    kinds: ['manager', 'recipes'],
    sourceMatches: [...GROUP_SOURCES],
  }),
  // One of two by a d6 ladder: the selection line and a range cell per member, and no N.
  managerCase({
    id: 'manager-recipe-edit-results-group-rolled-anyone',
    label: 'Manager — Recipe edit results, one reward of two decided by a roll',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-group-rolled' },
    steps: [
      ...REWARD_RESULTS_STEPS,
      { selector: RESULT_GROUP('sm-r-horseshoe-draw'), scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      `${RESULT_GROUP('sm-r-horseshoe-draw')}:not(:has([data-recipe-group-count])) ` +
      '[data-recipe-result-member] [data-recipe-range="to"]',
    expectCenterHit: `${RESULT_GROUP('sm-r-horseshoe-draw')} [data-recipe-range="from"]`,
    expectNoHorizontalOverflow: RESULT_GROUP('sm-r-horseshoe-draw'),
    kinds: ['manager', 'recipes'],
    sourceMatches: [...GROUP_SOURCES],
  }),
  // Up to two of three by roll, repeats allowed: the one cell drawing every control, at the
  // declared floor, where each member's range cell follows its amount on a second line, and at 640,
  // where the cell wraps again with its divider.
  ...[
    { suffix: '', position: null, where: '' },
    { suffix: '-narrow', position: { width: 1024, height: 640 }, where: ', at the declared floor' },
    { suffix: '-640', position: { width: 640, height: 720 }, where: ', at 640' },
  ].map(({ suffix, position, where }) =>
    managerCase({
      id: `manager-recipe-edit-results-group-rolled-upto-repeats${suffix}`,
      label: `Manager — Recipe edit results, up to two rewards by roll with repeats${where}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-smithing', resultRowState: 'reward-group-rolled' },
      steps: [
        ...REWARD_RESULTS_STEPS,
        { selector: `${RESULT_GROUP('sm-r-horseshoe-draws')} [data-recipe-group-repeats]` },
        { selector: RESULT_GROUP('sm-r-horseshoe-draws'), scroll: true },
      ],
      expectView: 'recipe-edit',
      expectSelector:
        `${RESULT_GROUP('sm-r-horseshoe-draws')}:has([data-recipe-group-selection]) ` +
        '[data-recipe-group-repeats="repeats"]',
      expectCenterHit: `${RESULT_GROUP('sm-r-horseshoe-draws')} [data-recipe-group-repeats]`,
      // The drawing's quiet status button: 26px on no edge, a `···` mark before its word.
      expectLayout: {
        controls: [
          {
            selector: `${RESULT_GROUP('sm-r-horseshoe-draws')} [data-recipe-group-repeats]`,
            styles:
              'height: 26px; border-top-left-radius: 7px; border-top-color: transparent; ' +
              'color: var(--fab-text-secondary); font-size: 10.5px; font-weight: 500',
          },
          {
            selector: `${RESULT_GROUP('sm-r-horseshoe-draws')} [data-recipe-group-repeats] > i.fa-ellipsis`,
            styles: 'font-size: 11px',
          },
        ],
      },
      expectNoHorizontalOverflow: RESULT_GROUP('sm-r-horseshoe-draws'),
      ...(position && { position }),
      kinds: ['manager', 'recipes', ...(position ? ['responsive'] : [])],
      sourceMatches: [...GROUP_SOURCES],
    })
  ),
  // A ladder the GM has broken, typed through the cells: an overlap in the one-of-two draw and a
  // backwards range in the up-to-two draw, each reason across its member's row, at full width and
  // at the declared floor. The last step leaves the field, which is when a reason is stated.
  ...[
    { suffix: '', position: null },
    { suffix: '-narrow', position: { width: 1024, height: 640 } },
  ].map(({ suffix, position }) =>
    managerCase({
      id: `manager-recipe-edit-results-group-rolled-overlap${suffix}`,
      label: `Manager — Recipe edit results, an overlapping and a backwards selection range${suffix ? ', at the declared floor' : ''}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-smithing', resultRowState: 'reward-group-rolled' },
      steps: [
        ...REWARD_RESULTS_STEPS,
        {
          selector: `${GROUP_MEMBER('sm-r-horseshoe-draw', 2)} [data-recipe-range="from"]`,
          fill: '2',
        },
        {
          selector: `${GROUP_MEMBER('sm-r-horseshoe-draws', 3)} [data-recipe-range="from"]`,
          fill: '9',
        },
        { selector: `${RESULT_GROUP('sm-r-horseshoe-draws')} [data-recipe-group-help]` },
        { selector: RESULT_GROUP('sm-r-horseshoe-draw'), scroll: true },
      ],
      expectView: 'recipe-edit',
      expectSelector:
        `.manager-recipe-ingredient-set-groups:has(${RESULT_GROUP('sm-r-horseshoe-draw')} ` +
        '[data-recipe-range-problem]) ' +
        `${RESULT_GROUP('sm-r-horseshoe-draws')} [data-recipe-range][aria-invalid="true"]`,
      expectNoHorizontalOverflow: RESULT_GROUP('sm-r-horseshoe-draw'),
      ...(position && { position }),
      kinds: ['manager', 'recipes', ...(position ? ['responsive'] : [])],
      sourceMatches: [...GROUP_SOURCES],
    })
  ),
  // A rolled group with no selection roll and no ranges, reached by steps alone: the Validation
  // tab lists the selection and the ranges as their own problems.
  managerCase({
    id: 'manager-recipe-edit-validation-choice-group',
    label: 'Manager — Recipe edit validation, a rolled choice of rewards left incomplete',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-craft' },
    steps: [
      ...REWARD_RESULTS_STEPS,
      ...CONVERT_ROW('[data-recipe-set]', 1, 'component'),
      { selector: '[data-recipe-result-group] [data-recipe-group-chooser="rolled"]' },
      { selector: '#recipe-tab-validation' },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-tab="validation"]:has([data-issue="choiceGroupSelection"]) ' +
      '[data-issue="choiceGroupRanges"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...GROUP_SOURCES],
  }),
  // A result listed twice under one id, which save refuses: the Validation tab blocks on it.
  managerCase({
    id: 'manager-recipe-edit-validation-duplicate-result',
    label: 'Manager — Recipe edit validation, a result id repeated in a set',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-duplicate' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="sm-r-horseshoe"]' },
      { selector: '#recipe-tab-validation' },
    ],
    expectView: 'recipe-edit',
    expectSelector: '[data-recipe-tab="validation"] [data-issue="resultDuplicate"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...GROUP_SOURCES],
  }),
  // A failed check's reserved set holds a choice group on the same terms as any other set.
  managerCase({
    id: 'manager-recipe-edit-results-group-failure-role',
    label: 'Manager — Recipe edit results, a choice group in the failed-check set',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-alchemy' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="al-r-elixir"]' },
      { selector: '#recipe-tab-results' },
      ...CONVERT_ROW(FAILURE_SET, 1, 'component'),
      { selector: `${FAILURE_SET} [data-recipe-group-chooser="rolled"]` },
    ],
    expectView: 'recipe-edit',
    expectSelector: `${FAILURE_SET} [data-recipe-result-group] [data-recipe-range-cell]`,
    expectNoHorizontalOverflow: FAILURE_SET,
    kinds: ['manager', 'recipes'],
    sourceMatches: [...GROUP_SOURCES],
  }),
  // A knowledge result on a Smithing whose learned recipes no player sees: drawn read-only, saying why.
  managerCase({
    id: 'manager-recipe-edit-results-learning-off',
    label: 'Manager — Recipe edit results, a knowledge reward where learning is not observable',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-kinds' },
    steps: [
      ...REWARD_RESULTS_STEPS,
      { selector: '[data-recipe-knowledge-hint="learning-off"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-result-item]:has([data-recipe-knowledge-disabled]) ' +
      '[data-recipe-knowledge-hint="learning-off"]',
    expectNoHorizontalOverflow: '.manager-recipe-ingredient-set-groups',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...REWARD_SOURCES],
  }),
  // A knowledge result teaching a recipe Smithing no longer holds: named missing, with its remove.
  managerCase({
    id: 'manager-recipe-edit-results-missing-recipe',
    label: 'Manager — Recipe edit results, a knowledge reward whose recipe is gone',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', resultRowState: 'reward-missing' },
    steps: [
      ...REWARD_RESULTS_STEPS,
      {
        selector:
          '[data-recipe-result-item]:has([data-recipe-option-missing]) [data-recipe-knowledge-hint]',
        scroll: true,
      },
    ],
    expectView: 'recipe-edit',
    expectSelector:
      '[data-recipe-result-item]:has([data-recipe-option-missing="sm-r-retired-lore"]) ' +
      '[data-recipe-remove="result-item"]',
    expectCenterHit:
      '[data-recipe-result-item]:has([data-recipe-option-missing]) [data-recipe-remove="result-item"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...REWARD_SOURCES],
  }),
  managerCase({
    id: 'manager-multistep-disable-confirm',
    label: 'Manager — Multistep disable confirm',
    smokeLabels: ['manager-multistep-disable-confirm'],
    reaches: 'exact',
    // `dialog: 'open'` leaves DialogV2 standing and unresolved: the confirmation is the state, not what follows it.
    query: { dialog: 'open' },
    steps: [
      'System Overview',
      { selector: '#system-tab-settings' },
      { selector: '.manager-feature-tile[data-feature-key="multiStepRecipes"] button' },
    ],
    expectView: 'system-edit',
    // The dialog is the state, so `expectView` alone would be satisfied by a silently no-oping toggle's screen.
    expectSelector: '.application.dialog',
    kinds: ['manager', 'recipes'],
    // Matches the screen it renders.
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-collapsed',
    label: 'Manager — Recipe edit collapsed',
    smokeLabels: ['manager-recipe-edit-collapsed'],
    // The collapsed editor: a read-only steps card and its note whenever `!multiStepEnabled && steps.length > 1`.
    reaches: 'exact',
    query: { system: 'lab-jewelry' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="jw-r-circlet"]' },
      { selector: '#recipe-tab-overview' },
      { selector: '[data-recipe-section="collapsed-steps"]', scroll: true },
    ],
    expectView: 'recipe-edit',
    // The routing card draws the final step alone.
    expectSelector: '[data-recipe-section="routing"] [data-recipe-routing-scope="jw-step-chase"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // On the tabs a collapsed chain empties, its note is lede text in the heading block.
  ...[
    ['manager-recipe-edit-ingredients-collapsed', 'ingredients', 'data-recipe-collapsed-note'],
    ['manager-recipe-edit-results-collapsed', 'results', 'data-recipe-collapsed-results-note'],
  ].map(([id, tab, note]) =>
    managerCase({
      id,
      label: `Manager — Recipe edit ${tab} collapsed`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-jewelry' },
      steps: [
        'Crafting',
        { selector: '[data-recipe-edit="jw-r-circlet"]' },
        { selector: `#recipe-tab-${tab}` },
      ],
      expectView: 'recipe-edit',
      expectSelector: `[data-recipe-tab="${tab}"] [data-tab-heading] [${note}]`,
      kinds: ['manager', 'recipes'],
      sourceMatches: [
        /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
        /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      ],
    })
  ),
  managerCase({
    id: 'manager-recipe-edit-results-progressive',
    label: 'Manager — Recipe edit results progressive',
    smokeLabels: ['manager-recipe-edit-results-progressive'],
    // Progressive Results is a system-mode fact, so its ordered stage list can only be photographed on that system.
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-grind"]' },
      { selector: '#recipe-tab-results' },
    ],
    expectView: 'recipe-edit',
    // The roll-budget strip states that no stage offers a choice, and no stage converts.
    expectSelector:
      '[data-recipe-tab="results"]:has([data-recipe-info-strip]):not(:has(.manager-recipe-or-trigger))',
    // The stage row's Edit link sits in the requirement row's trailing controls.
    expectCenterHit: '[data-recipe-result-row] [data-recipe-result-edit]',
    expectLayout: STAGE_RESULT_GEOMETRY,
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      STAGE_COMPLICATION_LIST_MATCH,
      PROGRESSIVE_STAGE_LIST_MATCH,
    ],
  }),
  // A progressive set's adder appends an unnamed stage, whose name field takes focus.
  managerCase({
    id: 'manager-recipe-edit-results-progressive-adder',
    label: 'Manager — Recipe edit results progressive, a stage added',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="hb-r-grind"]' },
      { selector: '#recipe-tab-results' },
      { selector: '[data-recipe-set] [data-recipe-add="result-item"]' },
    ],
    expectView: 'recipe-edit',
    expectSelector: `${STAGE_ROWS} [data-recipe-option-search]:focus`,
    expectLayout: STAGE_RESULT_GEOMETRY,
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
      PROGRESSIVE_STAGE_LIST_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-alchemy',
    label: 'Manager — Recipe edit results alchemy',
    smokeLabels: ['manager-recipe-edit-results-alchemy'],
    // Alchemy Results: an authored success set plus the reserved failed-check set the recipe opted into.
    reaches: 'exact',
    query: { system: 'lab-alchemy' },
    steps: [
      'Crafting',
      { selector: '[data-recipe-edit="al-r-elixir"]' },
      { selector: '#recipe-tab-results' },
    ],
    expectView: 'recipe-edit',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipeEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe\//,
    ],
  }),
  // The two-slot editor at the declared floor: both reserved slots, neither overflowing.
  managerCase({
    id: 'manager-recipe-edit-results-alchemy-narrow',
    label: 'Manager — Recipe edit results alchemy, the reserved pair at the declared floor',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-alchemy', 'al-r-elixir', null),
    expectView: 'recipe-edit',
    expectSelector: `${FAILURE_SET}.is-danger .fabricate-set-card-name.is-static`,
    expectNoHorizontalOverflow: '[data-recipe-result-alchemy-simple]',
    position: { width: 1024, height: 640 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [...SET_SOURCES],
  }),
  // The failure-results opt-in, off on a recipe with no failure set.
  managerCase({
    id: 'manager-recipe-edit-results-failure-optin',
    label: 'Manager — Recipe edit results, the failure-results toggle off',
    smokeLabels: [],
    reaches: 'beyond',
    ...FAILURE_RESULTS('lab-alchemy', 'al-r-smokestick', null, SCROLL_TO(FAILURE_TOGGLE_CARD)),
    expectView: 'recipe-edit',
    expectSelector: `[data-recipe-result-alchemy-simple]:not(:has(${FAILURE_POLICY})):not(:has(${FAILURE_SET})) ${FAILURE_TOGGLE_CARD}.is-off ${FAILURE_TOGGLE}:not(:disabled)`,
    expectCenterHit: FAILURE_TOGGLE,
    kinds: ['manager', 'recipes'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-failure-optin-on',
    label: 'Manager — Recipe edit results, the failure-results toggle on and its empty set',
    smokeLabels: [],
    reaches: 'beyond',
    ...FAILURE_RESULTS(
      'lab-alchemy',
      'al-r-smokestick',
      null,
      SCROLL_TO(FAILURE_TOGGLE_CARD),
      CLICK(FAILURE_TOGGLE),
      SCROLL_TO(FAILURE_TOGGLE_CARD)
    ),
    expectView: 'recipe-edit',
    expectSelector: `[data-recipe-result-alchemy-simple]:has(${FAILURE_TOGGLE_CARD}.is-on) ${FAILURE_SET}.is-reserved:not(:has([data-recipe-result-empty])):not(:has(.fabricate-set-card-body)) [data-recipe-failure-set-note="optional"]`,
    expectCenterHit: [FAILURE_TOGGLE, '[data-recipe-failure-set-note="optional"]'],
    kinds: ['manager', 'recipes'],
    sourceMatches: [...SET_SOURCES],
  }),
  // Karrun Forgecraft produces nothing on a failed check, so the toggle cannot add the set.
  managerCase({
    id: 'manager-recipe-edit-results-failure-policy-never',
    label: 'Manager — Recipe edit results, the failure-results toggle a never policy disables',
    smokeLabels: [],
    reaches: 'beyond',
    ...FAILURE_RESULTS('lab-smithing', 'sm-r-shield', null, SCROLL_TO(FAILURE_POLICY)),
    expectView: 'recipe-edit',
    expectSelector: `[data-recipe-result-alchemy-simple]:has(${FAILURE_POLICY}) ${FAILURE_TOGGLE_CARD}.is-off ${FAILURE_TOGGLE}:disabled`,
    expectCenterHit: [FAILURE_TOGGLE, FAILURE_CHECKS],
    kinds: ['manager', 'recipes'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-failure-policy-never-checks',
    label: 'Manager — Recipe edit results, the failure-results callout opening the crafting check',
    smokeLabels: [],
    reaches: 'beyond',
    ...FAILURE_RESULTS(
      'lab-smithing',
      'sm-r-shield',
      null,
      SCROLL_TO(FAILURE_POLICY),
      CLICK(FAILURE_CHECKS)
    ),
    expectView: 'checks-crafting',
    kinds: ['manager', 'recipes', 'checks'],
    sourceMatches: [...SET_SOURCES],
  }),
  // A failure set kept under a never policy: the note above the toggle, the callout below it.
  managerCase({
    id: 'manager-recipe-edit-results-failure-policy-never-present',
    label:
      'Manager — Recipe edit results, a failure set a never policy keeps, at the declared floor',
    smokeLabels: [],
    reaches: 'beyond',
    ...FAILURE_RESULTS(
      'lab-alchemy',
      'al-r-elixir',
      'failure-policy-never',
      SCROLL_TO(FAILURE_TOGGLE_CARD)
    ),
    expectView: 'recipe-edit',
    expectSelector: `[data-recipe-result-alchemy-simple]:has(${FAILURE_SET} [data-recipe-failure-set-note="policy"]):has(${FAILURE_POLICY} ${FAILURE_CHECKS}) ${FAILURE_TOGGLE_CARD}.is-on ${FAILURE_TOGGLE}:not(:disabled)`,
    expectCenterHit: [FAILURE_TOGGLE, FAILURE_CHECKS, '[data-recipe-failure-set-note="policy"]'],
    expectNoHorizontalOverflow: '[data-recipe-result-alchemy-simple]',
    position: { width: 1024, height: 640 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [...SET_SOURCES],
  }),
  // Routed by ingredients: the gold route also reaches the Ring, so the Ring names two
  // sources and says it is shared, and nothing reaches the Amulet.
  managerCase({
    id: 'manager-recipe-edit-results-routed-shared',
    label: 'Manager — Recipe edit results, a result set two ingredient sets share',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-jewelry', 'jw-r-cast', 'routed-shared'),
    expectView: 'recipe-edit',
    expectSelector: `${RESULT_SET('jw-grp-ring')}:has([data-route-sources-chip="jw-set-gold"]) .fabricate-set-card-note`,
    expectContained: [
      {
        container: RESULT_SET('jw-grp-amulet'),
        target: `${RESULT_SET('jw-grp-amulet')} [data-route-sources-unreachable]`,
      },
    ],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-routed-shared-narrow',
    label:
      'Manager — Recipe edit results, a shared result set at the declared floor with a long source',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-jewelry', 'jw-r-cast', 'routed-shared-long'),
    expectView: 'recipe-edit',
    expectSelector: `${RESULT_SET('jw-grp-ring')} [data-route-sources-chip="jw-set-silver"][title]`,
    expectNoHorizontalOverflow: '[data-recipe-tab="results"]',
    position: { width: 1024, height: 640 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-routed-unreachable',
    label: 'Manager — Recipe edit results, a result set nothing routes to',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-jewelry', 'jw-r-cast', 'routed-unreachable'),
    expectView: 'recipe-edit',
    expectSelector: `${RESULT_SET('jw-grp-brooch')}.is-warning [data-route-sources-unreachable]`,
    expectCenterHit: `${RESULT_SET('jw-grp-brooch')} [data-route-sources-assign]`,
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-results-routed-default',
    label: 'Manager — Recipe edit results, two ingredient sets reaching a result set by default',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-jewelry', 'jw-r-cast', 'routed-default'),
    expectView: 'recipe-edit',
    expectSelector: `${RESULT_SET('jw-grp-ring')} [data-route-sources-chip="jw-set-gold"] .fabricate-route-sources-hint`,
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  // Assign open over every ingredient set, each saying where it routes today.
  managerCase({
    id: 'manager-recipe-edit-results-routed-assign',
    label: 'Manager — Recipe edit results, Assign open on a result set nothing routes to',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-jewelry', resultRowState: 'routed-unreachable' },
    steps: [
      ...ROUTED_RESULTS('lab-jewelry', 'jw-r-cast', null).steps,
      // The seed puts the unreachable Brooch first, so the portaled panel opens inside the frame.
      { selector: `${RESULT_SET('jw-grp-brooch')} [data-route-sources-assign]` },
    ],
    expectView: 'recipe-edit',
    // Two claims a closed-state frame fails: the panel is portaled onto the manager frame, and its
    // rows say where each set routes today.
    expectSelector:
      '.fabricate-manager > .fabricate-route-sources-popover [role="option"] .manager-travel-option-meta',
    expectContained: [
      { container: '.fabricate-manager', target: '.fabricate-route-sources-popover' },
    ],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES, ...ANCHORED_POPOVER_SOURCES],
  }),
  // Routed by check: a set still lists a tier the policy no longer offers and one no longer defined.
  managerCase({
    id: 'manager-recipe-edit-results-routed-check-stale',
    label: 'Manager — Recipe edit results, listed tiers that do not route, struck',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-runework', 'rw-r-blade', 'routed-check-stale'),
    expectView: 'recipe-edit',
    expectSelector: `${RESULT_SET('rw-grp-standard')}:has([data-route-sources-chip="rw-retired"][data-route-sources-struck]) [data-route-sources-chip="rw-ruined"][data-route-sources-struck][title="Ruined, does not route"]`,
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  // No tier is a Success and failed checks produce nothing: the longest hint wraps inside its line.
  managerCase({
    id: 'manager-recipe-edit-results-routed-check-policy-hint-narrow',
    label: 'Manager — Recipe edit results, the failure-policy hint at the declared floor',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTED_RESULTS('lab-runework', 'rw-r-blade', 'routed-check-no-success'),
    expectView: 'recipe-edit',
    expectSelector: `${RESULT_SET('rw-grp-standard')} [data-route-sources-hint]`,
    expectNoHorizontalOverflow: `${RESULT_SET('rw-grp-standard')} [data-route-sources-line]`,
    position: { width: 1024, height: 640 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [...SET_SOURCES],
  }),
  // A result set's kebab open: its Remove, portaled onto the manager frame and on top.
  ...[
    ['manager-recipe-edit-results-set-menu', 'a result set’s menu open', undefined],
    [
      'manager-recipe-edit-results-set-menu-narrow',
      'a result set’s menu open at the declared floor',
      { width: 1024, height: 640 },
    ],
  ].map(([id, what, position]) =>
    managerCase({
      id,
      label: `Manager — Recipe edit results, ${what}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-jewelry' },
      steps: [
        ...ROUTED_RESULTS('lab-jewelry', 'jw-r-cast', null).steps,
        // The first card, so the portaled menu opens inside the frame rather than off a card below the fold.
        { selector: `${RESULT_SET('jw-grp-ring')} [data-set-card-actions]` },
      ],
      expectView: 'recipe-edit',
      expectSelector:
        '.fabricate-manager > .fabricate-action-menu-panel [data-menu-item="remove-result-set"]',
      expectCenterHit: '.fabricate-action-menu-panel [data-menu-item="remove-result-set"]',
      ...(position && { position }),
      kinds: position ? ['manager', 'recipes', 'responsive'] : ['manager', 'recipes'],
      sourceMatches: [...SET_SOURCES, ...ANCHORED_POPOVER_SOURCES],
    })
  ),
  // The Overview's routing card, routed by ingredients: the gold route shares the
  // Ring with the silver one, and both adders close the list.
  managerCase({
    id: 'manager-recipe-edit-overview-routing-ingredients',
    label: 'Manager — Recipe edit overview, routing by ingredient set with a shared result set',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTING_OVERVIEW('lab-jewelry', 'jw-r-cast', 'routed-shared'),
    expectView: 'recipe-edit',
    expectSelector:
      `${ROUTING_CARD}:has([data-recipe-routing-add="ingredientSet"]):has(${ROW('set:jw-set-silver')}:has-text("shared · 2")) ` +
      `${ROW('set:jw-set-gold')}:has-text("shared · 2")`,
    expectLayout: ROUTING_GEOMETRY(),
    expectCenterHit: [...ROUTING_HITS],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-overview-routing-default',
    label: 'Manager — Recipe edit overview, two ingredient sets routed by default',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTING_OVERVIEW('lab-jewelry', 'jw-r-cast', 'routed-default'),
    expectView: 'recipe-edit',
    expectSelector:
      `${ROUTING_CARD}:has(${ROW('set:jw-set-silver')} .fabricate-routing-overview-marker:has-text("default")) ` +
      `${ROW('set:jw-set-gold')} .fabricate-routing-overview-marker:has-text("default")`,
    expectLayout: ROUTING_GEOMETRY(),
    expectCenterHit: [...ROUTING_HITS, ...DURATION_HITS],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  // Routed by check on fixed tiers: a shared pair, the gap at 15, Rough below the Standard minimum
  // and the failure tier the policy forbids, at full size and at the declared floor.
  ...[
    ['manager-recipe-edit-overview-routing-check', 'routing by check on fixed tiers', undefined],
    [
      'manager-recipe-edit-overview-routing-check-narrow',
      'routing by check at the declared floor',
      { width: 1024, height: 640 },
    ],
  ].map(([id, what, position]) =>
    managerCase({
      id,
      label: `Manager — Recipe edit overview, ${what}`,
      smokeLabels: [],
      reaches: 'beyond',
      ...ROUTING_OVERVIEW('lab-runework', 'rw-r-blade', 'routing-fixed', 'tier:rw-ruined'),
      expectView: 'recipe-edit',
      expectSelector:
        `${ROUTING_CARD}:has(${ROW('tier:rw-fine')}:has-text("shared · 2"))` +
        `:has(${ROW('tier:rw-rough')}[data-routing-overview-blocked="below-minimum"])` +
        `:has(${ROW('tier:rw-ruined')}[data-routing-overview-blocked="policy"]) ` +
        `${ROW('gap:15')} [data-routing-gap-action]`,
      expectLayout: ROUTING_GEOMETRY(),
      expectCenterHit: [...ROUTING_HITS, `${ROUTING_CARD} [data-routing-gap-action]`],
      ...(position && { position, expectNoHorizontalOverflow: ROUTING_CARD }),
      kinds: position
        ? ['manager', 'recipes', 'responsive']
        : ['manager', 'recipes', 'resolution-mode'],
      sourceMatches: [...SET_SOURCES],
    })
  ),
  managerCase({
    id: 'manager-recipe-edit-overview-routing-check-permitted',
    label: 'Manager — Recipe edit overview, a failure tier routed only on a forced failure',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTING_OVERVIEW('lab-runework', 'rw-r-blade', 'routing-fixed-permitted', 'tier:rw-ruined'),
    expectView: 'recipe-edit',
    expectSelector:
      `${ROUTING_ROW('tier:rw-ruined')}[data-routing-overview-kind="source"]:has-text("Awards nothing") ` +
      '.fabricate-routing-overview-marker:has-text("only on a forced failure")',
    expectLayout: ROUTING_GEOMETRY(),
    expectCenterHit: [...ROUTING_HITS],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  // No row holds marker text, so the card draws no marker column and each select ends at the row's padding.
  managerCase({
    id: 'manager-recipe-edit-overview-routing-distinct',
    label: 'Manager — Recipe edit overview, each tier routed to its own result set',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTING_OVERVIEW('lab-runework', 'rw-r-blade', 'routing-distinct', 'tier:rw-ruined'),
    expectView: 'recipe-edit',
    expectSelector: `${ROUTING_CARD}:not(:has(.fabricate-routing-overview-markers)) ${ROW('tier:rw-masterwork')}`,
    expectLayout: {
      containerSelector: `${ROUTING_CARD} .fabricate-routing-overview-list`,
      oneLineRows: `${ROUTING_CARD} .fabricate-routing-overview-row`,
      alignedLeft: `${ROUTING_CARD} .fabricate-routing-overview-target`,
    },
    expectCenterHit: [...ROUTING_HITS],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  // Multi-step: the first step routes by default under the fallback note, and the second borrows
  // the recipe's result sets read-only beneath its own note.
  managerCase({
    id: 'manager-recipe-edit-overview-routing-multistep',
    label: 'Manager — Recipe edit overview, a routed step and a borrowing step',
    smokeLabels: [],
    reaches: 'beyond',
    ...ROUTING_OVERVIEW('lab-runework', 'rw-r-blade', 'routing-multistep'),
    expectView: 'recipe-edit',
    expectSelector:
      `${ROUTING_CARD}:has([data-recipe-routing-scope="rw-step-forge"] > h4 + .fabricate-routing-overview [data-recipe-routing-fallback-note])` +
      ' [data-recipe-routing-scope="rw-step-etch"] > h4 + .fabricate-routing-overview [data-recipe-routing-borrowed-note]',
    expectLayout: ROUTING_GEOMETRY('[data-recipe-routing-scope="rw-step-forge"]'),
    expectCenterHit: [...ROUTING_HITS],
    kinds: ['manager', 'recipes', 'resolution-mode'],
    sourceMatches: [...SET_SOURCES],
  }),
  managerCase({
    id: 'manager-recipe-edit-access-rail',
    label: 'Manager — Recipe edit access rail',
    smokeLabels: ['manager-recipe-edit-access-rail', 'manager-access-view'],
    reaches: 'exact',
    query: { system: 'lab-alchemy' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-access' }],
    expectView: 'access',
    kinds: ['manager', 'access'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/AccessTabView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/GrantAccessInspector\.svelte$/,
      // The manager router and the Crafting entry model, as `manager-books-scrolls-normal` records.
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/crafting\/craftingNav\.js$/,
      RECIPE_ACCESS_ROSTER_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-recipe-edit-access-inspector',
    label: 'Manager — Recipe access inspector, a recipe selected',
    // The inspector no frame filled.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-alchemy' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-access' },
      { selector: '[data-access-row="al-r-elixir"]' },
    ],
    expectView: 'access',
    // The inspector's characters roster, not its root: the root renders in both branches and would pass over the empty state.
    expectSelector: '[data-access-inspector] [data-access-roster="characters"]',
    kinds: ['manager', 'access'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/AccessTabView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/GrantAccessInspector\.svelte$/,
      RECIPE_ACCESS_ROSTER_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-access-recipe-selected',
    label: 'Manager — Recipe access rosters for a selected recipe',
    // The populated half of the access inspector.
    reaches: 'beyond',
    smokeLabels: [],
    // `lab-alchemy` is `restricted`, which is what renders the Access rail entry, and `al-r-elixir` is on the resting page.
    query: { system: 'lab-alchemy' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-access' },
      { selector: '[data-access-row="al-r-elixir"]' },
    ],
    expectView: 'access',
    // The populated branch, proved by an element only it has: the empty branch draws an `EmptyState` and nothing else.
    expectSelector:
      '.fabricate-manager [data-access-inspector]:has([data-access-summary])' +
      ' [data-access-roster="characters"] [data-access-character-row]',
    kinds: ['manager', 'access'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/AccessTabView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/GrantAccessInspector\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/RosterRow\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-access-recipe-roster-paged',
    label: 'Manager — Recipe access players roster paged',
    // The roster's pager, which no case could reach.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-alchemy', manyPlayers: '1' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-access' },
      { selector: '[data-access-row="al-r-elixir"]' },
    ],
    expectView: 'access',
    // A full page of six, which is the paged state stated as something the DOM can answer.
    expectSelector:
      '.fabricate-manager [data-access-inspector] [data-access-roster="players"]' +
      ' .manager-access-roster-rows [data-access-player-row]:nth-child(6)',
    kinds: ['manager', 'access'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/AccessTabView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/GrantAccessInspector\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/RosterRow\.svelte$/,
      // No `Pagination.svelte` pattern, though this frame is the registry's only paged roster.
    ],
  }),
  managerCase({
    id: 'manager-access-recipe-roster-no-match',
    label: 'Manager — Recipe access players roster no match',
    // The per-roster no-match line: a roster of one has nothing a query can miss that the screen does not show.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-alchemy', manyPlayers: '1' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-access' },
      { selector: '[data-access-row="al-r-elixir"]' },
      { selector: '[data-access-roster-search="players"]', fill: ACCESS_ROSTER_SEARCH_MISS_TERM },
    ],
    expectView: 'access',
    // Both rosters, because the claim is that one of them missed.
    expectSelector:
      '.fabricate-manager [data-access-inspector]' +
      ':has([data-access-roster="characters"] [data-access-character-row])' +
      ' [data-access-roster="players"] [data-access-roster-empty="players"]',
    kinds: ['manager', 'access'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/AccessTabView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/GrantAccessInspector\.svelte$/,
      // No `EmptyState.svelte` pattern: it is a broad signal, so the pattern could never be consulted.
    ],
  }),
  // The Ironworks recipe Overview's Counters table, header chip, subline and callout.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative',
    label: 'Manager — Recipe edit iterative counters',
    reaches: 'window',
    smokeLabels: ['manager-recipe-edit-iterative'],
    recipeId: 'iw-r-blade',
    expectSelector:
      '.fabricate-manager:has([data-recipe-edit-status="ready"]):has([data-recipe-mode-callout="iterative"]) ' +
      `${COUNTER_ROW('heat')} [data-iterative-counter-start="heat"]`,
    expectCenterHit: [
      STEP_MODE_OPTION,
      `${COUNTER_ROW('heat')} [data-iterative-counter-visible]`,
      `${COUNTER_ROW('heat')} [data-iterative-counter-remove]`,
      '[data-recipe-edit-heading] [data-recipe-edit-status="ready"]',
    ],
    expectLayout: { containerSelector: COUNTERS_CARD, oneLineRows: FIXED_START },
  }),
  // The documentation's twin of the window case above: the same state, as a frame the docs may show.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-docs',
    label: 'Manager — Recipe edit iterative counters (documentation frame)',
    recipeId: 'iw-r-blade',
    expectSelector:
      '.fabricate-manager:has([data-recipe-mode-callout="iterative"])' +
      `:has(${COUNTER_ROW('heat')} [data-iterative-counter-start="heat"]) ` +
      '[data-recipe-edit-heading] [data-recipe-edit-status="ready"]',
    expectCenterHit: [
      STEP_MODE_OPTION,
      `${COUNTER_ROW('heat')} [data-iterative-counter-visible]`,
      `${COUNTER_ROW('heat')} [data-iterative-counter-remove]`,
      '[data-recipe-edit-heading] [data-recipe-edit-status="ready"]',
    ],
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-counters-empty',
    label: 'Manager — Recipe edit iterative counters empty',
    recipeId: 'iw-r-ingot',
    expectSelector: `${COUNTERS_CARD} [data-iterative-counters-add-all]:not([disabled])`,
    expectCenterHit: `${COUNTERS_CARD} [data-iterative-counters-add-all]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-counters-no-library',
    label: 'Manager — Recipe edit iterative counters, no library',
    recipeId: 'iw-r-ingot',
    recipes: 'noLibrary',
    expectSelector: `${COUNTERS_CARD} [data-iterative-counters-add-all][disabled] ~ [data-iterative-counters-note] [data-iterative-counters-open]`,
    expectCenterHit: `${COUNTERS_CARD} [data-iterative-counters-open]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-counters-bounds',
    label: 'Manager — Recipe edit iterative counters, bounds and formula',
    recipeId: 'iw-r-hinge',
    expectSelector:
      `.fabricate-manager:has(${COUNTER_ROW('temper')} [data-iterative-counter-bound="max"][data-iterative-counter-limit="global"])` +
      `:has(${COUNTER_ROW('slag')} [data-iterative-counter-bound="min"][data-iterative-counter-limit="none"]) ` +
      `${COUNTER_ROW('slag')} [data-recipe-option-formula]`,
    expectCenterHit: `${COUNTER_ROW('slag')} [data-recipe-option-formula]`,
    expectLayout: FIXED_START_GEOMETRY,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-counters-bad-bounds',
    label: 'Manager — Recipe edit iterative counters, bad bounds',
    recipeId: 'iw-r-rivet',
    expectSelector:
      `.fabricate-manager:has(${COUNTER_ROW('heat')} [data-issue-code="iterativeBoundsInverted"])` +
      `:has(${COUNTER_ROW('temper')} [data-issue-code="iterativeStartOutOfBounds"]) ` +
      `${COUNTER_ROW('slag')} [data-issue-code="iterativeInvalidNumber"]`,
    expectCenterHit: `${COUNTER_ROW('heat')} [data-iterative-counter-min][aria-invalid="true"]`,
    expectLayout: FIXED_START_GEOMETRY,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-counters-all-used',
    label: 'Manager — Recipe edit iterative counters, every counter used',
    recipeId: 'iw-r-hinge',
    steps: [{ selector: `${COUNTERS_CARD} [data-iterative-counters-note]`, scroll: true }],
    expectSelector: `${COUNTERS_CARD}:has([data-iterative-counter-add][disabled]) [data-iterative-counters-note]`,
    expectCenterHit: `${COUNTERS_CARD} [data-iterative-counters-open]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-counter-unknown',
    label: 'Manager — Recipe edit iterative counter not in the library',
    recipeId: 'iw-r-nail',
    expectSelector: `${COUNTER_ROW('rust')} [data-issue-code="iterativeUnknownCounter"] ~ [data-iterative-counter-create]`,
    expectCenterHit: [
      `${COUNTER_ROW('rust')} [data-iterative-counter-create]`,
      `${COUNTER_ROW('rust')} [data-iterative-counter-remove]`,
    ],
    expectLayout: FIXED_START_GEOMETRY,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-narrow',
    label: 'Manager — Recipe edit iterative counters at 880px',
    recipeId: 'iw-r-hinge',
    width: 880,
    expectSelector: `${COUNTERS_CARD} .fabricate-data-table-scroll [data-iterative-counter-row="heat"]`,
    expectCenterHit: [
      STEP_MODE_OPTION,
      `${COUNTER_ROW('heat')} [data-iterative-counter-start="heat"]`,
    ],
    // The table scrolls inside its frame, so the frame stays inside the card at 880px.
    expectContained: [{ container: COUNTERS_CARD, target: '.fabricate-data-table-scroll' }],
  }),
  // A single step's Working the recipe card.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-all',
    label: 'Manager — Recipe edit iterative step, all actions',
    recipeId: 'iw-r-blade',
    steps: [
      SCROLL_TO(STEP_CARD),
      { selector: `${STEP_CARD} [data-iterative-step-actions-mode="all"]` },
    ],
    expectSelector: `${STEP_CARD}:not(:has([data-iterative-step-actions])) [data-iterative-step-actions-count]`,
    expectCenterHit: `${STEP_CARD} [data-iterative-step-actions-mode="only"]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-only',
    label: 'Manager — Recipe edit iterative step, only these actions',
    recipeId: 'iw-r-blade',
    steps: [SCROLL_TO(`${STEP_CARD} [data-iterative-step-actions]`)],
    expectSelector: `${STEP_CARD} [data-iterative-step-actions] .manager-muted`,
    expectCenterHit: [ACTION_BOX('quench'), ACTION_BOX('strike')],
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-none',
    label: 'Manager — Recipe edit iterative step, no actions allowed',
    recipeId: 'iw-r-blade',
    steps: [
      SCROLL_TO(STEP_CARD),
      // The Blade allows Strike alone, so unticking it leaves the step none.
      { selector: ACTION_BOX('strike') },
      SCROLL_TO(`${STEP_CARD} [data-iterative-step-part="actions"]`),
    ],
    // The empty list is a blocking issue, so the header chip reads "1 blocking".
    expectSelector:
      '.fabricate-manager:has([data-recipe-edit-status="blocking"]) ' +
      `${STEP_CARD} [data-iterative-step-actions][data-invalid="true"]`,
    expectCenterHit: `${STEP_CARD} [data-iterative-step-actions]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-no-success-rule',
    label: 'Manager — Recipe edit iterative step, no success rule',
    recipeId: 'iw-r-blade',
    steps: [
      SCROLL_TO(STEP_CARD),
      { selector: `${STEP_END('success')} [data-rule-row-remove]` },
      SCROLL_TO(`${STEP_CARD} [data-iterative-step-part="ends"]`),
    ],
    expectSelector:
      `${STEP_CARD}:has(${STEP_END('failure')} [data-counter-rules-empty]):not(:has([data-recipe-step-issues])) ` +
      `${STEP_END('success')} [data-counter-rules-empty]`,
    expectCenterHit: `${STEP_END('success')} [data-rule-row-preset]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-rule-untracked',
    label: 'Manager — Recipe edit iterative step, rule on an untracked counter',
    recipeId: 'iw-r-blade',
    steps: [
      { selector: `${COUNTER_ROW('heat')} [data-iterative-counter-remove]` },
      SCROLL_TO(`${STEP_CARD} [data-iterative-step-part="ends"]`),
    ],
    expectSelector: `${STEP_END('success')} [data-counter-rule] [data-counter-rule-source][aria-invalid="true"]`,
    expectCenterHit: `${STEP_END('success')} [data-rule-row-remove]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-single-locked',
    label: 'Manager — Recipe edit iterative step, a single step with a lock',
    recipeId: 'iw-r-hinge',
    steps: [SCROLL_TO(`${STEP_CARD} [data-iterative-step-part="counters"]`)],
    expectSelector: `${STEP_CARD} [data-iterative-step-counter="temper"] [data-iterative-step-lock="temper"]:checked`,
  }),
  // A step's rest after its goal is met.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-rest',
    label: 'Manager — Recipe edit iterative step, a rest set and named',
    recipeId: 'iw-r-longsword',
    query: { system: 'lab-ironworks', iterative: 'workpiece', iterativeRecipes: 'previewRest' },
    steps: [SCROLL_TO(REST(STEP_ROW('iw-longsword-rough')))],
    expectSelector: `${REST(STEP_ROW('iw-longsword-rough'))}[data-has-rest] [data-iterative-rest-label]`,
    expectCenterHit: [
      `${REST(STEP_ROW('iw-longsword-rough'))} [data-iterative-rest-label] input`,
      `${REST(STEP_ROW('iw-longsword-rough'))} [data-iterative-rest-description] input`,
      `${REST(STEP_ROW('iw-longsword-rough'))} [data-recipe-duration-unit="days"] [data-stepper-decrement]`,
    ],
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-rest-unnamed',
    label: 'Manager — Recipe edit iterative step, a rest with no name',
    recipeId: 'iw-r-blade',
    steps: [
      SCROLL_TO(REST(STEP_CARD)),
      CLICK(`${REST(STEP_CARD)} [data-recipe-duration-unit="hours"] [data-stepper-increment]`),
    ],
    expectSelector: `${STEP_CARD} [data-iterative-rest-unnamed] .manager-iterative-fault.is-warning`,
    expectCenterHit: `${REST(STEP_CARD)} [data-iterative-rest-label] input`,
    sourceMatches: ITERATIVE_RECIPE_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-rest-none',
    label: 'Manager — Recipe edit iterative step, no rest',
    recipeId: 'iw-r-blade',
    steps: [SCROLL_TO(REST(STEP_CARD))],
    expectSelector: `${REST(STEP_CARD)}:not([data-has-rest]) [data-iterative-rest-label] input:disabled`,
    expectCenterHit: `${REST(STEP_CARD)} [data-recipe-duration-unit="days"] [data-stepper-increment]`,
    sourceMatches: ITERATIVE_RECIPE_SOURCES,
  }),
  // A step's Circumstances in this step.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-circumstances',
    label: 'Manager — Recipe edit iterative steps, circumstances in each step',
    recipeId: 'iw-r-sword',
    recipes: 'stepCircumstances',
    steps: [SCROLL_TO(`${STEP_ROW('iw-sword-heat')} [data-iterative-step-circumstances]`)],
    expectSelector: `${STEP_ROW('iw-sword-heat')} [data-iterative-step-circumstances] input[data-iterative-step-circumstance="normal"]:disabled:checked`,
    expectCenterHit: `${STEP_ROW('iw-sword-heat')} [data-iterative-step-circumstance="good"]`,
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-circumstances-single',
    label: 'Manager — Recipe edit iterative step, circumstances on a single step',
    recipeId: 'iw-r-blade',
    recipes: 'stepCircumstancesSingle',
    steps: [SCROLL_TO(`${STEP_CARD} [data-iterative-step-circumstances]`)],
    expectSelector: `${STEP_CARD} [data-iterative-step-circumstances="single"]`,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-no-circumstance',
    label: 'Manager — Recipe edit iterative steps, a later step allowing no circumstance',
    recipeId: 'iw-r-sword',
    recipes: 'stepNoCircumstance',
    steps: [SCROLL_TO(`${STEP_ROW('iw-sword-etch')} [data-iterative-step-circumstances]`)],
    expectSelector: `${STEP_ROW('iw-sword-etch')} [data-iterative-step-circumstances] [data-issue-code="iterativeStepNoCircumstance"]`,
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  // A multi-step recipe's Steps card.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-multistep',
    label: 'Manager — Recipe edit iterative steps, hide, lock and ends when',
    recipeId: 'iw-r-sword',
    steps: [SCROLL_TO(`${STEP_ROW('iw-sword-heat')} [data-iterative-step-part="counters"]`)],
    expectSelector:
      `${STEPS_CARD}:has([data-recipe-step-add]) [data-recipe-step-id="iw-sword-heat"]` +
      ':has([data-iterative-step-hide="slag"]:checked:disabled)' +
      `:has([data-iterative-step-lock="temper"]:checked) [data-iterative-step-never-shown]`,
    // The boxed success rule's cross, a control this frame shows beneath the counters.
    expectCenterHit: `${STEP_ROW('iw-sword-heat')} ${STEP_END('success')} [data-rule-row-remove]`,
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-step-issues',
    label: 'Manager — Recipe edit iterative steps, per-step issue chips',
    recipeId: 'iw-r-sword',
    steps: [SCROLL_TO(`${STEP_ROW('iw-sword-heat')} .fabricate-sortable-list-line`)],
    expectSelector:
      `${STEPS_CARD}:has([data-recipe-step-id="iw-sword-heat"] [data-recipe-step-issues="0"] .fa-circle-exclamation) ` +
      '[data-recipe-step-id="iw-sword-etch"] [data-recipe-step-issues="1"]',
    expectCenterHit: [
      `${STEP_ROW('iw-sword-heat')} [data-recipe-step-issues="0"]`,
      `${STEP_ROW('iw-sword-heat')} [data-recipe-step-delete]`,
    ],
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-enter-multistep',
    label: 'Manager — Recipe edit iterative, entering multi-step',
    recipeId: 'iw-r-blade',
    steps: [
      { selector: '[data-recipe-step-mode-option="multi"]' },
      SCROLL_TO(`${STEPS_CARD} [data-iterative-step-config]`),
      // The step card opens with its rest, so Add step sits below the fold until scrolled to.
      SCROLL_TO(`${STEPS_CARD} [data-recipe-step-add]`),
    ],
    expectSelector: `${STEPS_CARD} [data-recipe-step-id] [data-iterative-step-config] [data-counter-rule="0"]`,
    expectCenterHit: `${STEPS_CARD} [data-recipe-step-add]`,
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-collapse-confirm',
    label: 'Manager — Recipe edit iterative, collapse to one step',
    recipeId: 'iw-r-sword',
    steps: [{ selector: '[data-recipe-step-mode-option="single"]' }],
    // `dialog: 'open'` leaves the Collapse confirmation standing: the dialog is the state.
    query: {
      system: 'lab-ironworks',
      iterative: 'populated',
      iterativeRecipes: 'authoring',
      dialog: 'open',
    },
    expectSelector: '.application.dialog:has([data-action="yes"])',
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-multistep-off',
    label: 'Manager — Recipe edit iterative steps, multi-step turned off',
    recipeId: 'iw-r-sword',
    recipes: 'multiStepOff',
    steps: [SCROLL_TO(`${STEPS_CARD} [data-recipe-steps-multistep-off]`)],
    expectSelector: `${STEPS_CARD}:not(:has([data-recipe-step-add])) [data-recipe-steps-multistep-off]`,
    expectCenterHit: `${STEPS_CARD} [data-recipe-steps-open-settings]`,
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-steps-multi-narrow',
    label: 'Manager — Recipe edit iterative steps at 880px',
    recipeId: 'iw-r-sword',
    width: 880,
    steps: [SCROLL_TO(STEPS_CARD)],
    expectSelector: `${STEP_ROW('iw-sword-etch')} [data-recipe-step-issues="1"]`,
    expectCenterHit: `${STEP_ROW('iw-sword-etch')} [data-recipe-step-delete]`,
    expectLayout: {
      containerSelector: STEPS_CARD,
      oneLineRows: `${STEPS_CARD} .fabricate-sortable-list-line, ${STEPS_CARD} .fabricate-sortable-list-content`,
    },
    sourceMatches: ITERATIVE_STEPS_SOURCES,
  }),
  // A multi-step recipe's Ingredients tab opens every step's body, with no disclosure.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-ingredients-multistep',
    label: 'Manager — Recipe edit iterative ingredients, every step open',
    recipeId: 'iw-r-sword',
    steps: [{ selector: '#recipe-tab-ingredients' }],
    expectSelector:
      `${INGREDIENTS_TAB}:not(:has([data-sortable-disclosure], .fabricate-sortable-list-body[hidden]))` +
      `:has(${INGREDIENTS_STEP('iw-sword-heat')}) ${INGREDIENTS_STEP('iw-sword-etch')}`,
    expectCenterHit: `${INGREDIENTS_TAB} ${INGREDIENTS_STEP('iw-sword-heat')} [data-recipe-option] .manager-recipe-option-remove`,
    sourceMatches: [
      ...ITERATIVE_STEPS_SOURCES,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/RecipeIngredientsTab\.svelte$/,
    ],
  }),
  // An iterative recipe's Results, each set's Produced when lines.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-results',
    label: 'Manager — Recipe edit iterative results, produced when and the failure set',
    reaches: 'window',
    smokeLabels: ['manager-recipe-edit-iterative-results'],
    recipeId: 'iw-r-sword',
    steps: [OPEN_RESULTS, SCROLL_TO(`${RESULT_SET_ROW('g1-fail')} [data-produced-when-line="0"]`)],
    expectSelector:
      `${RESULTS_TAB}:has([data-iterative-result-set="g1"] [data-produced-when-line="0"]) ` +
      `[data-iterative-result-set="g1-fail"] [data-iterative-failure-set]`,
    expectCenterHit: [
      `${RESULT_SET_ROW('g1-fail')} [data-sortable-move="up"]`,
      `${RESULT_SET_ROW('g1-fail')} [data-sortable-grip]`,
      `${RESULT_SET_ROW('g1-fail')} [data-sortable-remove]`,
      `${RESULT_SET_ROW('g1-fail')} [data-produced-when-end="failure"]`,
      `${RESULT_SET_ROW('g1-fail')} [data-produced-when-remove="0"]`,
    ],
    sourceMatches: ITERATIVE_RESULTS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-results-never',
    label: 'Manager — Recipe edit iterative results, a set never produced',
    recipeId: 'iw-r-hinge',
    steps: [OPEN_RESULTS, SCROLL_TO(`${RESULT_SET_ROW('rg')} [data-produced-when-add]`)],
    expectSelector: `${RESULT_SET_ROW('rg')} [data-produced-when]:not(:has([data-produced-when-line])) .manager-iterative-fault.is-warning`,
    expectCenterHit: `${RESULT_SET_ROW('rg')} [data-produced-when-add]`,
    sourceMatches: ITERATIVE_RESULTS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-results-empty',
    label: 'Manager — Recipe edit iterative results, no result sets',
    recipeId: 'iw-r-blade',
    steps: [OPEN_RESULTS, CLICK(`${RESULT_SET_ROW('rg')} [data-sortable-remove]`)],
    expectSelector: `${RESULTS_TAB}:not(:has([data-iterative-result-set])) [data-iterative-results-empty]`,
    expectCenterHit: `${RESULTS_TAB} [data-recipe-add="result-set"]`,
    sourceMatches: ITERATIVE_RESULTS_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-results-narrow',
    label: 'Manager — Recipe edit iterative results at 880px',
    recipeId: 'iw-r-sword',
    width: 880,
    steps: [OPEN_RESULTS, SCROLL_TO(`${RESULT_SET_ROW('g1')} [data-produced-when-line="0"]`)],
    expectSelector: `${RESULT_SET_ROW('g1')} [data-produced-when-line="0"] [data-produced-when-counter]`,
    expectCenterHit: [
      `${RESULT_SET_ROW('g1')} [data-produced-when-end="success"]`,
      `${RESULT_SET_ROW('g1')} [data-produced-when-remove="0"]`,
    ],
    expectLayout: {
      containerSelector: RESULT_SET_ROW('g1'),
      oneLineRows: `${RESULT_SET_ROW('g1')} > .fabricate-sortable-list-line`,
    },
    sourceMatches: ITERATIVE_RESULTS_SOURCES,
  }),
  ...resultMacroCases(),
  // An iterative recipe's Validation, and the mid-run banner.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-validation',
    label: 'Manager — Recipe edit iterative validation, blocking',
    recipeId: 'iw-r-nail',
    steps: [{ selector: '#recipe-tab-validation' }, SCROLL_TO(VALIDATION_STEPS_GROUP)],
    expectSelector:
      `${VALIDATION_STEPS_GROUP}:has([data-check="iterativeCounters"][data-satisfied="false"]) ` +
      '[data-check="iterativeStep:single"][data-satisfied="false"] [data-recipe-issue-view]',
    expectCenterHit: `${VALIDATION_STEPS_GROUP} [data-check="iterativeStep:single"] [data-recipe-issue-view]`,
    sourceMatches: ITERATIVE_VALIDATION_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-validation-ready',
    label: 'Manager — Recipe edit iterative validation, ready',
    recipeId: 'iw-r-blade',
    steps: [{ selector: '#recipe-tab-validation' }, SCROLL_TO(VALIDATION_STEPS_GROUP)],
    expectSelector:
      `${VALIDATION_STEPS_GROUP}:has([data-check="iterativeCounters"][data-satisfied="true"]) ` +
      '[data-check="iterativeStep:single"][data-satisfied="true"]',
    sourceMatches: ITERATIVE_VALIDATION_SOURCES,
  }),
  // Chain Link's first step has no result set, which an iterative recipe allows before its last step.
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-validation-chain',
    label: 'Manager — Recipe edit iterative validation, a step before the last with no result set',
    recipeId: 'iw-r-chain',
    recipes: 'chain',
    steps: [{ selector: '#recipe-tab-validation' }, SCROLL_TO(VALIDATION_RESULTS_GROUP)],
    expectSelector:
      '[data-recipe-tab="validation"]:not(:has([data-issue="noResultGroup"])) ' +
      '[data-validation-group="results"] [data-check="hasResultGroup"][data-satisfied="true"]',
    sourceMatches: ITERATIVE_VALIDATION_SOURCES,
  }),
  iterativeRecipeCase({
    id: 'manager-recipe-edit-iterative-mid-run',
    label: 'Manager — Recipe edit iterative, workpieces in progress',
    recipeId: 'iw-r-blade',
    recipes: 'midRun',
    expectSelector: '.manager-editor-notice-position [data-iterative-mid-run="2"]',
  }),
  ...difficultyCases(),
  ...requirementsCases(),
  ...ingredientStartRulesCases(),
]);
