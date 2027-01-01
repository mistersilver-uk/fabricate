/**
 * The Manager shell, the crafting-system browser and the system editor.
 */

import { ANCHORED_POPOVER_SOURCES, BROWSER_LIST_STATE_MATCH } from './caseConstants.js';
import { chooseSelectOption, gatheringTab, managerCase } from './caseFactories.js';

/** A weather value long enough to outrun the inspector column's trigger, and the id it slugs to. */
const LONG_WEATHER = 'Freezing fog rolling in off the northern coast';
const LONG_WEATHER_ID = 'freezing-fog-rolling-in-off-the-northern-coast';

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-recipes-editor-roundtrip',
    label: 'Manager — Recipes editor roundtrip',
    smokeLabels: ['manager-recipes-editor-roundtrip'],
    // Every step is load-bearing: the state is what survived a full round trip.
    reaches: 'exact',
    query: {},
    steps: [
      'Crafting',
      ...chooseSelectOption('[data-recipe-category-filter]', 'Weaponsmithing'),
      { selector: '.manager-recipe-row .manager-recipe-identity' },
      { selector: '.manager-recipe-group [data-group-header]' },
      { selector: '.manager-recipe-browser-inspector [data-recipe-action="edit"]' },
      { selector: '.manager-header-actions .fabricate-button.is-ghost' },
    ],
    expectView: 'recipes',
    kinds: ['manager', 'recipes'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Recipe/,
      /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
      /^src\/ui\/model\/(?:recipe|entity)BrowserModel\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-default-selection',
    label: 'Manager — Default selection',
    smokeLabels: ['manager-default-selection'],
    reaches: 'exact',
    query: {},
    steps: [],
    expectView: 'systems',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerTitleBar\.svelte$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
      // `SystemsBrowserView` alone.
      /^src\/ui\/svelte\/apps\/manager\/SystemsBrowserView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemBrowserInspector\.svelte$/,
      BROWSER_LIST_STATE_MATCH,
    ],
  }),
  managerCase({
    // A browse row's overflow menu, open.
    id: 'manager-systems-row-menu-open',
    label: 'Manager — System library row menu open',
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: [
      {
        selector:
          '.manager-system-row[data-system-id="lab-smithing"] .fabricate-icon-button[aria-haspopup="menu"]',
      },
    ],
    expectView: 'systems',
    // The panel's own accessible name is the assertion, not merely the panel.
    expectSelector:
      '.fabricate-manager .fabricate-action-menu-panel[role="menu"][aria-label^="System actions for"]',
    // The panel at 11 and its items at 7, concentric with its 4px padding.
    expectLayout: {
      controls: [
        { selector: '.fabricate-action-menu-panel', styles: 'border-radius: 11px' },
        {
          selector: '.fabricate-action-menu-panel button.manager-action-menu-item:first-child',
          styles: 'border-radius: 7px',
        },
      ],
    },
    kinds: ['manager', 'systems'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/SystemsBrowserView\.svelte$/],
  }),
  managerCase({
    // The header's Export menu, open: Export JSON beside Publish as module.
    id: 'manager-header-export-menu-open',
    label: 'Manager — Systems header export menu open',
    reaches: 'beyond',
    smokeLabels: [],
    query: {},
    steps: [{ selector: '[data-manager-export]' }],
    expectView: 'systems',
    expectSelector:
      '.fabricate-manager .fabricate-action-menu-panel[role="menu"] [data-menu-item="publish-module"]',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
    ],
  }),
  managerCase({
    // The startup form: the manager is open but Fabricate has not finished starting.
    id: 'manager-systems-loading',
    label: 'Manager — System library loading',
    // `beyond`: the smoke opens the manager after startup finishes.
    reaches: 'beyond',
    smokeLabels: [],
    query: { systemsLoading: '1' },
    steps: [],
    expectView: 'systems',
    // The list's busy region and its status line, with no `{shown} of {total}` chip above it.
    expectSelector:
      '.fabricate-manager .manager-main > .fabricate-filter-bar:not(:has(.manager-chip))' +
      ' ~ .manager-table-scroll > [data-systems-loading][aria-busy="true"] > [role="status"]',
    kinds: ['manager', 'systems'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/SystemsBrowserView\.svelte$/],
  }),
  managerCase({
    id: 'manager-systems-empty',
    label: 'Manager — System library empty',
    // `beyond`: the smoke seeds a system before it opens the manager, so it never shows an empty library.
    reaches: 'beyond',
    smokeLabels: [],
    // No new lab input, and that is the finding rather than a shortcut.
    query: { clearSystem: '1' },
    steps: [],
    expectView: 'systems',
    // Both halves of what this frame is named for, in one assertion.
    expectSelector:
      '.fabricate-manager:has(.manager-table-scroll .manager-empty:not([data-systems-loading]))' +
      ' .manager-setup-card',
    // The hero panel pads the specimen's 16 on every side.
    expectLayout: {
      controls: [{ selector: '.manager-table-scroll > .manager-empty', styles: 'padding: 16px' }],
    },
    kinds: ['manager', 'systems'],
    // No pattern for `components/EmptyState.svelte`: it is a broad signal, so no case's `sourceMatches` ever sees it.
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerTitleBar\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemsBrowserView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemBrowserInspector\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-selected-normal',
    label: 'Manager — Selected normal',
    smokeLabels: ['manager-selected-normal'],
    // Reached the way the smoke reaches it, by clicking the system row's identity.
    reaches: 'exact',
    query: {},
    steps: [
      { selector: '.manager-system-row[data-system-id="lab-smithing"] .manager-system-identity' },
    ],
    expectView: 'systems',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerTitleBar\.svelte$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemBrowserInspector\.svelte$/,
    ],
  }),
  // The library inspector's weather shortcut open, in the inspector's narrow column
  // with a long authored value, which the GM adds on Gathering settings before returning.
  managerCase({
    id: 'manager-selected-condition-select-long-option',
    label: 'Manager — Selected system weather shortcut list with a long value',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    // Stops on the trigger and clicks no row, so the list is still open when the frame is taken.
    steps: [
      ...gatheringTab('conditions'),
      {
        selector:
          '[data-gathering-condition-panel="weather"] .manager-condition-add .fabricate-field input',
        fill: LONG_WEATHER,
      },
      { selector: '[data-gathering-condition-add="weather"]' },
      { selector: '.manager-scope-return' },
      { selector: '.manager-system-row[data-system-id="lab-herbalism"] .manager-system-identity' },
      { selector: '[data-systems-gathering-condition="weather"] .fabricate-select-trigger' },
    ],
    expectView: 'systems',
    expectSelector:
      '.fabricate-manager > .fabricate-select-popover' +
      ` [data-popover-option="${LONG_WEATHER_ID}"] .fabricate-select-label`,
    expectContained: [{ container: '.fabricate-manager', target: '.fabricate-select-popover' }],
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/SystemBrowserInspector\.svelte$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-rail-expanded',
    label: 'Manager — Rail expanded',
    smokeLabels: ['manager-rail-expanded'],
    // The smoke's counterpart is the expanded baseline it establishes before collapsing.
    reaches: 'exact',
    query: {},
    steps: [
      { selector: '.manager-system-row[data-system-id="lab-smithing"] .manager-system-identity' },
      { selector: '.manager-rail-toggle' },
      { selector: '.manager-rail-toggle' },
    ],
    expectView: 'systems',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerTitleBar\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerNavRail\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerSystemNav\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerWorldNav\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/managerNavItems\.js$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-rail-collapsed',
    label: 'Manager — Rail collapsed',
    smokeLabels: ['manager-rail-collapsed'],
    reaches: 'exact',
    query: {},
    steps: [{ selector: '.manager-rail-toggle' }],
    expectView: 'systems',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerTitleBar\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerNavRail\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerSystemNav\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerWorldNav\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/managerNavItems\.js$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-selected-stacked',
    label: 'Manager — Selected stacked',
    smokeLabels: ['manager-selected-stacked'],
    // Clicks the row, exactly as its normal-width twin does.
    reaches: 'exact',
    query: {},
    steps: [
      { selector: '.manager-system-row[data-system-id="lab-smithing"] .manager-system-identity' },
    ],
    expectView: 'systems',
    position: { width: 1000, height: 700 },
    kinds: ['manager', 'systems', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/apps\/manager\/ManagerTitleBar\.svelte$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemBrowserInspector\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-system-edit-normal',
    label: 'Manager — System edit normal',
    smokeLabels: ['manager-system-edit-normal'],
    reaches: 'exact',
    query: {},
    steps: ['System Overview', { selector: '#system-tab-settings' }],
    expectView: 'system-edit',
    kinds: ['manager', 'system-edit'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/,
      // `ResolutionModeCard` is gone; the shim's four call sites render `RadioCardGroup` directly.
      /^src\/ui\/svelte\/apps\/manager\/ItemPageInspector\.svelte$/,
    ],
  }),
  // The picture in the settings identity card, filled and empty, and the library row beside a glyph.
  ...[
    ['filled', { system: 'lab-smithing' }, '[data-system-art] img'],
    ['empty', { system: 'lab-smithing', systemNoArt: '1' }, '[data-system-art]:not(:has(img))'],
  ].map(([state, query, expectSelector]) =>
    managerCase({
      id: `manager-system-edit-art-${state}`,
      label: `Manager — System edit picture, ${state}`,
      reaches: 'beyond',
      smokeLabels: [],
      query,
      steps: ['System Overview', { selector: '#system-tab-settings' }],
      expectView: 'system-edit',
      expectSelector: `.fabricate-manager ${expectSelector}`,
      expectCenterHit: '[data-system-field="img"]',
      kinds: ['manager', 'system-edit'],
      sourceMatches: [
        /^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/,
        /^src\/ui\/svelte\/apps\/manager\/system\/SystemArtField\.svelte$/,
      ],
    })
  ),
  managerCase({
    id: 'manager-systems-art-library',
    label: 'Manager — System library with one glyph row among pictures',
    reaches: 'beyond',
    smokeLabels: [],
    query: { systemNoArt: '1' },
    steps: [],
    expectView: 'systems',
    expectSelector: '.fabricate-manager .manager-system-row [data-system-art]',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/system\/SystemArt\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemsBrowserView\.svelte$/,
    ],
  }),
  managerCase({
    id: 'manager-system-edit-blocked',
    label: 'Manager — System edit blocked',
    // The system blocker is a warning notice in the stacking region above the first card.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', systemBlocked: '1' },
    steps: ['System Overview', { selector: '#system-tab-settings' }],
    expectView: 'system-edit',
    expectSelector: '[data-system-edit-blocker][data-notice-position="stack"]',
    expectCenterHit: '[data-system-edit-blocker] [data-notice-action]',
    kinds: ['manager', 'system-edit'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/],
  }),
  managerCase({
    id: 'manager-system-edit-alchemy-locked',
    label: 'Manager — System edit, alchemy: multi-step locked off',
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-alchemy' },
    steps: [
      'System Overview',
      { selector: '#system-tab-settings' },
      { selector: '[data-feature-key="multiStepRecipes"]', scroll: true },
    ],
    expectView: 'system-edit',
    expectSelector: '[data-feature-key="multiStepRecipes"].is-feature-disabled',
    expectCenterHit: '[data-feature-key="multiStepRecipes"] .fabricate-toggle',
    // The tile dims its glyph and name only, and the switch keeps its own unavailable face: its
    // track dims, and the button does not, as its opacity would dim the keyboard ring.
    expectLayout: {
      controls: [
        {
          selector: '[data-feature-key="multiStepRecipes"] .manager-feature-tile-head',
          styles: 'opacity: 1',
        },
        {
          selector: '[data-feature-key="multiStepRecipes"] .fabricate-toggle',
          styles: 'opacity: 1',
        },
        {
          selector: '[data-feature-key="multiStepRecipes"] .manager-status-toggle-track',
          styles: 'opacity: 0.45',
        },
      ],
    },
    kinds: ['manager', 'system-edit'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/systemFeatureDefinitions\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-system-edit-validation',
    label: 'Manager — System edit validation tab',
    // The validation tab, which had no frame at all.
    reaches: 'beyond',
    smokeLabels: [],
    // `lab-smithing` stated rather than inherited: the frame's whole content is that system's validation report.
    query: { system: 'lab-smithing' },
    steps: ['System Overview', { selector: '#system-tab-validation' }],
    expectView: 'system-edit',
    // Three claims in one selector, because each alone publishes something this case is not.
    expectSelector:
      '.fabricate-manager [data-system-overview]:has([data-system-overview-counts])' +
      ' [data-system-overview-group="recipe"] [data-overview-issue]',
    kinds: ['manager', 'system-edit'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/SystemOverviewView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/systemValidationGroups\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-system-edit-narrow',
    label: 'Manager — System edit narrow',
    smokeLabels: ['manager-system-edit-narrow'],
    reaches: 'exact',
    query: {},
    steps: ['System Overview', { selector: '#system-tab-settings' }],
    expectView: 'system-edit',
    position: { width: 900, height: 700 },
    kinds: ['manager', 'system-edit', 'responsive'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/],
  }),
  managerCase({
    id: 'manager-system-edit-dirty',
    label: 'Manager — System edit dirty',
    smokeLabels: ['manager-system-edit-dirty'],
    reaches: 'exact',
    query: {},
    // `data-system-details-dirty` appears on an `input` event, so only a typed value lights the Unsaved chip.
    steps: [
      'System Overview',
      { selector: '#system-tab-settings' },
      { selector: '#manager-system-name', fill: 'Karrun Forgecraft (unsaved edit)' },
    ],
    expectView: 'system-edit',
    kinds: ['manager', 'system-edit'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/SystemEditView\.svelte$/],
  }),
  managerCase({
    id: 'manager-system-edit-lists',
    label: 'Manager — World Modifiers list ergonomics',
    smokeLabels: ['manager-system-edit-lists'],
    // The settings-list ergonomics card, with one modifier open and its IconPicker down.
    reaches: 'exact',
    steps: [
      { selector: '#manager-world-nav-rules', press: 'Enter' },
      { selector: '#manager-rules-nav-modifiers', press: 'Enter' },
      { selector: '[data-world-modifier] [data-toggle-modifier]' },
      { selector: '[data-world-modifier] .essence-icon-picker-trigger' },
      // Anchored on the card's title, not the card.
      { selector: '[data-world-modifiers] .manager-card-title', scroll: true },
    ],
    expectView: 'world-modifiers',
    // The one authoring surface: the open row's `min` Stepper proves the check-only bounds pair reached this card.
    expectSelector:
      '.fabricate-manager [data-world-modifiers]' +
      ':has([data-world-modifier-bounds] [data-world-modifier-field="min"])',
    position: { width: 1280, height: 980 },
    kinds: ['manager', 'world'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/world\/WorldModifiersTab\.svelte$/,
      // The icon vocabulary the shared picker lists.
      /^src\/ui\/svelte\/util\/(?:essenceIcons|foundryIconVocabulary|foundryIconCatalogue)\.js$/,
      /^src\/ui\/svelte\/util\/foundryIconCatalogue\.json$/,
      // The positioning seam the open picker's panel is placed by.
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  managerCase({
    id: 'manager-system-edit-modifier-rolls',
    label: 'Manager — World Modifiers rolling entry',
    // Beyond the smoke: the walk opens no modifier entry, and `manager-system-edit-lists` opens a flat one.
    reaches: 'beyond',
    smokeLabels: [],
    // The world modifiers view with one modifier entry opened.
    steps: [
      { selector: '#manager-world-nav-rules', press: 'Enter' },
      { selector: '#manager-rules-nav-modifiers', press: 'Enter' },
      { selector: '[data-world-modifier="hb-mod-luck"] [data-toggle-modifier]' },
      { selector: '[data-world-modifier="hb-mod-luck"]', scroll: true },
    ],
    expectView: 'world-modifiers',
    // The roll note keyed to this entry is the assertion: it is the element the retired rule's copy occupied.
    expectSelector:
      '.fabricate-manager [data-world-modifiers]' +
      ':has([data-world-modifier-roll-note="hb-mod-luck"])',
    // The open editor's row of tokens: a token owns its own centre.
    expectCenterHit: '.fab-expr-input-token',
    position: { width: 1280, height: 980 },
    kinds: ['manager', 'world'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/world\/WorldModifiersTab\.svelte$/],
  }),
]);
