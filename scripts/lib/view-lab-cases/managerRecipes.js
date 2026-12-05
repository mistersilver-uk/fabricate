/**
 * System scope: the recipe browser, its bulk sets, books and scrolls, and the recipe item editor.
 */

import {
  ANCHORED_POPOVER_SOURCES,
  BROWSER_GROUP_COUNTS_MATCH,
  BROWSER_LIST_STATE_MATCH,
  BROWSER_PAGINATION_MATCH,
  BULK_DELETE_CARD_PATTERN,
  BULK_SELECTION_MATCH,
  CHECKS_ROUTE_MODEL_PATTERN,
  INSPECTOR_PANEL_PATTERN,
  RECIPE_BULK_EDIT_MATCHES,
  TYPEAHEAD_COMBOBOX_SOURCE,
} from './caseConstants.js';
import { chooseSelectOption, choosePageSize, managerCase } from './caseFactories.js';

// The selection the inspector draws, and the draft whose refused save the notice reports.
const RECIPE_ITEM_MODEL_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/recipe-item\/recipeItemModel\.svelte\.js$/;
const CRAFTING_SETTINGS_STEPS = Object.freeze([
  'Crafting',
  { selector: '#manager-crafting-nav-settings' },
]);
const CRAFTING_SETTINGS_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/CraftingSettingsView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/crafting-settings\//,
]);
const IRONWORKS = Object.freeze({ system: 'lab-ironworks', iterative: 'populated' });
const FEATURES_SECTION = '[data-crafting-features-section]';
const FEATURE_SWITCHES = Object.freeze(
  ['multi-step-recipes', 'salvage', 'property-macros'].map(
    (key) => `[data-crafting-feature-${key}]`
  )
);
// The page's own sources and the switch and strip it composes.
const CRAFTING_SETTINGS_PAGE_SOURCES = Object.freeze([
  ...CRAFTING_SETTINGS_SOURCES,
  /^src\/ui\/svelte\/apps\/manager\/systemFeatureDefinitions\.js$/,
  /^src\/ui\/svelte\/apps\/manager\/iterative\/RoutedCheckStrip\.svelte$/,
]);

/** Crafting Settings as saved, scrolled to `scrollTo`: no mode is staged. */
const craftingSettingsAtRest = ({ scrollTo, steps = [], query, ...entry }) =>
  managerCase({
    reaches: 'beyond',
    smokeLabels: [],
    query,
    steps: [...CRAFTING_SETTINGS_STEPS, ...steps, { selector: scrollTo, scroll: true }],
    expectView: 'crafting-settings',
    kinds: ['manager', 'crafting-settings'],
    sourceMatches: CRAFTING_SETTINGS_PAGE_SOURCES,
    ...entry,
  });

/** A staged switch on Crafting Settings: the `press`ed mode's card chosen, scrolled to `scrollTo`. */
const craftingSettingsCase = ({ press, scrollTo = null, query = {}, ...entry }) =>
  managerCase({
    reaches: 'beyond',
    smokeLabels: [],
    query,
    steps: [
      ...CRAFTING_SETTINGS_STEPS,
      { selector: `[data-crafting-resolution-mode-option="${press}"]` },
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
    ],
    expectView: 'crafting-settings',
    kinds: ['manager', 'crafting-settings'],
    sourceMatches: CRAFTING_SETTINGS_SOURCES,
    ...entry,
  });

/** A library row of the lab's authored Ironworks. */
const ITERATIVE_ROW = (recipeId) => `.manager-recipe-row[data-recipe-id="${recipeId}"]`;
/** That row's name, which ellipsizes only when it is longer than its own line. */
const ITERATIVE_NAME = (recipeId) =>
  `${ITERATIVE_ROW(recipeId)} .manager-recipe-name-row .manager-system-name`;
