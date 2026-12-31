/**
 * The app ids, default geometry, shared field sets and shared `sourceMatches` patterns the case
 * data files declare their cases with.
 */

export const PLAYER = 'fabricate-app';
export const MANAGER = 'fabricate-crafting-system-manager';

// Only the recomposed Journal's reachable render surfaces claim its frames.
export const JOURNAL_SOURCES =
  /^src\/ui\/svelte\/apps\/journal\/(?:(?:ActionsPanel|ActiveRunsList|GatheringYieldPreview|HistoricalRunDetail|HistoryList|JournalListShell|JournalView|RunCard|RunDetail|RunSummary|StageChoiceBands|StageFutureInputs|StepDetails|ThisRun|TimeRemainingBox)\.svelte|(?:journalHeaderMeta|journalRunStatus|historyPresentation|stageRequirements)\.js)$/;

/** The three GM canvas windows. */
export const CANVAS_BROWSER = 'fabricate-interactable-browser';
export const CANVAS_CONFIG = 'fabricate-interactable-config';
export const CANVAS_MANAGER = 'fabricate-interactables-manager';

/** The three, as a set, for the surface key and the readership predicate. */
export const CANVAS_APPS = Object.freeze([CANVAS_BROWSER, CANVAS_CONFIG, CANVAS_MANAGER]);

/**
 * The shared bulk-edit chrome: the selection toolbar and the panel shell, section and
 * select the Component Studio and the Recipe Studio both render, and the `InspectorPanel` the
 * shell renders its dock through.
 */
export const BULK_EDIT_CHROME_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/(?:Bulk(?:SelectionToolbar|EditPanelShell|EditSection|EditSelect|StagingInset)|InspectorPanel)\.svelte$/;

/**
 * The shared bulk-delete card: the heading, impact statement, standing hint and armed
 * control every studio's set delete renders.
 */
export const BULK_DELETE_CARD_PATTERN = /^src\/ui\/svelte\/apps\/manager\/BulkDeleteCard\.svelte$/;

/** The inspector's filling root and pinned foot, which every bulk panel's dock is. */
export const INSPECTOR_PANEL_PATTERN = /^src\/ui\/svelte\/apps\/manager\/InspectorPanel\.svelte$/;

/** The Checks Studio's route model and draft clones. */
export const CHECKS_ROUTE_MODEL_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/checks\/(checksRouteModel\.svelte|checkDraftClone)\.js$/;

/** The gathering workspace's route model, presenters and draft and modifier handlers. */
export const GATHERING_ROUTE_MODEL_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/gathering(?:RouteModel|Display|DraftHandlers|ModifierHandlers)\./;

/** The gathering task editor and the tabs and cards under `gathering-task/`. */
export const GATHERING_TASK_EDITOR_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/(?:GatheringTaskEditView\.svelte$|gathering-task\/)/;

/** The world-scope model and the drop classification behind the world frames. */
export const WORLD_SCOPE_MODEL_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/(worldScopeModel\.svelte|dropUuidClassification)\.js$/;

/** The Premium crafting-icons advert in the two component screens' headers. */
export const PREMIUM_ICONS_AD_PATTERN =
  /^src\/ui\/svelte\/apps\/manager\/(ManagerPremiumIconsAd\.svelte|premiumIconsAdModel\.js|premiumLinks\.js)$/;

/** What each external Premium link carries: its section of the Premium page, in a new tab. */
const premiumLink = (selector, section) => [
  {
    selector,
    name: 'href',
    value: `https://mistersilver-uk.github.io/fabricate/premium/#${section}`,
  },
  { selector, name: 'target', value: '_blank' },
  { selector, name: 'rel', value: 'noopener noreferrer' },
];

/** The advert's link, to the Relic section. */
export const PREMIUM_RELIC_LINK = Object.freeze(
  premiumLink('[data-premium-icons-ad-link]', 'relic')
);

/** The Downtime preview's button and the page header's link, both to the Downtime section. */
export const PREMIUM_DOWNTIME_LINKS = Object.freeze([
  ...premiumLink('.downtime-preview:not([hidden]) .downtime-cta', 'downtime'),
  ...premiumLink('[data-downtime-unlock]', 'downtime'),
]);

/** The trigger set the three `manager-recipes-bulk-edit*` frames share. */
export const RECIPE_BULK_EDIT_MATCHES = [
  /^src\/ui\/svelte\/apps\/manager\/Recipe/,
  /^src\/ui\/svelte\/apps\/manager\/recipes?\//,
  BULK_EDIT_CHROME_PATTERN,
  /^src\/ui\/model\/recipeBulkEditModel\.js$/,
];

/** The trigger set the ten system Tool Rules list frames share. */
export const TOOL_LIST_MATCHES = [
  /^src\/ui\/svelte\/apps\/manager\/ToolsBrowserView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/tools\/ToolBrowserInspector\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/tools\/toolStudio\.js$/,
];

/** The component rules editor and the cards it renders. */
export const COMPONENT_EDITOR_MATCHES = [
  /^src\/ui\/svelte\/apps\/manager\/ComponentEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/component\/Component(?:CategoryTagsCards|DifficultyCard|EssencesCard|IdentityStrip|SalvageStages|SalvageCard|RulesValidationTab)\.svelte$/,
];

/** The GM read-only stage complication list both studios' stage rows render. */
export const STAGE_COMPLICATION_LIST_MATCH =
  /^src\/ui\/svelte\/apps\/manager\/StageComplicationList\.svelte$/;

/** The ordered progressive stage list the recipe and salvage editors share. */
export const PROGRESSIVE_STAGE_LIST_MATCH =
  /^src\/ui\/svelte\/apps\/manager\/ProgressiveStageList\.svelte$/;

/** The trigger set every system Tool rules editor frame shares. */
export const TOOL_EDITOR_SHELL_MATCHES = [
  /^src\/ui\/svelte\/apps\/manager\/ToolEditView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/tools\/ToolEditorTabs\.svelte$/,
];

/**
 * The literal typed into the World Tools Catalogue's search field by `world-tool-catalogue-search`,
 * and the literal typed into it by `world-tool-catalogue-filtered-empty`.
 */
export const WORLD_TOOL_SEARCH_TERM = 'rune';

/** @type {string} */
export const WORLD_TOOL_SEARCH_MISS_TERM = 'quenching trough';

/**
 * The literal typed into the World > Parties search field by
 * `manager-world-parties-search-filtered`.
 */
export const WORLD_PARTIES_SEARCH_TERM = 'wagon';

/**
 * The literal typed into the Access route's players roster search by
 * `manager-access-recipe-roster-no-match`.
 */
export const ACCESS_ROSTER_SEARCH_MISS_TERM = 'zzz-no-such-user';

/** The player crafting app, split by which resolution mode's body a file belongs to. */
const CRAFTING_MODE_FILES = Object.freeze({
  simple: ['SimpleRecipeBody', 'StepRequirementsList'],
  routedByIngredients: ['IngredientRoutedBody'],
  routedByCheck: ['RoutedByCheckBody', 'OutcomeTierTable'],
  iterative: ['IterativeRecipeBody'],
  progressive: [
    'ProgressiveBody',
    'ProgressiveStageList',
    'ProgressiveStageRow',
    'ProgressiveStageBand',
  ],
});

/** The one not-yet-ready chrome all five player views draw. */
export const PLAYER_VIEW_STATE = /^src\/ui\/svelte\/apps\/PlayerViewState\.svelte$/;

/** The identity row every player detail pane leads with. */
export const PLAYER_DETAIL_HEADER = /^src\/ui\/svelte\/apps\/PlayerDetailHeader\.svelte$/;

/** Everything under `crafting/` that is not one mode's own body. Applies to every crafting case. */
export const CRAFTING_SHARED = new RegExp(
  '^src/ui/svelte/apps/crafting/(?!detail/(' +
    Object.values(CRAFTING_MODE_FILES).flat().join('|') +
    String.raw`)\.svelte$)`
);

/** The body files one resolution mode owns. */
function craftingMode(mode) {
  return new RegExp(
    '^src/ui/svelte/apps/crafting/detail/(' +
      CRAFTING_MODE_FILES[mode].join('|') +
      String.raw`)\.svelte$`
  );
}

export const CRAFTING_SIMPLE = craftingMode('simple');
export const CRAFTING_ROUTED_INGREDIENTS = craftingMode('routedByIngredients');
export const CRAFTING_ROUTED_CHECK = craftingMode('routedByCheck');
export const CRAFTING_PROGRESSIVE = craftingMode('progressive');
export const CRAFTING_ITERATIVE = craftingMode('iterative');

/** The progressive stage list and the row and band it composes; salvage draws them too. */
export const PROGRESSIVE_STAGE_PARTS =
  /^src\/ui\/svelte\/apps\/crafting\/detail\/ProgressiveStage(?:List|Row|Band)\.svelte$/;

/** Bulk salvage / bulk destroy: the fields every one of its cases shares. */
export const BULK_DEFAULTS = Object.freeze({
  reaches: 'beyond',
  smokeLabels: [],
  query: { tab: 'inventory' },
  kinds: ['player', 'inventory', 'bulk'],
  sourceMatches: [
    /^src\/ui\/svelte\/apps\/inventory\//,
    /^src\/ui\/svelte\/stores\/inventory/,
    /^src\/ui\/svelte\/stores\/playerResultOrder/,
    /^src\/ui\/svelte\/util\/salvageYieldRows\.js$/,
    /^src\/utils\/progressiveResultOrder\.js$/,
    // What a bulk row needs, and the two consumers that read it.
    /^src\/ui\/presenters\/(?:salvageCheckNeed|InventoryListingBuilder)\.js$/,
    /^src\/systems\/BulkSalvageService\.js$/,
  ],
});