/** That row's enable switch. */
const ITERATIVE_TOGGLE = (recipeId) =>
  `${ITERATIVE_ROW(recipeId)} .manager-recipe-status .fabricate-toggle`;

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-recipes-normal',
    label: 'Manager — Recipes normal',
    smokeLabels: ['manager-recipes-normal'],
    reaches: 'exact',
    query: {},
    steps: ['Crafting'],
    expectView: 'recipes',
    // The Crafting group, open on its own route, is one box (issue 2257 E3); the `toolbar` rung's two
    // Selects and the sort-direction `Button` share one weight (issue 2257 D8).
    expectLayout: {
      controls: [
        {
          selector: '.manager-nav-group:has(#manager-crafting-submenu)',
          styles:
            'border-radius: 9px; padding: var(--fab-space-2xs); background-color: var(--fab-surface-soft); box-shadow: inset 0 0 0 1px var(--fab-border)',
        },
        {
          selector: '[data-recipe-category-filter]',
          styles: 'font-size: 11.5px; font-weight: 600',
        },
        { selector: '[data-recipe-sort]', styles: 'font-size: 11.5px; font-weight: 600' },
        { selector: '[data-recipe-sort-direction]', styles: 'font-weight: 600' },
      ],
    },
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      // The app navigation's labelled groups, including the open Crafting group (issue 2257 E3).
      /^src\/ui\/svelte\/apps\/manager\/ManagerNavRail\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
      /^src\/ui\/model\/(?:recipe|entity)BrowserModel\.js$/,
      BROWSER_LIST_STATE_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-recipes-iterative',
    label: 'Manager — Recipes iterative status',
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-ironworks', iterative: 'populated', iterativeRecipes: 'authoring' },
    // Tempered Blade sorts last, below the fold.
    steps: ['Crafting', { selector: ITERATIVE_ROW('iw-r-blade'), scroll: true }],
    expectView: 'recipes',
    // Ingot needs setup and Nail blocks, each beside the Incomplete pill its enable blocker draws, as
    // Rivet and Sword wear too; Blade is ready, and Hinge, which activation refuses, wears
    // Incomplete and no Ready.
    expectSelector:
      `.fabricate-manager:has(${ITERATIVE_ROW('iw-r-ingot')} [data-recipe-status="iterativeSetup"])` +
      `:has(${ITERATIVE_ROW('iw-r-ingot')} [data-recipe-status="incomplete"])` +
      `:has(${ITERATIVE_ROW('iw-r-nail')} [data-recipe-status="iterativeBlocking"])` +
      `:has(${ITERATIVE_ROW('iw-r-nail')} [data-recipe-status="incomplete"])` +
      `:has(${ITERATIVE_ROW('iw-r-hinge')} [data-recipe-status="incomplete"])` +
      `:not(:has(${ITERATIVE_ROW('iw-r-hinge')} [data-recipe-status="iterativeReady"])) ` +
      `${ITERATIVE_ROW('iw-r-blade')} [data-recipe-status="iterativeReady"]`,
    // A pill is read-only text inside the row's own button, which owns the pointer over it.
    expectCenterHit: [
      `${ITERATIVE_ROW('iw-r-blade')} .manager-recipe-identity:has([data-recipe-status="iterativeReady"])`,
      `${ITERATIVE_ROW('iw-r-ingot')} .manager-recipe-identity:has([data-recipe-status="iterativeSetup"])`,
    ],
    // Two pills wrap below the name rather than squeezing it (issue 3012).
    expectNoHorizontalOverflow: ['iw-r-ingot', 'iw-r-rivet', 'iw-r-sword'].map(ITERATIVE_NAME),
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipes\/recipeStatusPills\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/iterative\/iterativeHeaderCopy\.js$/,
      /^src\/ui\/model\/iterativeRecipeIssues\.js$/,
      /^src\/ui\/svelte\/stores\/recipeIterativeStatus\.js$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
      /^src\/systems\/recipeValidation\.js$/,
      /^src\/systems\/iterative\/iterativeCraftGate\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-recipes-iterative-setup-notice',
    label: 'Manager — Recipes iterative setup notice',
    reaches: 'window',
    smokeLabels: ['manager-recipes-iterative-setup-notice'],
    // Ingot and Sword need setup, so the notice counts two recipes.
    query: { ...IRONWORKS, iterativeRecipes: 'authoring' },
    steps: ['Crafting'],
    expectView: 'recipes',
    expectSelector: '.manager-recipe-notice [data-iterative-setup-notice]',
    expectCenterHit: '.manager-recipe-notice [data-iterative-setup-notice]',
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipes\/recipeBrowserLabels\.js$/,
      /^src\/ui\/svelte\/stores\/recipeIterativeStatus\.js$/,
      /^src\/ui\/svelte\/stores\/adminRecipeRowProjection\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-recipes-iterative-enable-refused',
    label: 'Manager — Recipes iterative enable refused, setup not ready',
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    // Bent Nail is off with two blocking iterative issues, so its switch refuses.
    query: { system: 'lab-ironworks', iterative: 'populated', iterativeRecipes: 'chain' },
    steps: ['Crafting', { selector: ITERATIVE_TOGGLE('iw-r-nail') }],
    expectView: 'recipes',
    expectSelector:
      `.fabricate-manager:has(${ITERATIVE_ROW('iw-r-nail')} [data-recipe-status="blocked"]) ` +
      '.fab-notice[data-recipe-flash][role="alert"]:has(.fab-notice-title):has(.fab-notice-detail) ' +
      '[data-notice-dismiss]',
    allowedConsoleErrors: [/Fabricate \| Failed to toggle recipe enabled state/],
    expectContained: [{ container: '.manager-main', target: '[data-recipe-flash]' }],
    expectCenterHit: ITERATIVE_TOGGLE('iw-r-nail'),
    // Nail's three pills wrap, so the row still names the recipe the alert names (issue 3012).
    expectNoHorizontalOverflow: [ITERATIVE_NAME('iw-r-nail')],
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: [
      /^src\/systems\/iterative\/iterativeCraftGate\.js$/,
      /^src\/systems\/recipeValidation\.js$/,
      /^src\/utils\/recipeActivationMessages\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-recipes-iterative-chain-step-empty',
    label: 'Manager — Recipes inspector on an iterative step with no result set',
    // `beyond`: a state the smoke's iterative section never walks.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-ironworks', iterative: 'populated', iterativeRecipes: 'chain' },
    steps: [
      'Crafting',
      { selector: `${ITERATIVE_ROW('iw-r-chain')} .manager-recipe-identity` },
      { selector: '[data-recipe-step-pager]', scroll: true },
    ],
    expectView: 'recipes',
    // Chain Link's step 1 has no result set, which iterative waives (`resultGroupRequired`), so
    // the note is the neutral muted one and the danger panel is absent.
    expectSelector:
      '[data-recipe-inspector]:has([data-recipe-step-name]:has-text("Heat the rod"))' +
      ':not(:has(.manager-recipe-flow-empty)) ' +
      '[data-recipe-produces-empty].manager-muted',
    expectContained: [
      { container: '[data-recipe-inspector]', target: '[data-recipe-step-pager]' },
      { container: '[data-recipe-inspector]', target: '[data-recipe-produces-empty]' },
    ],
    kinds: ['manager', 'recipes', 'iterative'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipes\/RecipeBrowserInspector\.svelte$/,
      /^src\/models\/iterativeStepConfig\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-recipes-blocked-enable-flash',
    label: 'Manager — Recipes blocked-enable flash',
    // The flash, which no case reached (issue 1515).
    reaches: 'beyond',
    smokeLabels: [],
    // `sm-r-runeplate-draft` is the lab's one off-and-un-enableable recipe, so its switch refuses rather than writes.
    query: { system: 'lab-smithing' },
    steps: [
      'Crafting',
      {
        selector:
          '.manager-recipe-row[data-recipe-id="sm-r-runeplate-draft"]' +
          ' .manager-recipe-status .fabricate-toggle',
      },
    ],
    expectView: 'recipes',
    // The alert and its dismiss control, because the flash is specified as dismissible and non-auto-hiding.
    expectSelector:
      '.fabricate-manager .fab-notice[data-recipe-flash][role="alert"]' +
      ':has(.fab-notice-title)' +
      ' [data-notice-dismiss]',
    // The refusal is logged, and the log is the state working (issue 1515, driver capture).
    allowedConsoleErrors: [/Fabricate \| Failed to toggle recipe enabled state/],
    // The flash has to be in the picture, not merely in the DOM.
    expectContained: [{ container: '.manager-main', target: '[data-recipe-flash]' }],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
    ],
  }),
  managerCase({
    id: 'manager-recipes-inspector-empty-step',
    label: 'Manager — Recipes inspector on an empty intermediate step',
    // Issue 1907: the pager opens on `sm-r-pattern-blade` step 1, whose result group is authored
    // empty. The note is the neutral muted one, not the danger panel the terminal step keeps.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing' },
    steps: [
      'Crafting',
      // The row `<li>` is a container: `onSelectRecipe` is bound to the nested identity BUTTON, so
      // clicking the wrapper leaves the inspector on its fallback recipe and renders no pager.
      {
        selector:
          '.manager-recipe-row[data-recipe-id="sm-r-pattern-blade"] .manager-recipe-identity',
      },
      { selector: '[data-recipe-step-pager]', scroll: true },
    ],
    expectView: 'recipes',
    expectSelector:
      '.fabricate-manager [data-recipe-produces-empty].manager-muted:not(.manager-recipe-flow-empty)',
    // The note has to be IN the picture, not merely in the DOM. The inspector is a scrolling rail
    // BESIDE `.manager-main`, not inside it, so it is the container both pins are taken against.
    expectContained: [
      { container: '[data-recipe-inspector]', target: '[data-recipe-step-pager]' },
      { container: '[data-recipe-inspector]', target: '[data-recipe-produces-empty]' },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
    ],
  }),
  // Issue 1589: the inspector's chip row on the recipe that is off and cannot be enabled.
  managerCase({
    id: 'manager-recipes-inspector-cant-enable',
    label: "Manager — Recipes inspector, Can't enable chip",
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing' },
    steps: [
      'Crafting',
      {
        selector:
          '.manager-recipe-row[data-recipe-id="sm-r-runeplate-draft"] .manager-recipe-identity',
      },
    ],
    expectView: 'recipes',
    expectSelector:
      '[data-recipe-inspector] .manager-chip-row .manager-chip:has-text("Can\'t enable")',
    expectContained: [{ container: '[data-recipe-inspector]', target: '.manager-chip-row' }],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipes\/RecipeBrowserInspector\.svelte$/,
    ],
  }),
  // Issue 1773: the inspector's Produces rows name a currency reward by its label and amount with
  // its unit, and a knowledge reward by the recipe it teaches, each with its kind's glyph.
  // Issue 1773: a choice group reads in the inspector as the Requires list's any-one-of box,
  // captioned with how many it awards and who chooses: the player's pick of up to two, and the
  // two rolled draws.
  ...[
    { suffix: '', state: 'reward-group', member: 'knowledge' },
    { suffix: '-rolled', state: 'reward-group-rolled', member: 'component' },
  ].map(({ suffix, state, member }) =>
    managerCase({
      id: `manager-recipes-inspector-reward-group${suffix}`,
      label: `Manager — Recipes inspector Produces a ${suffix ? 'rolled ' : ''}choice of rewards`,
      reaches: 'beyond',
      smokeLabels: [],
      query: { system: 'lab-smithing', resultRowState: state },
      steps: [
        'Crafting',
        {
          selector: '.manager-recipe-row[data-recipe-id="sm-r-horseshoe"] .manager-recipe-identity',
        },
      ],
      expectView: 'recipes',
      expectSelector: `[data-recipe-inspector] [data-recipe-produces-choice] [data-recipe-produces-kind="${member}"]`,
      expectContained: [
        { container: '[data-recipe-inspector]', target: '[data-recipe-produces-choice]' },
      ],
      kinds: ['manager', 'recipes'],
      sourceMatches: [
        /^src\/ui\/svelte\/apps\/manager\/recipes\/Recipe(?:BrowserInspector|ProduceRow)\.svelte$/,
        /^src\/ui\/model\/recipeBrowserModel\.js$/,
      ],
    })
  ),
  managerCase({
    id: 'manager-recipes-inspector-reward-rows',
    label: 'Manager — Recipes inspector Produces rows of every result kind',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing', resultRowState: 'reward-kinds' },
    steps: [
      'Crafting',
      { selector: '.manager-recipe-row[data-recipe-id="sm-r-horseshoe"] .manager-recipe-identity' },
    ],
    expectView: 'recipes',
    expectSelector:
      '[data-recipe-inspector]' +
      ':has([data-recipe-produces-kind="currency"] i.fa-coins)' +
      ':has([data-recipe-produces-kind="knowledge"] i.fa-book-open)',
    expectContained: [
      {
        container: '[data-recipe-inspector]',
        target: '[data-recipe-produces-kind="knowledge"]',
      },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipes\/Recipe(?:BrowserInspector|ProduceRow)\.svelte$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-recipes-inspector-currency-generated-id',
    label: 'Manager — Recipes inspector Requires row of a currency with a generated unit id',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing', resultRowState: 'currency-generated-id' },
    steps: [
      'Crafting',
      { selector: '.manager-recipe-row[data-recipe-id="sm-r-horseshoe"] .manager-recipe-identity' },
    ],
    expectView: 'recipes',
    // The denomination label, not the 16-character id: a raw id would also satisfy a bare
    // currency-row selector.
    expectSelector:
      '[data-recipe-inspector] [data-recipe-requirement="currency"] ' +
      '.manager-recipe-flow-name:has-text("8 Handfuls")',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipes\/RecipeBrowserInspector\.svelte$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
    ],
  }),
  // The inspector's ingredient-set list (issue 1510), at a 1024 window: the inspector restacks
  // under the list there, so the trigger fills a column far past the `inline` rung's 240px panel
  // ceiling and the frame shows the panel spanning the manager's overlay inset under the call
  // site's raised cap.
  managerCase({
    id: 'manager-recipes-inspector-route-list',
    label: 'Manager — Recipes inspector ingredient-set list',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-jewelry' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      'Crafting',
      { selector: '.manager-recipe-row[data-recipe-id="jw-r-cast"] .manager-recipe-identity' },
      { selector: '[data-recipe-route="ingredient-set"]' },
    ],
    expectView: 'recipes',
    // Two claims a closed frame cannot make: the panel exists and it is the ticked route list.
    expectSelector:
      '.fabricate-manager .fabricate-select-popover.fabricate-select-popover-ticked' +
      ' [data-popover-option="jw-set-gold"] .fabricate-select-label',
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    position: { width: 1024, height: 720 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/recipes\/RecipeBrowserInspector\.svelte$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-recipes-narrow',
    label: 'Manager — Recipes narrow',
    smokeLabels: ['manager-recipes-narrow'],
    reaches: 'exact',
    query: {},
    steps: ['Crafting'],
    expectView: 'recipes',
    position: { width: 900, height: 700 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
    ],
  }),
  // Issue 1589: both of a row's status pills at the narrow window, where the name row has the least room.
  managerCase({
    id: 'manager-recipes-narrow-status-row',
    label: 'Manager — Recipes narrow, off and un-enableable row',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing' },
    steps: [
      'Crafting',
      { selector: '.manager-recipe-row[data-recipe-id="sm-r-runeplate-draft"]', scroll: true },
    ],
    expectView: 'recipes',
    expectSelector:
      '.manager-recipe-row[data-recipe-id="sm-r-runeplate-draft"]' +
      ':has(.manager-recipe-name-row .manager-chip:has-text("Disabled"))' +
      ':has(.manager-recipe-name-row .manager-chip:has-text("Can\'t enable"))',
    expectContained: [
      {
        container: '.manager-main',
        target: '.manager-recipe-row[data-recipe-id="sm-r-runeplate-draft"]',
      },
    ],
    position: { width: 900, height: 700 },
    kinds: ['manager', 'recipes', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipes\/RecipeBrowserInspector\.svelte$/,
    ],
  }),
  // Issue 1816: the library with grouping switched off, so the rows stand in one ungrouped list.
  managerCase({
    id: 'manager-recipes-grouped-off',
    label: 'Manager — Recipes with grouping off',
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: ['Crafting', { selector: '[data-recipe-group-toggle]' }],
    expectView: 'recipes',
    expectSelector:
      '.fabricate-manager:has([data-recipe-group-toggle][aria-pressed="false"])' +
      ' .manager-main:not(:has([data-group-header])) .manager-recipe-row',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
      /^src\/ui\/model\/entityBrowserModel\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-recipes-no-check',
    label: 'Manager — Recipes no check',
    smokeLabels: ['manager-recipes-no-check'],
    // The row's `No check` pill is a system-level fact: any non-`routedByIngredients` system with no roll formula reports it.
    reaches: 'exact',
    query: {},
    steps: [
      'Checks',
      { selector: '#manager-checks-nav-crafting' },
      { selector: '[data-check-roll-formula]', fill: '' },
      // The Checks view is a staged editor: typing only marks the draft dirty, and the check pills read the persisted system.
      { selector: '[data-checks-save]' },
      'Crafting',
    ],
    expectView: 'recipes',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
      CHECKS_ROUTE_MODEL_PATTERN,
    ],
  }),
  // The inspector names a switched-off check as the row pill does, never "No check" (issue 2136).
  managerCase({
    id: 'manager-recipes-inspector-check-off',
    label: 'Manager — Recipes inspector, check switched off',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-tidewrack' },
    steps: [
      'Crafting',
      { selector: '.manager-recipe-row[data-recipe-id="tw-r-tidewater"] .manager-recipe-identity' },
    ],
    expectView: 'recipes',
    expectSelector: '.fabricate-manager [data-recipe-fact="check"]:has-text("Check off")',
    // Delete, the last record verb, is pinned in the rail's foot rather than clipped by it (issue 2498).
    expectContained: [
      { container: 'aside.manager-inspector', target: '[data-recipe-action="delete"]' },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [/^src\/ui\/model\/recipeBrowserModel\.js$/, INSPECTOR_PANEL_PATTERN],
  }),
  managerCase({
    id: 'manager-recipes-grouped-continuation',
    label: 'Manager — Recipes grouped continuation',
    smokeLabels: ['manager-recipes-grouped-continuation'],
    // Page two of a grouped list: ordering is category-major before pagination, so a large category continues across it.
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      ...choosePageSize('10', '.manager-main'),
      { selector: '.manager-main [data-pagination-next]' },
    ],
    expectView: 'recipes',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
      /^src\/ui\/model\/(?:recipe|entity)BrowserModel\.js$/,
      BROWSER_GROUP_COUNTS_MATCH,
      BROWSER_PAGINATION_MATCH,
    ],
  }),
  // Three frames, because the panel's five axes cannot be photographed in one.
  managerCase({
    id: 'manager-recipes-bulk-edit',
    label: 'Manager — Recipes bulk edit',
    smokeLabels: ['manager-recipes-bulk-edit'],
    // The staged face, over two ordinary Weaponsmithing recipes.
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
      ...chooseSelectOption('[data-recipe-bulk-category]', 'Armoursmithing'),
      { selector: '[data-recipe-bulk-status-option="enable"]' },
      { selector: '[data-recipe-bulk-lock-option="lock"]' },
      // Karrun Forgecraft is the only lab system authoring check tiers, so this is the world's only populated select.
      ...chooseSelectOption('[data-recipe-bulk-check-tier]', 'sm-tier-masterwork'),
      { selector: '.fab-bulk-book-trigger' },
      { selector: '[data-popover-option="sm-book"]' },
      { selector: '[data-recipe-bulk-book-add]' },
      { selector: '.fab-bulk-book-trigger' },
      { selector: '[data-popover-option="sm-almanac"]' },
      { selector: '[data-recipe-bulk-book-remove]' },
    ],
    expectView: 'recipes',
    // Both staged states must be on screen at once, or staging one book at a time reads the same as showing one.
    expectSelector:
      '.fabricate-manager [data-bulk-book-state="add"] ~ [data-bulk-book-state="remove"], ' +
      '.fabricate-manager [data-bulk-book-state="remove"] ~ [data-bulk-book-state="add"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [...RECIPE_BULK_EDIT_MATCHES, CHECKS_ROUTE_MODEL_PATTERN, BULK_SELECTION_MATCH],
  }),
  managerCase({
    id: 'manager-recipes-bulk-edit-unstaged',
    label: 'Manager — Recipes bulk edit unstaged',
    smokeLabels: ['manager-recipes-bulk-edit-unstaged'],
    // The pristine face: a selection and nothing staged.
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
    ],
    expectView: 'recipes',
    expectSelector: '.fabricate-manager [data-recipe-bulk-apply][disabled]',
    kinds: ['manager', 'recipes'],
    sourceMatches: RECIPE_BULK_EDIT_MATCHES,
  }),
  managerCase({
    id: 'manager-recipes-bulk-edit-blocked',
    label: 'Manager — Recipes bulk edit blocked',
    smokeLabels: ['manager-recipes-bulk-edit-blocked'],
    // The blocked face: the panel's warning Callout counting the same rows the browser has pilled, in one photograph.
    reaches: 'exact',
    query: {},
    // Order is load-bearing and `expectSelector` cannot enforce it: the row ticked last is the one scrolled to.
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-runeplate-draft"])' },
      { selector: '[data-recipe-bulk-status-option="enable"]' },
    ],
    expectView: 'recipes',
    // Both halves in one selector: a Callout with no pilled row, or a pilled row with no Callout, each publishes a lie.
    expectSelector:
      '.fabricate-manager:has([data-recipe-bulk-blocked-warning]) ' +
      '.manager-recipe-row[data-recipe-id="sm-r-runeplate-draft"]:has(.manager-chip.is-danger)',
    kinds: ['manager', 'recipes'],
    sourceMatches: RECIPE_BULK_EDIT_MATCHES,
  }),
  // The staged case picks, presses and repeats; the pick clears on staging, so that frame shows the staged list.
  managerCase({
    id: 'manager-recipes-bulk-edit-picker',
    label: 'Manager — Recipes bulk edit picker',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
      { selector: '.fab-bulk-book-trigger' },
    ],
    expectView: 'recipes',
    // Three claims the trigger-only frame fails: the popover exists, it is portaled, and its rows carry the second meta line.
    expectSelector:
      '.fabricate-manager .manager-travel-popover ' +
      '[data-popover-option="sm-book"] .manager-travel-option-meta',
    kinds: ['manager', 'recipes'],
    // Spread, not the shared array (issue 1500).
    sourceMatches: [...RECIPE_BULK_EDIT_MATCHES, ...ANCHORED_POPOVER_SOURCES],
  }),
  managerCase({
    id: 'manager-recipes-bulk-edit-pick-card',
    label: 'Manager — Recipes bulk edit pick card',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
      { selector: '.fab-bulk-book-trigger' },
      { selector: '[data-popover-option="sm-book"]' },
    ],
    expectView: 'recipes',
    // The Folio card holds neither selected recipe, so `Add 2` is live and `Remove` is dead with its count dropped.
    expectSelector:
      '.fabricate-manager [data-recipe-bulk-book-pick="sm-book"]' +
      ':has([data-recipe-bulk-book-add]:not([disabled]))' +
      ':has([data-recipe-bulk-book-remove][disabled])',
    kinds: ['manager', 'recipes'],
    sourceMatches: RECIPE_BULK_EDIT_MATCHES,
  }),
  // The third surface this panel cannot hold, and the first frame in the registry drawing a `<Select>`'s option list.
  managerCase({
    id: 'manager-recipes-bulk-edit-check-tier',
    label: 'Manager — Recipes bulk edit check tier list',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    // The staged case's walk stopped one step in: the check-tier trigger and no row click, so the list is still open.
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
      { selector: '[data-recipe-bulk-check-tier]' },
    ],
    expectView: 'recipes',
    // Four claims the trigger-only frame fails: the panel exists, it is portaled, it is ticked, and the row carries a tick.
    expectSelector:
      '.fabricate-manager > .fabricate-select-popover.fabricate-select-popover-ticked ' +
      '[data-popover-option="sm-tier-masterwork"]:has(.fabricate-select-tick)',
    // A group heading and a per-option hint, each asserted inside the panel's own box rather than clipped by it.
    expectContained: [
      { container: '.fabricate-manager', target: '.fabricate-select-popover' },
      { container: '.fabricate-select-popover', target: '.manager-travel-popover-group-label' },
      { container: '.fabricate-select-popover', target: '.fabricate-select-hint' },
    ],
    kinds: ['manager', 'recipes'],
    // Spread rather than the shared array: this and the picker frame are the two bulk-edit frames resting on an open panel.
    sourceMatches: [
      ...RECIPE_BULK_EDIT_MATCHES,
      ...ANCHORED_POPOVER_SOURCES,
      CHECKS_ROUTE_MODEL_PATTERN,
    ],
  }),
  // Issue 2005 (T6): a roll-under check's pill names a Target, and a character value its source.
  ...[
    ['manager-recipes-check-pill-under', 'roll-under-fixed', 'target', 'Target 12'],
    [
      'manager-recipes-check-pill-under-attribute',
      'roll-under-add',
      'attribute',
      'Character value',
    ],
    [
      'manager-recipes-check-pill-under-dynamic',
      'roll-under-dynamic',
      'dynamicTarget',
      'Dynamic target',
    ],
  ].map(([id, state, kind, text]) =>
    managerCase({
      id,
      label: `Manager — Recipes check pill, ${state.replaceAll('-', ' ')}`,
      smokeLabels: [],
      reaches: 'beyond',
      query: { system: 'lab-smithing', checkPreviewState: state },
      steps: ['Crafting'],
      expectView: 'recipes',
      expectSelector: `.fabricate-manager .manager-recipe-row [data-recipe-check="${kind}"]:has-text("${text}")`,
      kinds: ['manager', 'recipes'],
      sourceMatches: [
        /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
        /^src\/ui\/svelte\/stores\/adminRecipeRowProjection\.js$/,
      ],
    })
  ),
  // Issue 2006: a counting check's pill names each recipe's successes needed in the mono face, and
  // the DC sort key reads and sorts by that count.
  managerCase({
    id: 'manager-recipes-check-pill-count',
    label: 'Manager — Recipes check pill and sort, success-counting check',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', checkPreviewState: 'dice-pool-recipes' },
    // Ungrouped, so the sort reads across the whole library: one success first, five last.
    steps: [
      'Crafting',
      ...chooseSelectOption('[data-recipe-sort]', 'dc'),
      { selector: '[aria-labelledby="manager-recipe-group-label"]' },
    ],
    expectView: 'recipes',
    expectSelector:
      '.fabricate-manager:has([data-recipe-sort]:has-text("Successes needed"))' +
      ':has(.manager-recipe-row [data-recipe-check="successes"]:has-text("1 success"))' +
      ':has(.manager-recipe-row [data-recipe-check="successes"]:has-text("5 successes"))' +
      ' .manager-recipe-row [data-recipe-check="successes"].is-mono:has-text("3 successes")',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/RecipesBrowserView\.svelte$/,
      /^src\/ui\/svelte\/stores\/(?:adminRecipeRowProjection|recipeCheckSummaryProjection)\.js$/,
      /^src\/ui\/model\/recipeBrowserModel\.js$/,
    ],
  }),
  // The bulk axis under a multiplied character value: each tier names its multiplier, never a DC.
  managerCase({
    id: 'manager-recipes-bulk-edit-check-tier-under',
    label: 'Manager — Recipes bulk edit check tier list, character value multiplied',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', checkPreviewState: 'roll-under-multiply' },
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
      { selector: '[data-recipe-bulk-check-tier]' },
      // The list is longer than the panel's room, so the authored tiers sit below its fold.
      { selector: '[data-popover-option="sm-tier-masterwork"]', scroll: true },
    ],
    expectView: 'recipes',
    expectSelector:
      '.fabricate-manager .fabricate-select-popover' +
      ':has([data-popover-option="sm-tier-masterwork"]:has-text("Masterwork (×½)"))' +
      ':has-text("Default · base adjustment")',
    expectContained: [
      { container: '.fabricate-manager', target: '.fabricate-select-popover' },
      {
        container: '.fabricate-select-popover',
        target: '[data-popover-option="sm-tier-masterwork"]',
      },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      ...RECIPE_BULK_EDIT_MATCHES,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/recipeOverviewSelectOptions\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
    ],
  }),
  // Issue 2006: under a counting check each tier names its successes needed, and the axis says so.
  managerCase({
    id: 'manager-recipes-bulk-edit-check-tier-count',
    label: 'Manager — Recipes bulk edit check tier list, success-counting check',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', checkPreviewState: 'dice-pool-recipes' },
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="sm-r-longsword"])' },
      { selector: 'label:has(input[data-recipe-select="sm-r-greatsword"])' },
      { selector: '[data-recipe-bulk-check-tier]' },
      { selector: '[data-popover-option="sm-tier-masterwork"]', scroll: true },
    ],
    expectView: 'recipes',
    expectSelector:
      '.fabricate-manager:has(.fab-bulk-edit-subhint:has-text("The successes needed these recipes"))' +
      ' > .fabricate-select-popover' +
      ':has([data-popover-option="sm-tier-masterwork"]:has-text("Masterwork · 5 successes"))' +
      ':has-text("Default · 3 successes")',
    expectContained: [
      { container: '.fabricate-manager', target: '.fabricate-select-popover' },
      {
        container: '.fabricate-select-popover',
        target: '[data-popover-option="sm-tier-masterwork"]',
      },
    ],
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      ...RECIPE_BULK_EDIT_MATCHES,
      /^src\/ui\/svelte\/apps\/manager\/recipe\/recipeOverviewSelectOptions\.js$/,
    ],
  }),
  // Both frames run on herbalism rather than the flagship smithing library, which is why they say anything.
  managerCase({
    id: 'manager-recipes-bulk-delete-idle',
    label: 'Manager — Recipes bulk delete idle',
    smokeLabels: [],
    reaches: 'beyond',
    // The unarmed face: the impact statement and the standing permanence hint, before the control is armed.
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="hb-r-healing"])' },
      { selector: 'label:has(input[data-recipe-select="hb-r-salve"])' },
      { selector: 'label:has(input[data-recipe-select="hb-r-oil"])' },
      { selector: '[data-recipe-bulk-delete-card]', scroll: true },
    ],
    expectView: 'recipes',
    // Unarmed is the state under test, and `data-armed="false"` is what separates this frame from its armed twin.
    expectSelector: '.fabricate-manager [data-arm-token="delete-recipes"][data-armed="false"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      ...RECIPE_BULK_EDIT_MATCHES,
      /^src\/utils\/recipeDeleteImpact\.js$/,
      BULK_DELETE_CARD_PATTERN,
    ],
  }),
  managerCase({
    id: 'manager-recipes-bulk-delete-armed',
    label: 'Manager — Recipes bulk delete armed',
    smokeLabels: [],
    reaches: 'beyond',
    // The armed half, and the frame whose final step clicks inside the delete card.
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: 'label:has(input[data-recipe-select="hb-r-healing"])' },
      { selector: 'label:has(input[data-recipe-select="hb-r-salve"])' },
      { selector: 'label:has(input[data-recipe-select="hb-r-oil"])' },
      // The button, not the card: `ArmedDangerButton` stamps `data-arm-token` on the control it arms.
      { selector: '[data-arm-token="delete-recipes"]' },
    ],
    expectView: 'recipes',
    // Armed is a state; a frame re-photographing the idle button would be indistinguishable from the case above.
    expectSelector: '.fabricate-manager [data-arm-token="delete-recipes"][data-armed="true"]',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      ...RECIPE_BULK_EDIT_MATCHES,
      /^src\/utils\/recipeDeleteImpact\.js$/,
      BULK_DELETE_CARD_PATTERN,
    ],
  }),
  managerCase({
    id: 'manager-crafting-group-expanded',
    label: 'Manager — Crafting group expanded',
    smokeLabels: ['manager-crafting-group-expanded'],
    // The rail's Crafting group expanded to all four subitems over a multi-category recipe library.
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Crafting'],
    expectView: 'recipes',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
    ],
  }),
  managerCase({
    id: 'manager-books-scrolls-normal',
    label: 'Manager — Books scrolls normal',
    smokeLabels: ['manager-books-scrolls-normal'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-books-scrolls' }],
    expectView: 'books-scrolls',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      // The toolbar's three filter vocabularies (issue 1510), whose closed faces this frame draws.
      /^src\/ui\/svelte\/apps\/manager\/booksScrollsSelectOptions\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
      // The inspector aside this route mounts (issue 1505).
      /^src\/ui\/svelte\/apps\/manager\/ItemPageInspector\.svelte$/,
      // The manager router and the Crafting entry model (issue 1151).
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/crafting\/craftingNav\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-books-scrolls-item',
    label: 'Manager — Books scrolls item',
    // The stat grid no frame drew (issue 1505).
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-select="hb-book"]' },
    ],
    expectView: 'books-scrolls',
    // The grid with its accented tile, not the aside root, and `tone="info"` is that tone's one reach in the tree.
    expectSelector: '[data-item-page-stats] [data-stat-tone="info"]',
    kinds: ['manager', 'books-scrolls'],
    // The inspector, and the model whose selection it draws (issue 1721).
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/ItemPageInspector\.svelte$/,
      RECIPE_ITEM_MODEL_PATTERN,
    ],
  }),
  // The browse toolbars' first open-panel frame (issue 1510), and the tightest panel of the commit
  // that converted them: `Limited learning` is 84px of the 128px an unticked row leaves once the
  // panel resolves to the `toolbar` band's own floor. This filter's caption is also the only
  // conditional one in the phase — `Uses` in item visibility mode, `Learning` in knowledge — so the
  // frame reads the name the trigger takes from it rather than from an `aria-label` of its own.
  managerCase({
    id: 'manager-books-scrolls-cap-filter-list',
    label: 'Manager — Books scrolls cap filter list',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-cap-filter]' },
    ],
    expectView: 'books-scrolls',
    // Three claims a closed frame cannot make: the panel exists, it is the UNTICKED list this
    // filter asks for, and it draws the limits row in the mode's own words.
    expectSelector:
      '.fabricate-manager .fabricate-select-popover:not(.fabricate-select-popover-ticked)' +
      ' [data-popover-option="limited"] .fabricate-select-label',
    // The panel sits inside the application root rather than clipped by the toolbar it opened from.
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/booksScrollsSelectOptions\.js$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-crafting-settings',
    label: 'Manager — Crafting settings',
    smokeLabels: ['manager-crafting-settings'],
    reaches: 'exact',
    query: {},
    steps: CRAFTING_SETTINGS_STEPS,
    expectView: 'crafting-settings',
    expectSelector: '[data-crafting-resolution-mode-option="iterative"]',
    expectCenterHit: '[data-crafting-resolution-mode-option="iterative"]',
    kinds: ['manager', 'crafting-settings'],
    sourceMatches: CRAFTING_SETTINGS_SOURCES,
  }),
  craftingSettingsCase({
    id: 'manager-crafting-settings-iterative-switch-in',
    label: 'Manager — Crafting settings, switching into Iterative',
    query: { system: 'lab-herbalism' },
    position: { width: 1280, height: 1000 },
    press: 'iterative',
    reaches: 'window',
    smokeLabels: ['manager-crafting-settings-iterative-switch-in'],
    expectSelector: '[data-crafting-mode-change="into"] [data-crafting-mode-change-row="next"]',
    expectCenterHit: ['[data-crafting-mode-change-keep]', '[data-crafting-mode-change-apply]'],
  }),
  // The documentation's twin of the window case above: the same state, as a frame the docs may show.
  craftingSettingsCase({
    id: 'manager-crafting-settings-iterative-switch-in-docs',
    label: 'Manager — Crafting settings, switching into Iterative (documentation frame)',
    query: { system: 'lab-herbalism' },
    position: { width: 1280, height: 1000 },
    press: 'iterative',
    expectSelector:
      '[data-crafting-mode-change="into"]:has([data-crafting-mode-change-row="next"])' +
      ' [data-crafting-mode-change-apply]',
    expectCenterHit: ['[data-crafting-mode-change-keep]', '[data-crafting-mode-change-apply]'],
  }),
  // From Routed by check: the result-set row over a failure set with no line, and two tier links.
  craftingSettingsCase({
    id: 'manager-crafting-settings-routed-switch-in',
    label: 'Manager — Crafting settings, switching into Iterative from Routed by check',
    query: { system: 'lab-runework', resultRowState: 'routed-failure-set' },
    position: { width: 1280, height: 1000 },
    press: 'iterative',
    scrollTo: '[data-crafting-mode-change-row="resultSets"]',
    expectSelector:
      '[data-crafting-mode-change="into"]:has([data-crafting-mode-change-row="tierLinks"])' +
      ' [data-crafting-mode-change-row="resultSets"]',
  }),
  craftingSettingsCase({
    id: 'manager-crafting-settings-iterative-switch-out',
    label: 'Manager — Crafting settings, switching out of Iterative',
    query: IRONWORKS,
    press: 'simple',
    reaches: 'window',
    smokeLabels: ['manager-crafting-settings-iterative-switch-out'],
    expectSelector:
      '[data-crafting-mode-change="out"] [data-crafting-mode-change-row="runs"].is-success',
  }),
  craftingSettingsCase({
    id: 'manager-crafting-settings-iterative-switch-out-deletes',
    label: 'Manager — Crafting settings, switching out of Iterative deletes a recipe',
    query: { ...IRONWORKS, iterativeRecipes: 'authoring' },
    position: { width: 1280, height: 1000 },
    press: 'simple',
    expectSelector: '[data-crafting-mode-change="out"] [data-crafting-mode-change-apply].is-danger',
    expectCenterHit: '[data-crafting-mode-change-apply]',
  }),
  craftingSettingsCase({
    id: 'manager-crafting-settings-iterative-blocked',
    label: 'Manager — Crafting settings, switch blocked by workpieces in progress',
    query: { ...IRONWORKS, iterativeRecipes: 'midRun' },
    // Tall enough to hold the blocked cards and the warning's Save in one frame.
    position: { width: 1280, height: 1000 },
    press: 'simple',
    reaches: 'window',
    smokeLabels: ['manager-crafting-settings-iterative-blocked'],
    expectSelector: '[data-crafting-mode-change-blocked]',
    expectCenterHit: '[data-crafting-resolution-mode-option="simple"] [data-crafting-mode-blocked]',
  }),
  craftingSettingsCase({
    id: 'manager-crafting-settings-iterative-narrow',
    label: 'Manager — Crafting settings, blocked switch at 880px',
    query: { ...IRONWORKS, iterativeRecipes: 'midRun' },
    position: { width: 880, height: 1000 },
    press: 'simple',
    scrollTo: '[data-crafting-mode-change-apply]',
    expectSelector:
      '[data-crafting-mode-change="out"] [data-crafting-mode-change-apply][aria-disabled="true"]',
    expectContained: [
      {
        container: '.manager-crafting-settings-main',
        target: '[data-crafting-resolution-mode-option="iterative"]',
      },
      { container: '.manager-crafting-settings-main', target: '[data-crafting-mode-change-apply]' },
    ],
    expectCenterHit: [
      '[data-crafting-resolution-mode-option="iterative"]',
      '[data-crafting-mode-change-apply]',
    ],
  }),
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-iterative',
    label: 'Manager — Crafting settings, iterative: lede, crafting check and features',
    reaches: 'window',
    smokeLabels: ['manager-crafting-settings-iterative'],
    query: IRONWORKS,
    // Tall enough to hold the check and the three switches in one frame.
    position: { width: 1280, height: 1000 },
    scrollTo: FEATURES_SECTION,
    expectSelector: '[data-crafting-check-section] [data-iterative-check-facts]',
    expectCenterHit: ['[data-crafting-open-checks]', ...FEATURE_SWITCHES],
  }),
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-iterative-narrow-features',
    label: 'Manager — Crafting settings, iterative check and features at 880px',
    query: IRONWORKS,
    position: { width: 880, height: 1000 },
    scrollTo: FEATURES_SECTION,
    expectSelector: '[data-crafting-features-section] [data-crafting-feature-property-macros]',
    expectContained: ['[data-crafting-open-checks]', ...FEATURE_SWITCHES].map((target) => ({
      container: '.manager-crafting-settings-main',
      target,
    })),
  }),
  // Issue 3020: in an iterative system the Property macros sub-line names the final counter values.
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-iterative-property-macros',
    label: 'Manager — Crafting settings, iterative Property macros sub-line',
    query: IRONWORKS,
    scrollTo: FEATURES_SECTION,
    expectSelector:
      '[data-crafting-features-section]:has([data-crafting-feature-property-macros-sub]) ' +
      '[data-crafting-feature-property-macros]',
    expectCenterHit: '[data-crafting-feature-property-macros]',
  }),
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-iterative-check-missing',
    label: 'Manager — Crafting settings, iterative with no crafting check set up',
    query: { system: 'lab-ironworks', iterative: 'noCheck' },
    scrollTo: '[data-crafting-check-section]',
    expectSelector: '[data-crafting-check-section] [data-crafting-check-missing]',
    expectCenterHit: '[data-crafting-open-checks]',
  }),
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-iterative-multistep-off',
    label: 'Manager — Crafting settings, iterative with multi-step recipes off',
    query: { ...IRONWORKS, iterativeRecipes: 'multiStepOff' },
    scrollTo: FEATURES_SECTION,
    expectSelector: '[data-crafting-feature-multi-step-recipes][aria-pressed="false"]',
    expectCenterHit: '[data-crafting-feature-multi-step-recipes]',
  }),
  // The guard turning Multi-step off asks before it, standing over the page with Keep on, its default, focused.
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-iterative-multistep-guard',
    label: 'Manager — Crafting settings, the Disable multi-step recipes? guard open',
    query: { ...IRONWORKS, iterativeRecipes: 'authoring', dialog: 'open' },
    steps: [{ selector: '[data-crafting-feature-multi-step-recipes]' }],
    scrollTo: FEATURES_SECTION,
    expectSelector: '.application.dialog:has(button[data-action="no"][autofocus]):has(ul li)',
  }),
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-alchemy',
    label: 'Manager — Crafting settings, alchemy: multi-step locked off',
    query: { system: 'lab-alchemy' },
    scrollTo: FEATURES_SECTION,
    expectSelector: '[data-crafting-feature-multi-step-recipes][aria-disabled="true"]',
    expectCenterHit: '[data-crafting-feature-multi-step-recipes]',
  }),
  craftingSettingsAtRest({
    id: 'manager-crafting-settings-salvage-off',
    label: 'Manager — Crafting settings, salvage turned off in Features',
    query: { system: 'lab-herbalism' },
    steps: [{ selector: '[data-crafting-feature-salvage]' }],
    scrollTo: '[data-crafting-salvage-section]',
    expectSelector: '[data-crafting-salvage-section] [data-crafting-salvage-off]',
    expectCenterHit: '[data-crafting-salvage-off]',
  }),
  managerCase({
    id: 'manager-recipe-item-overview',
    label: 'Manager — Recipe item overview',
    // The tab no frame landed on (issue 1505).
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
    ],
    expectView: 'recipe-item-edit',
    // The panel, not the tab button: a strip keeping its buttons while the panel stopped rendering passes otherwise.
    expectSelector: '[data-recipe-item-tab="overview"]',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      // The editor draws its preview rail, a `Rail`, on every tab.
      /^src\/ui\/svelte\/apps\/manager\/RecipeItemEditor\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
    ],
  }),
  // Issue 1522: the refused save's blocking notice, at the editor's notice position.
  managerCase({
    id: 'manager-recipe-item-save-failed',
    label: 'Manager — Recipe item save failed',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-herbalism', saveFails: '1' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-enabled]' },
      { selector: '[data-recipe-item-save]' },
    ],
    expectView: 'recipe-item-edit',
    expectSelector:
      '[data-recipe-item-editor] [data-notice-position] > [data-recipe-item-save-error]',
    expectCenterHit: '[data-notice-position] > [data-recipe-item-save-error]',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(BooksScrollsView|RecipeItemEditor)\.svelte$/,
      RECIPE_ITEM_MODEL_PATTERN,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-contents',
    label: 'Manager — Recipe item contents',
    // The tab between the two that had frames (issue 1513).
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="contents"]' },
    ],
    expectView: 'recipe-item-edit',
    // The tab and a member token in it: the token is what says the fixture's membership reached the screen.
    expectSelector:
      '[data-recipe-item-tab="contents"] [data-recipe-item-contents-picker] [data-set-picker-token]',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-contents-picker',
    label: 'Manager — Recipe item contents, the link-recipe picker open',
    // The picker no case opened (issue 1513).
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="contents"]' },
      { selector: '[data-recipe-item-link-recipe-toggle]' },
    ],
    expectView: 'recipe-item-edit',
    // The panel, its search row and a row in it: the panel alone would pass over an empty list.
    expectSelector:
      '.fabricate-manager .fabricate-picker-popover.manager-travel-popover' +
      ':has(.manager-travel-popover-search)' +
      ' .manager-travel-popover-options .manager-travel-option',
    kinds: ['manager', 'books-scrolls'],
    // `...ANCHORED_POPOVER_SOURCES` because this frame rests on an open panel the shared seam clamped and portaled.
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-contents-picker-staged',
    label: 'Manager — Recipe item contents, the picker holding staged choices',
    // One choice staged each way (issue 1782): marked, stated in the footer, Apply armed.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="contents"]' },
      { selector: '[data-recipe-item-link-recipe-toggle]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-antitoxin"]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-salve"]' },
    ],
    expectView: 'recipe-item-edit',
    // The footer stating the pending change, and its Apply enabled.
    expectSelector:
      '.fabricate-manager .fabricate-set-picker-popover [data-set-picker-footer]' +
      ':has([data-set-picker-pending]) [data-set-picker-apply]:not([disabled])',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-contents-overflow',
    label: 'Manager — Recipe item contents, more members than the token bound',
    // Two links applied over the book's three (issue 1782): three tokens, then "+2 more".
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="contents"]' },
      { selector: '[data-recipe-item-link-recipe-toggle]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-antitoxin"]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-oil"]' },
      { selector: '[data-set-picker-apply]' },
    ],
    expectView: 'recipe-item-edit',
    expectSelector: '[data-recipe-item-contents-picker] [data-set-picker-more]',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
    ],
  }),
  // The Limits tab no case landed on (issue 1782): a learning book's two typeaheads, which grow to
  // the 38px search shell under maintainer ruling 2, and the Required Knowledge list open.
  managerCase({
    id: 'manager-recipe-item-limits',
    label: 'Manager — Recipe item limits, the learning typeaheads',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="limits"]' },
    ],
    expectView: 'recipe-item-edit',
    expectSelector:
      '[data-recipe-item-tab="limits"] [data-recipe-item-character-prereqs] .fabricate-typeahead',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-limits-suggestions',
    label: 'Manager — Recipe item limits, the Required Knowledge list open',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="limits"]' },
      { selector: '[data-recipe-item-required-knowledge-search]', fill: 'brew' },
    ],
    expectView: 'recipe-item-edit',
    expectSelector:
      '.fabricate-manager > .fabricate-typeahead-list [data-recipe-item-required-knowledge-option]',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
      TYPEAHEAD_COMBOBOX_SOURCE,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-validation',
    label: 'Manager — Recipe item validation',
    smokeLabels: ['manager-recipe-item-validation'],
    // The recipe-item editor's Validation tab in its all-clear state.
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="validation"]' },
    ],
    expectView: 'recipe-item-edit',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-validation-blocked',
    label: 'Manager — Recipe item validation blocked',
    smokeLabels: ['manager-recipe-item-validation-blocked'],
    // The same tab blocking: a different summary card, a different count split and a Block pill on the offending row.
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-primer"]' },
      { selector: '[data-recipe-item-tab-button="validation"]' },
    ],
    expectView: 'recipe-item-edit',
    kinds: ['manager', 'books-scrolls'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
    ],
  }),
  managerCase({
    id: 'manager-recipe-item-preview-recipe-pager',
    label: 'Manager — Recipe item preview, the book detail recipe pager',
    // The sixth converted select's only frame (issue 1511), and it is a manager case by measurement rather than choice.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-books-scrolls' },
      { selector: '[data-books-scrolls-edit="hb-book"]' },
      { selector: '[data-recipe-item-tab-button="contents"]' },
      { selector: '[data-recipe-item-link-recipe-toggle]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-greater-healing"]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-antitoxin"]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-tincture"]' },
      { selector: '[data-recipe-item-link-recipe-option="hb-r-oil"]' },
      // The picker stages its choices (issue 1782), so Apply is what links them and closes it.
      { selector: '[data-set-picker-apply]' },
      { selector: '[data-recipe-item-preview] [data-inventory-recipe-pager]', scroll: true },
    ],
    expectView: 'recipe-item-edit',
    // The shared pager's page-size control, inside the preview's recipe pager.
    expectSelector:
      '[data-recipe-item-preview] [data-inventory-recipe-pager] [data-pagination-size]',
    // In the photograph, not merely in the document.
    expectContained: [
      {
        container: '[data-recipe-item-preview]',
        target: '[data-inventory-recipe-pager] [data-pagination-size]',
      },
    ],
    kinds: ['manager', 'books-scrolls'],
    // `apps/inventory/detail/` is named here because this is the only case rendering an inventory detail body in the manager.
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BooksScrollsView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/recipe-item\//,
      /^src\/ui\/svelte\/apps\/inventory\/detail\//,
      /^src\/ui\/svelte\/util\/recipeItemPreviewRow\.js$/,
    ],
  }),
]);