/** Each app's default window geometry. */
export const DEFAULT_POSITION = Object.freeze({
  [MANAGER]: Object.freeze({ width: 1280, height: 820 }),
  [PLAYER]: Object.freeze({ width: 1280, height: 860 }),
  // The three canvas windows are captured at their declared size, unlike the Manager and the player app.
  [CANVAS_BROWSER]: Object.freeze({ width: 420, height: 620 }),
  [CANVAS_CONFIG]: Object.freeze({ width: 480, height: 680 }),
  [CANVAS_MANAGER]: Object.freeze({ width: 560, height: 680 }),
});

/**
 * The player companion surface: the route key its frames address, the rail control
 * that addresses it, and the render files those frames are evidence about.
 */
export const PLAYER_EXTENSION_ROUTE = 'ext:downtime:projects';
export const PLAYER_EXTENSION_RAIL_BUTTON = `[data-player-nav-tab="${PLAYER_EXTENSION_ROUTE}"]`;
export const PLAYER_EXTENSION_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/PlayerExtensionHost\.svelte$/,
  /^src\/ui\/svelte\/apps\/FabricateAppRoot\.svelte$/,
  /^src\/ui\/playerExtensions\.js$/,
  /^src\/ui\/playerNavModel\.js$/,
  /^src\/ui\/extensionRegistry\.js$/,
]);

/** The shared positioning seam every open popover frame draws. */
export const ANCHORED_POPOVER_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/actions\/anchoredPopover\.js$/,
  /^src\/ui\/svelte\/actions\/typeaheadPanel\.js$/,
  /^src\/ui\/svelte\/util\/overlayBounds\.js$/,
]);

/** The typeahead combobox's holder contract, for a frame whose walk opens a suggestion list. */
export const TYPEAHEAD_COMBOBOX_SOURCE = /^src\/ui\/svelte\/util\/typeaheadCombobox\.svelte\.js$/;

/** An open requirement-row suggestion list, which renders as a child of the application root. */
export const REQUIREMENT_SUGGESTION =
  '.fabricate-manager > .manager-recipe-option-suggestions [data-recipe-option-suggestion]';

/** The environment editor's directory, minus its validation tab. */
export const ENVIRONMENT_DIR_EXCEPT_VALIDATION_TAB =
  /^src\/ui\/svelte\/apps\/manager\/environment\/(?!EnvironmentValidationTab\.svelte$)/;

/** The environment files the browse view renders, from its import graph. */
export const ENVIRONMENT_BROWSE_FILES =
  /^src\/ui\/svelte\/apps\/manager\/environment\/(?:EnvironmentsEmptyActions\.svelte|GatheringConditionPanel\.svelte|TimeOfDayBar\.svelte|timeOfDayBandModel\.js)$/;

/** A count check's default advantage footer: one die either way around the one Roll. */
export const COUNT_ADVANTAGE_FOOTER =
  ':has(.manager-modal-footer button[data-action="disadvantage"] .action-note:text-is("−1 die"))' +
  ':has(.manager-modal-footer button[data-action="normal"][type="submit"])' +
  ':has(.manager-modal-footer button[data-action="advantage"] .action-note:text-is("+1 die"))';

/** The GM library browsers' category totals and page window. */
export const BROWSER_GROUP_COUNTS_MATCH = /^src\/ui\/model\/browserGroupCounts\.js$/;
export const BROWSER_PAGINATION_MATCH = /^src\/ui\/model\/browserPagination\.js$/;

/** The eight manager browsers' lifted-list wiring, and the bulk selection three of them share. */
export const BROWSER_LIST_STATE_MATCH =
  /^src\/ui\/svelte\/apps\/manager\/browserListState\.svelte\.js$/;
export const BULK_SELECTION_MATCH = /^src\/ui\/svelte\/apps\/manager\/bulkSelection\.svelte\.js$/;

/** The component bulk-edit staging model. */
export const COMPONENT_BULK_EDIT_MODEL_MATCH = /^src\/ui\/model\/componentBulkEditModel\.js$/;

/** The vocabulary reference counts the tag pickers and both vocabulary screens draw. */
export const VOCABULARY_USAGE_MATCH = /^src\/ui\/model\/vocabularyUsage\.js$/;

/** The environment editor's draft, writes, validation and composition. */
export const ENVIRONMENT_EDITOR_STATE_MATCHES = Object.freeze([
  /^src\/ui\/svelte\/stores\/adminEnvironment(?:DraftSection|WriteActions)\.js$/,
  /^src\/ui\/model\/environment(?:Validation|Composition)\.js$/,
]);
