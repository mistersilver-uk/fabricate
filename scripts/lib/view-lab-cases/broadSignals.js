// ratchet-exempt(file-size): each published specimen case is named in the broad-signal list of the component it mounts, so the action menu's unavailable cases join its list here
/**
 * Signals too broad to attribute to one window, and the frames they select instead: the shared
 * primitives, the representative pair, and the per-file overrides that name a visible state.
 */

import { managerPrimitiveNamesByEvidence } from '../designSystemPrimitives.js';

/**
 * Signals too broad to attribute to one window. A shared primitive or a global stylesheet can
 * affect every window, so selecting every case would make the evidence set useless noise.
 */
export const MANAGER_PRIMITIVES = managerPrimitiveNamesByEvidence('broad');

export const BROAD_SIGNAL_PATTERN = new RegExp(
  [
    '^styles/',
    '^src/ui/svelte/components/',
    String.raw`^src/ui/theme\.js$`,
    String.raw`^src/ui/svelte/apps/manager/(${MANAGER_PRIMITIVES.join('|')})\.svelte$`,
  ].join('|')
);

/**
 * Deliberate visible states that a broad primitive's representative pair does not contain. Each
 * entry is attributed on its own, so keep one key per Prettier entry; an edit outside this map
 * selects surface coverage.
 */
export const BROAD_SIGNAL_CASE_OVERRIDES = Object.freeze({
  // The tint palette's selected tile, its cursor and its grid form: the New-biome popover at rest
  // and under the cursor, the biome edit palette, and the inline strip in the world essence entry
  // and the catalogue's bulk panel.
  'src/ui/svelte/components/TintPicker.svelte': Object.freeze([
    'manager-gathering-biome-colour-popover',
    'world-essence-entry-dirty',
    'manager-gathering-biome-colour-popover-cursor',
    'manager-gathering-biome-colour-popover-cursor-selected',
    'manager-gathering-biome-colour-edit-popover',
    'world-essence-catalogue-bulk',
  ]),
  'src/ui/svelte/components/TintPickerButton.svelte': Object.freeze([
    'manager-gathering-biome-colour-popover',
  ]),
  // The swatch strip: the inline strip in the world essence entry and the catalogue's
  // bulk panel, its specimen mounted through the published seam, and the three frames that mount it
  // with and without a Fabricate root above its target.
  'src/ui/svelte/components/TintSwatches.svelte': Object.freeze([
    'world-essence-entry-dirty',
    'world-essence-catalogue-bulk',
    'manager-published-tint-swatches-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // Each run control maps to a state that actually renders it. Then the Workpiece view's bar, which
  // draws no primary and no pause: its action cards, its step done and its cancel.
  'src/ui/svelte/components/RunActionBar.svelte': Object.freeze([
    'fabricate-journal-lifecycle-ready-single',
    'fabricate-journal-lifecycle-cancel-confirmation',
    'fabricate-journal-lifecycle-paused',
    'fabricate-journal-lifecycle-waiting-auto-eligible',
    'player-journal-iterative-cards',
    'player-journal-iterative-step-done',
    'player-journal-iterative-cancel',
  ]),
  // The journal tab's clock, drawn by `FabricateAppRoot` on every journal frame. This compact-
  // history frame is one that `FabricateAppRoot` selects; then the three frames that mount it
  // through the published seam with and without a Fabricate root above its target.
  'src/ui/svelte/components/WorldClockChip.svelte': Object.freeze([
    'fabricate-journal-history-batch-full-1240',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The read-only row, and every frame that paints a partly delivered essence.
  // The openable row's button: a Tool, an ingredient and a result, and a veiled progressive stage.
  'src/ui/svelte/components/DetailsButton.svelte': Object.freeze([
    'player-crafting-item-details-default',
    'player-crafting-item-details-tool',
    'player-crafting-item-details-choice',
    'player-crafting-progressive-hidden',
  ]),
  'src/ui/svelte/components/SlotRow.svelte': Object.freeze([
    'fabricate-journal-lifecycle-waiting-open-choice',
    'fabricate-journal-lifecycle-material-shortage',
    'fabricate-journal-lifecycle-legacy',
  ]),
  'src/ui/svelte/components/SlotTile.svelte': Object.freeze([
    'fabricate-journal-lifecycle-waiting-open-choice',
    'fabricate-journal-lifecycle-open-choice-focused',
    'fabricate-journal-lifecycle-material-shortage',
    'player-crafting-essence-pool-shared',
    'player-crafting-essence-shopping',
    'player-crafting-pick-for-me',
  ]),
  // The Journal's open slot, and the crafting held-stack picker that adapts it.
  'src/ui/svelte/components/ChoiceOptionList.svelte': Object.freeze([
    'player-crafting-stack-picker',
  ]),
  // The crafting rail's band with a chosen short frame, and the Journal stage's band.
  'src/ui/svelte/components/ChoiceBand.svelte': Object.freeze([
    'player-crafting-all-of-short',
    'fabricate-journal-lifecycle-waiting-open-choice',
  ]),
  // The kicker-and-hint row: the crafting rail's fixed region over its band, the Journal stage's
  // band under its slot row, and a started stage's receipt.
  'src/ui/svelte/components/KickerHeading.svelte': Object.freeze([
    'player-crafting-all-of-met',
    'fabricate-journal-lifecycle-waiting-open-choice',
    'fabricate-journal-lifecycle-stage-consumed',
    // And the published kicker heading specimens, which mount it through the seam.
    'manager-published-kicker-heading-specimen',
    'manager-published-kicker-heading-specimen-light',
  ]),
  // The Journal's shared essence stage and crafting's pool.
  'src/ui/svelte/components/EssencePool.svelte': Object.freeze([
    'fabricate-journal-lifecycle-essence-shared',
    'player-crafting-essence-pool',
    'player-crafting-essence-overshoot',
  ]),
  // Then the Workpiece view's per-step progress, and the closed record's failed step.
  'src/ui/svelte/components/RunProgress.svelte': Object.freeze([
    'fabricate-journal-lifecycle-past-stage',
    'player-journal-iterative-idle',
    'player-journal-iterative-history',
  ]),
  // The data table: the crafting detail's tool and output groups, one holding a choice group; then an
  // iterative recipe's Counters table, with its hint and footer; then the Workpiece view's paged
  // Sessions, whose pager takes the compact density; then the published tables that fill their boxes.
  'src/ui/svelte/components/DataTable.svelte': Object.freeze([
    'player-crafting-results-choice-group',
    'manager-recipe-edit-iterative',
    'player-journal-iterative-sessions',
    'manager-published-data-table-fill-specimen',
  ]),
  // The progress cell of the table above, on the published specimen's Tracking table.
  'src/ui/svelte/components/DataTableProgress.svelte': Object.freeze([
    'manager-published-data-table-specimen',
  ]),
  // The identity cell of the same table, on the identity specimen's five widths.
  'src/ui/svelte/components/DataTableIdentity.svelte': Object.freeze([
    'manager-published-data-table-identity-specimen',
  ]),
  // The chip cell of the same table, on the published specimen's Claims table, and of the tree table.
  'src/ui/svelte/components/DataTableChips.svelte': Object.freeze([
    'manager-published-data-table-specimen',
    'manager-published-tree-table-specimen',
  ]),
  // The actions cell of the same table, on the published specimen's Claims table.
  'src/ui/svelte/components/DataTableActions.svelte': Object.freeze([
    'manager-published-data-table-specimen',
  ]),
  // The status cell of the same table, on the filled specimen's empty table and its glyphed action.
  'src/ui/svelte/components/DataTableStatus.svelte': Object.freeze([
    'manager-published-data-table-fill-specimen',
  ]),
  // The typeahead: the limits tab's two 38px fields, and each site's open list; then
  // the specimens that mount it through the published seam.
  'src/ui/svelte/components/Typeahead.svelte': Object.freeze([
    'manager-recipe-item-limits',
    'manager-recipe-item-limits-suggestions',
    'manager-gathering-task-drop-modifier-suggestions',
    'manager-published-typeahead-specimen',
    'manager-published-typeahead-no-match',
    'manager-published-typeahead-free-text',
    'manager-published-typeahead-open-on-empty',
  ]),
  // The list and grid switch: the essence browser in each arrangement, and the Crafting
  // Action browser in each.
  'src/ui/svelte/components/ViewToggle.svelte': Object.freeze([
    'manager-essences-normal',
    'manager-essences-grid',
    'manager-iterative-actions',
    'manager-iterative-actions-grid',
  ]),
  // The cross-reference list: the inventory inspector, a tool's Required for and an
  // essence's Contributing.
  'src/ui/svelte/components/XrefList.svelte': Object.freeze([
    'player-inventory',
    'player-inventory-xref-tool',
    'player-inventory-xref-essence',
  ]),
  // The published tier track: its column ladder and its bar layout mounted through the seam.
  'src/ui/svelte/components/TierTrack.svelte': Object.freeze([
    'manager-published-tier-track-specimen',
    'manager-published-tier-track-bar-specimen',
  ]),
  // The published tree table: the category tree mounted through the seam, searched, searched for
  // nothing, and with one drag held over each kind of target.
  'src/ui/svelte/components/TreeTable.svelte': Object.freeze([
    'manager-published-tree-table-specimen',
    'manager-published-tree-table-search',
    'manager-published-tree-table-search-empty',
    'manager-published-tree-table-drag-into',
    'manager-published-tree-table-drag-after',
    'manager-published-tree-table-drag-end',
    'manager-published-tree-table-drag-refused',
  ]),
  // The control caption, mounted through the published seam in the leaves specimen.
  'src/ui/svelte/components/Caption.svelte': Object.freeze(['manager-published-leaves-specimen']),
  // The log list: the Finished list with a failed entry open, and a cancelled one open; then the
  // three frames that mount it through the published seam with and without a Fabricate root.
  'src/ui/svelte/components/LogList.svelte': Object.freeze([
    'fabricate-journal-lifecycle-finished-failure',
    'fabricate-journal-lifecycle-finished-cancelled',
    'manager-published-log-list-divided-specimen',
    'manager-published-log-list-divided-specimen-480',
    'manager-published-log-list-divided-specimen-260',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The instruments over the fill leaf: the run detail's stage track and a run card's,
  // then its specimens mounted through the published seam, and the failed
  // step's full danger bar in the closed record.
  'src/ui/svelte/components/StageBars.svelte': Object.freeze([
    'fabricate-journal-lifecycle-past-stage',
    'fabricate-journal-lifecycle-waiting-auto-eligible',
    'manager-published-stage-bars-specimen',
    'manager-published-stage-bars-forms-specimen',
    'player-journal-iterative-history',
  ]),
  // The essence pool's per-essence meters, in crafting and on the journal's shared essence stage;
  // then the workpiece's counter meters with their route marks.
  'src/ui/svelte/components/Meter.svelte': Object.freeze([
    'player-crafting-essence-pool',
    'fabricate-journal-lifecycle-essence-shared',
    'manager-published-leaves-specimen',
    'player-journal-iterative-cards',
    'player-journal-iterative-routes',
  ]),
  // One chance bar of each scale, and the Checks Studio's odds histogram and one-outcome chart.
  'src/ui/svelte/components/BandedBar.svelte': Object.freeze([
    'player-gathering-task-ready',
    'player-gathering-events',
    'manager-checks-crafting-odds-enumerable',
    'manager-checks-count-botch-odds',
    'manager-published-leaves-specimen',
  ]),
  // The rule row: an opened trigger, a counting check's presets, an attached drop modifier,
  // and a Crafting Action effect's workpiece rule.
  'src/ui/svelte/components/RuleRow.svelte': Object.freeze([
    'manager-checks-crafting-tier-step',
    'manager-checks-v3-count-triggers',
    'manager-gathering-task-drop-condition-modifier-attached',
    'manager-iterative-action-edit-effect-expanded',
  ]),
  // Its sentence: an opened trigger's lead and quotation, and a counting check's net successes.
  'src/ui/svelte/components/RuleSentence.svelte': Object.freeze([
    'manager-checks-crafting-tier-step',
    'manager-checks-v3-count-triggers',
  ]),
  // No app caller: one frame per instrument over the leaf (stage, meter, band),
  // then the leaves specimen and the centred bar's neutral band.
  'src/ui/svelte/components/FillBar.svelte': Object.freeze([
    'fabricate-journal-lifecycle-past-stage',
    'player-crafting-essence-pool',
    'player-gathering-task-ready',
    'manager-published-leaves-specimen',
    'manager-published-fill-bar-bands-specimen',
  ]),
  // Then the Workpiece view's step browser, on a past and a future step.
  'src/ui/svelte/components/StageNav.svelte': Object.freeze([
    'fabricate-journal-lifecycle-past-stage',
    'fabricate-journal-lifecycle-future-stage',
    'player-journal-iterative-past-step',
    'player-journal-iterative-future-step',
  ]),
  // `HistoricalRunDetail` renders this card too, so a change moves the multi-stage history cards as well.
  'src/ui/svelte/components/StageCard.svelte': Object.freeze([
    'fabricate-journal-lifecycle-ready-single',
    'fabricate-journal-lifecycle-past-stage',
    'fabricate-journal-lifecycle-future-stage',
    'fabricate-journal-lifecycle-claim-retained',
    'fabricate-journal-lifecycle-history-multi-success',
  ]),
  // The dense result rows, then one per selectable site: the Journal's Active runs, the gathering
  // environments, tasks and events, a selected uncraftable recipe, the alchemy recipe and component
  // rows and chooser cards, the inventory's inspected and bulk-selected cards, the essence editor's
  // inert preview card, and the crafting routes' dense product rows.
  'src/ui/svelte/components/ListRow.svelte': Object.freeze([
    'fabricate-journal-lifecycle-ready-single',
    'fabricate-journal-lifecycle-finished-success',
    'fabricate-journal-lifecycle-gathering-d100',
    'fabricate-journal-lifecycle-gathering-check',
    'fabricate-journal',
    'player-gathering-environments',
    'player-gathering-task-ready',
    'player-gathering-events',
    'player-crafting-check-unrollable-status',
    'player-inventory',
    'player-inventory-bulk-mixed',
    'manager-essence-edit-first-state',
    'player-crafting-ingredient-routed',
    'player-alchemy-known-recipe',
    'player-alchemy-workbench',
    'player-alchemy-chooser',
    // The specimens that mount it through the published seam.
    'manager-published-leaves-specimen',
    'manager-published-list-row-aside-specimen',
    'manager-published-list-row-slots-specimen',
    'manager-published-list-row-forms-specimen',
    'manager-published-list-row-tones-specimen',
  ]),
  // A browse list's loading and error forms: the systems library loading, the
  // environment browser's failed load and the Knowledge roster loading, then both forms mounted
  // through the published seam, the error's Try again action among them.
  'src/ui/svelte/components/ListState.svelte': Object.freeze([
    'manager-systems-loading',
    'manager-environments-load-error',
    'manager-knowledge-loading',
    'manager-published-leaves-specimen',
  ]),
  // The preview scale, the two historical branches no other frame draws, and the gathering
  // preview's authored-order scale, closed and with its breakdown open; then the
  // shared-model history rows at both widths.
  'src/ui/svelte/components/YieldScale.svelte': Object.freeze([
    'fabricate-journal-lifecycle-gathering-d100',
    'fabricate-journal-history-data-legacy-row-rolls-1240',
    'fabricate-journal-history-data-unknown-material-resolution-1240',
    'fabricate-journal-history-data-shared-roll-control-1240',
    'fabricate-journal-history-data-shared-roll-control-1024',
    'fabricate-journal-history-data-settled-zero-1240',
    'fabricate-journal-history-data-settled-zero-1024',
    'player-gathering-task-ready',
    'player-gathering-drop-open',
  ]),
  // The Journal's gathering ladder and its banded routes, crafting's and salvage's routed tiers,
  // before and after a roll.
  'src/ui/svelte/components/OutcomeLadder.svelte': Object.freeze([
    'fabricate-journal-lifecycle-gathering-check',
    'player-journal-routed-bands-under-crafting',
    'player-journal-routed-bands-under-attribute',
    'player-journal-routed-bands-under-multiply',
    'player-crafting-routed-by-check',
    'player-crafting-routed-tier-reward',
    'player-crafting-routed-reached',
    'player-salvage-routed-dc',
    'player-salvage-count-routed',
    'player-salvage-count-routed-botch',
    'player-salvage-fixed-routed',
    'player-salvage-under-routed',
    'player-salvage-routed-reached',
  ]),
  // The shared die tiles: the simulator's rolled pool, marked, and a botch's cancels.
  'src/ui/svelte/components/DiceTiles.svelte': Object.freeze([
    'manager-checks-count-over-rolled',
    'manager-checks-count-botch',
    // The dashed bought tile, on the result box and the simulator.
    'player-crafting-roll-result-count-bought',
    'manager-checks-count-simulator-bought',
  ]),
  // The shared icon picker.
  'src/ui/svelte/components/IconPicker.svelte': Object.freeze([
    'manager-system-edit-lists',
    // The picker mounted through the published seam: the list open, and a keyboard choice.
    'manager-published-icon-picker-specimen',
    'manager-published-icon-picker-choice',
    // Its published tint, in the companion forms specimen.
    'manager-published-companion-forms-specimen',
    // Its icon-only trigger and its captioned trigger's name.
    'manager-published-icon-picker-forms-specimen',
    // The four that mount it with and without a Fabricate root above its target, one with its list
    // open on the standalone layer.
    'published-standalone',
    'published-standalone-light',
    'published-standalone-icon-picker-open',
    'published-standalone-in-window',
  ]),
  // The most-used control in the app; the outcome tiers' Failure row is its formatted null endpoint.
  // Then the two published-seam specimens, the forms specimen, the companion forms' dense rung, and
  // the three that mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/Stepper.svelte': Object.freeze([
    'manager-gathering-economy-actors',
    'manager-checks-parity-outcomes-multiply',
    'manager-published-steppers-specimen',
    'manager-published-steppers-button-focus',
    'manager-published-button-forms-specimen',
    'manager-published-companion-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The manager's one selection box, whose `sm` size has one caller and is absent from both representative frames,
  // and the forms the published seam draws, its decorative rows among them.
  'src/ui/svelte/components/SelectionCheckbox.svelte': Object.freeze([
    'manager-tool-prerequisites-selected-1280x720',
    'manager-published-selection-checkbox-specimen',
    'manager-published-checkbox-rows-specimen',
  ]),
  // The app's one art tile, which is the change that earned it an entry.
  'src/ui/svelte/components/Medallion.svelte': Object.freeze([
    'world-component-entry-essences',
    'manager-published-leaves-specimen',
    'manager-published-medallion-text-specimen',
  ]),
  // The manager's on/off switch, three frames chosen per host rather than per state, then the three
  // published-seam specimens, the three that mount it with and without a Fabricate root above its
  // target, and the labelled form the seam draws.
  'src/ui/svelte/components/StatusToggle.svelte': Object.freeze([
    'manager-system-edit-normal',
    'coverage-mode-routed-check-checks',
    'manager-tool-parity-04-requirements-1280x720',
    'manager-published-controls-specimen',
    'manager-published-buttons-specimen',
    'manager-published-toggles-specimen',
    'manager-published-toggle-labels-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The range bar's marker, drawn only by the time-of-day bar: its clock line and dot.
  'src/ui/svelte/components/RangeBarMarker.svelte': Object.freeze([
    'manager-gathering-time-of-day-bar',
  ]),
  // Both check-strip frames, for the same two-mode reasoning `SearchablePopover` carries below, and
  // the time-of-day bar's markers, rail and start binding.
  'src/ui/svelte/components/ThresholdBandStrip.svelte': Object.freeze([
    'manager-checks-simple-two-band-strip',
    'coverage-mode-routed-check-checks',
    'manager-gathering-time-of-day-bar',
  ]),
  // The manager's labelled form field, on 81 call sites and in neither representative frame,
  // plus the captions the kicker reaches, two scoped captions it must leave alone, the
  // specimens that mount it through the published seam, and the three that
  // mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/Field.svelte': Object.freeze([
    'manager-gathering-task-editor-normal',
    'manager-system-edit-normal',
    'manager-recipe-edit-results-currency-body-filled',
    'manager-recipe-edit-results-currency-body-empty',
    'manager-selected-condition-select-long-option',
    'manager-checks-crafting-trigger-break-tools',
    'manager-gathering-task-stamina-modifier-list',
    'world-tool-entry',
    'interactables-config-configured',
    'manager-component-edit-salvage',
    'player-crafting-roll-prompt-basic',
    'manager-import-folder-mapping',
    'manager-published-field-specimen',
    'manager-published-field-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The manager's icon-only button: 36 callers, and the representative pair reaches only its neutral
  // state, so the published-seam specimen shows every role, the two compact sizes and the
  // keyboard-focused ghost-danger, and the forms specimen its small rungs; then the three that
  // mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/IconButton.svelte': Object.freeze([
    'world-modifiers',
    'manager-environment-edit-blind-weights',
    'manager-published-icon-buttons-specimen',
    'manager-published-button-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The manager's filter bar, extracted from 11 hand-written toolbar sections: the
  // pane host, the gathering panel, and the three hosts that pad their own content; then the three
  // frames that mount it through the published seam with and without a Fabricate root.
  'src/ui/svelte/components/FilterBar.svelte': Object.freeze([
    'world-component-catalogue',
    'manager-environments-browse-normal',
    'manager-essences-normal',
    'world-tool-catalogue',
    'interactables-browser-tools',
    'world-vocabulary',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The search field: the default 38px shell in each browse toolbar, the roster and the
  // Tools library card, the compact form in the task editor and the entry systems card, the
  // specimens that mount it through the published seam, and the three that
  // mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/SearchField.svelte': Object.freeze([
    'manager-gathering-task-editor-normal',
    'manager-knowledge-owned-copies',
    'manager-recipes-normal',
    'manager-recipes-narrow',
    'manager-books-scrolls-normal',
    'manager-gathering-tasks-browse-normal',
    'manager-default-selection',
    'manager-access-recipe-selected',
    'manager-tool-parity-01-library-1280x720',
    'world-component-entry-systems',
    'manager-published-search-specimen',
    'manager-published-search-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The card shell, extracted from 80 hand-written inspector-card sections, and the tool and travel
  // inspectors whose cards are not pane-sized. Then the specimen of its published tones and head,
  // and the three specimens that mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/InspectorCard.svelte': Object.freeze([
    'manager-essences-disabled-in-use',
    'coverage-mode-routed-check-checks',
    'manager-published-leaves-specimen',
    'manager-tool-parity-01-library-1280x720',
    'manager-world-travel-realms-normal',
    'manager-world-travel-map-normal',
    'manager-world-travel-map-empty',
    'manager-published-card-tones-specimen',
    // The flush card filled round a divided list and an edge pager.
    'manager-published-log-list-divided-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The percentage slider: it is under `components/`, so no case's `sourceMatches` is ever consulted for it.
  'src/ui/svelte/components/ChanceSlider.svelte': Object.freeze(['world-tool-entry']),
  // An actor's portrait, the first entry gained by a primitive arriving rather than an extraction leaving.
  'src/ui/svelte/components/Avatar.svelte': Object.freeze([
    'manager-knowledge-owned-copies',
    'manager-published-leaves-specimen',
  ]),
  // The editor tab strip, the first key gained because a component moved rather than acquired a state.
  'src/ui/svelte/components/EditorTabs.svelte': Object.freeze([
    'manager-system-edit-normal',
    'manager-recipe-item-overview',
    'manager-recipe-item-validation',
    'manager-checks-section-badged-and-dotted',
    'manager-environment-edit-events',
    'manager-knowledge-learned-lost-copy',
    'interactables-browser-tasks',
    // One frame per remaining render site, and the tool strip's 832 to 900px rung.
    'manager-tool-parity-05-validation-1280x720',
    'manager-tool-parity-06-breakage-900x700',
    'manager-essence-edit-validation',
    'manager-recipe-edit-validation',
    'manager-gathering-task-editor-normal',
    'manager-component-edit-validation',
    'world-component-entry-validation',
    'world-essence-entry',
    'world-tool-entry-validation',
    'player-salvage',
    'player-gathering-events',
    // The strip mounted through the published seam, keyboard-selected, and the three
    // that mount it with and without a Fabricate root above its target.
    'manager-published-tabs-specimen',
    'manager-published-tabs-fill-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The page header: the Tool library's header, and the Tool editor's on a tab.
  'src/ui/svelte/components/PageHeader.svelte': Object.freeze([
    'manager-tool-parity-01-library-1280x720',
    'manager-tool-parity-04-requirements-1280x720',
    // And the published page header specimens, which mount it through the seam.
    'manager-published-page-header-specimen',
    'manager-published-page-header-specimen-light',
  ]),
  // The manager's title band, on the seven frames ManagerTitleBar's own cases draw.
  'src/ui/svelte/components/AppTitleBar.svelte': Object.freeze([
    'manager-default-selection',
    'manager-systems-empty',
    'manager-selected-normal',
    'manager-rail-expanded',
    'manager-rail-collapsed',
    'manager-selected-stacked',
    'manager-world-downtime-test-companion-installed',
  ]),
  // The app navigation: the manager sidebar expanded and collapsed, and the player rail, its icon variant.
  'src/ui/svelte/components/NavSidebar.svelte': Object.freeze([
    'manager-rail-expanded',
    'manager-rail-collapsed',
    'fabricate-app-shell',
  ]),
  // Its labelled rows and groups, which only the manager sidebar draws, and the two
  // cases that measure an open group's box.
  'src/ui/svelte/components/NavSidebarRows.svelte': Object.freeze([
    'manager-rail-expanded',
    'manager-rail-collapsed',
    'manager-recipes-normal',
    'manager-world-travel-with-gathering-expanded',
  ]),
  // The validation surface per framed host: it reads alike in each mode; then its specimen mounted
  // through the published seam.
  'src/ui/svelte/components/EditorValidationSurface.svelte': Object.freeze([
    'manager-checks-validation',
    'manager-recipe-item-validation-blocked',
    'manager-recipe-edit-validation',
    'manager-checks-validation-retired-placeholder',
    'manager-recipe-edit-iterative-validation',
    'manager-component-edit-validation',
    'manager-essence-edit-validation',
    'manager-environment-validation',
    'manager-gathering-task-editor-validation',
    'world-tool-entry-validation',
    'world-component-entry-validation',
    'manager-tool-stress-invalid-validation',
    'manager-tool-parity-05-validation-1280x720',
    'manager-system-edit-validation',
    'manager-iterative-validation',
    'manager-published-validation-surface-specimen',
  ]),
  // The shared empty panel, then the player window's `note` line, the `inline` form,
  // a `compact fill` journal body and the hero in a narrow host.
  'src/ui/svelte/components/EmptyState.svelte': Object.freeze([
    'manager-systems-empty',
    'world-tool-entry-on-break-repair-tag-picker-empty',
    'world-tool-catalogue-filtered-empty',
    'manager-gathering-task-availability-feedback-normal',
    'manager-gathering-task-availability-feedback-narrow',
    'manager-gathering-event-availability-feedback-normal',
    'manager-gathering-event-availability-feedback-narrow',
    'manager-published-leaves-specimen',
    'player-inventory-bulk-none-salvageable',
    'manager-component-complications-empty',
    'fabricate-journal-history-batch-empty-1240',
    'player-alchemy-workbench',
  ]),
  'src/ui/svelte/components/DropTarget.svelte': Object.freeze([
    'manager-books-scrolls-normal',
    'world-tool-entry-on-break-replace-drag-over',
  ]),
  // The link field: the world Tool screens, then at least one frame of each of its nine other hosts.
  'src/ui/svelte/components/ItemDropZone.svelte': Object.freeze([
    'world-tool-catalogue-list-head',
    'world-tool-entry-overview',
    'world-tool-entry-unlinked',
    'world-tool-entry-source-missing',
    'world-component-entry-definition',
    'world-component-catalogue',
    'world-essence-entry',
    'manager-environment-edit-scene-linked',
    'manager-environment-edit-scene-unlinked-narrow',
    'manager-recipe-item-overview',
    'manager-essence-edit-on-craft',
    'manager-checks-crafting-dynamic-dc',
    'manager-checks-v3-count-additional-dice-macro',
    'manager-checks-v3-count-additional-dice-macro-narrow',
    'manager-checks-v3-count-additional-dice-macro-pair',
    'manager-checks-v3-count-additional-dice-macro-pair-narrow',
    'manager-component-complications-macro-linked',
    'manager-component-complications-macro-missing',
    // And the published leaves specimen, which mounts it through the seam.
    'manager-published-leaves-specimen',
  ]),
  // The radio-card group, the player's crafting routes, and the
  // Crafting Settings, Checks Studio and Journal faces it converged.
  'src/ui/svelte/components/RadioCardGroup.svelte': Object.freeze([
    'world-tool-entry-requirements',
    'manager-tool-parity-03-breakage-1280x720',
    'player-crafting-ingredient-routed',
    'manager-crafting-settings',
    'manager-checks-crafting-modifiers',
    'fabricate-journal-lifecycle-ingredient-route',
    // The group mounted through the published seam, keyboard-chosen, and the three
    // that mount it with and without a Fabricate root above its target.
    'manager-published-option-cards-specimen',
    // The manual group beneath it, whose arrow key moves focus alone.
    'manager-published-option-cards-manual',
    // The `multiple` group at its cap, the capped card disabled.
    'manager-published-option-cards-multiple',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The titled status card, and it gains an override in the same commit that moves it.
  'src/ui/svelte/components/ToggleCard.svelte': Object.freeze([
    'manager-recipe-edit-normal',
    'manager-recipe-edit-results-failure-optin',
    'manager-published-toggle-card-tones-specimen',
  ]),
  // The disclosure card, which no in-app frame draws: the specimens that mount it through the
  // published seam, and the three that mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/Disclosure.svelte': Object.freeze([
    'manager-published-disclosure-specimen',
    'manager-published-disclosure-title-specimen',
    'manager-published-disclosure-title-specimen-light',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The duration field: the recipe Overview's Duration card, the step list's triggers and an open
  // step's columns, each iterative rest state, its specimen mounted through the published seam,
  // and the three frames that mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/DurationField.svelte': Object.freeze([
    'manager-recipe-edit-overview-routing-default',
    'manager-recipe-edit-multistep',
    'manager-recipe-edit-step-open',
    'manager-recipe-edit-iterative-rest',
    'manager-recipe-edit-iterative-rest-unnamed',
    'manager-recipe-edit-iterative-rest-none',
    'manager-published-duration-field-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // A third entry, and it is a third mode rather than a third instance.
  'src/ui/svelte/components/SearchablePopover.svelte': Object.freeze([
    'manager-world-parties-actor-picker',
    'manager-world-parties-realm-override-picker',
    'manager-gathering-task-availability-menu',
    'player-actor-picker',
    'manager-recipe-edit-tag-picker',
    'world-tool-entry-on-break-repair-tag-picker-empty',
    // A seventh, and it is the primitive's grid list form.
    'manager-essences-source-picker',
    // An eighth and a ninth: the primitive's multi-select mode and the caller that stays open without it.
    'player-crafting-sources-picker',
    'manager-recipe-item-contents-picker',
  ]),
  // The art picker: filled art, the event's art, locked art, and the depleted marker
  // filled and empty.
  'src/ui/svelte/components/ArtPicker.svelte': Object.freeze([
    'manager-recipe-edit-normal',
    'manager-gathering-task-editor-normal',
    'manager-gathering-event-availability-feedback-normal',
    'manager-environment-edit-placeholder',
    'manager-gathering-task-depleted-image-filled',
    'manager-gathering-task-depleted-image-empty',
  ]),
  // The routing line: a routed result set in each routed mode, Assign open, and each
  // state it draws — shared, long and truncated, unreachable, by default, struck tiers, and the
  // longest hint at the floor.
  'src/ui/svelte/components/RouteSources.svelte': Object.freeze([
    'coverage-mode-routed-ingredients-results',
    'coverage-mode-routed-check-results',
    'manager-recipe-edit-results-failure-tier',
    'manager-recipe-edit-results-routed-shared',
    'manager-recipe-edit-results-routed-shared-narrow',
    'manager-recipe-edit-results-routed-unreachable',
    'manager-recipe-edit-results-routed-default',
    'manager-recipe-edit-results-routed-assign',
    'manager-recipe-edit-results-routed-check-stale',
    'manager-recipe-edit-results-routed-check-policy-hint-narrow',
  ]),
  // The routing overview: the salvage well's outcome routing, at rest and shared at
  // the declared floor, and the recipe Overview's routing card in each state it draws.
  'src/ui/svelte/components/RoutingOverview.svelte': Object.freeze([
    'manager-component-edit-salvage',
    'manager-component-edit-salvage-routed-narrow',
    'manager-recipe-edit-overview-routing-ingredients',
    'manager-recipe-edit-overview-routing-default',
    'manager-recipe-edit-overview-routing-check',
    'manager-recipe-edit-overview-routing-check-narrow',
    'manager-recipe-edit-overview-routing-check-permitted',
    'manager-recipe-edit-overview-routing-distinct',
    'manager-recipe-edit-overview-routing-multistep',
  ]),
  // The set card: an ingredient set, a routed result set in each routed mode, the
  // reserved pair and a salvage group.
  'src/ui/svelte/components/SetCard.svelte': Object.freeze([
    'manager-recipe-edit-ingredients-sets',
    'coverage-mode-routed-ingredients-results',
    'coverage-mode-routed-check-results',
    'manager-recipe-edit-results-alchemy',
    'manager-component-edit-salvage',
    'manager-recipe-edit-ingredients-check-rename',
    'manager-recipe-edit-tools-ingredient-sets',
    'manager-recipe-edit-results-routed-unreachable',
    'manager-recipe-edit-results-set-menu',
    'manager-recipe-edit-results-set-menu-narrow',
    'manager-recipe-edit-results-alchemy-narrow',
    'manager-recipe-edit-results-failure-optin-on',
  ]),
  // The set picker: the session form, and the staged form closed, open, staged and over its bound.
  'src/ui/svelte/components/SetPicker.svelte': Object.freeze([
    'player-crafting-sources-picker',
    'manager-recipe-item-contents',
    'manager-recipe-item-contents-picker',
    'manager-recipe-item-contents-picker-staged',
    'manager-recipe-item-contents-overflow',
  ]),
  // The primitive's portaled panel, which draws the whole of what a picker presents.
  // Fourteen frames rather than the parent's nine, because the panel is also what `Select`,
  // `ModifierPillSelect` and `IconPicker` open, and the three `Select` frames are the
  // only ones that draw it with no header and no search row — the shape most importers get.
  'src/ui/svelte/components/SearchablePopoverPanel.svelte': Object.freeze([
    'manager-world-parties-actor-picker',
    'manager-world-parties-realm-override-picker',
    'manager-gathering-task-availability-menu',
    'player-actor-picker',
    'manager-recipe-edit-tag-picker',
    'manager-recipe-edit-tag-picker-new-tag',
    'manager-recipe-edit-tag-picker-new-tag-created',
    'world-tool-entry-on-break-repair-tag-picker-empty',
    'manager-essences-source-picker',
    'player-crafting-sources-picker',
    'manager-recipe-item-contents-picker',
    'manager-recipes-bulk-edit-check-tier',
    'manager-component-edit-category-list',
    'interactables-manager-region-open',
    'manager-recipe-edit-crafting-modifier-cap-reached',
    'manager-system-edit-lists',
  ]),
  // The panel's query-aware create row, an internal part of the panel above. Only the two tag
  // picker frames that type a new name draw it.
  'src/ui/svelte/components/SearchablePopoverFooterOffer.svelte': Object.freeze([
    'manager-recipe-edit-tag-picker-new-tag',
    'manager-recipe-edit-tag-picker-new-tag-created',
  ]),
  // The product's ONE ordered list. It draws nothing of its own on a browse screen, so
  // the representative pair would publish two frames that do not contain it; these three are the
  // AFTER frames for the surfaces whose row geometry moved, and each draws the full row set — grip,
  // badge, rocker — that the primitive is judged on.
  'src/ui/svelte/components/SortableList.svelte': Object.freeze([
    'manager-recipe-edit-step-open',
    'manager-checks-crafting-recipe-tiers-narrow',
    'manager-environment-edit-blind-weights-narrow',
    'player-crafting-progressive',
    'player-salvage',
    // The drop rules, one of them the selected row.
    'manager-gathering-task-drops-ranked-narrow',
    // And the published leaves specimen, which mounts it through the seam.
    'manager-published-leaves-specimen',
  ]),
  // The product's ONE row disclosure, promoted on its second importer. Its own frame is
  // the open step row: the disclosure is the sole opener there, and `aria-expanded="true"` with the
  // body visible is the only state in which the control is more than a chevron.
  'src/ui/svelte/components/RowDisclosure.svelte': Object.freeze(['manager-recipe-edit-step-open']),
  // The app's own select; its whole subject — the option list — exists only while
  // open. The recipe studio's kind list adds the `inline` rung, the three specimens
  // that mount it through the published seam open its list in an overlay host, on the standalone
  // layer and on a layer inside a modal dialog, its filled triggers, and the four that mount it
  // with and without a Fabricate root above its target, one with its list open.
  'src/ui/svelte/components/Select.svelte': Object.freeze([
    'manager-recipes-bulk-edit-check-tier',
    'manager-recipe-edit-ingredients-kind-list',
    'manager-component-edit-category-list',
    'interactables-manager-region-open',
    'manager-published-select-specimen',
    'manager-published-select-layer',
    'manager-published-select-fill-specimen',
    'manager-published-select-modal-dialog',
    // The searchable tree: a query with its create row, and the whole tree at the inline rung.
    'manager-published-select-tree-search',
    'manager-published-select-tree-inline',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-select-open',
    'published-standalone-in-window',
  ]),
  // The select's tree level, an internal part of the select above, on the two frames that nest a row.
  'src/ui/svelte/components/SelectOptionLevel.svelte': Object.freeze([
    'manager-published-select-tree-search',
    'manager-published-select-tree-inline',
  ]),
  // The essence source picker, whose panel moved wholesale onto the primitive above.
  'src/ui/svelte/components/EssenceSourceSelector.svelte': Object.freeze([
    'manager-essences-source-picker',
  ]),
  // The overflow action menu, extracted from four hand-rolled menus and one `SearchablePopover`.
  // The requirement row's kind menu is its headed form with a caller's own trigger, as
  // is each of the ingredient and result adders' kind menus.
  'src/ui/svelte/components/ActionMenu.svelte': Object.freeze([
    'manager-environment-edit-automatic-force-add',
    'manager-systems-row-menu-open',
    'manager-header-export-menu-open',
    'manager-recipe-edit-ingredients-or-menu',
    'manager-recipe-edit-choice-group-menu',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-ingredients-adder-menu',
    // The menu mounted through the published seam: open, and a keyboard choice.
    'manager-published-action-menu-specimen',
    'manager-published-action-menu-choice',
    // Its unavailable item, opened onto and pressed, in the dark and light schemes.
    'manager-published-action-menu-unavailable',
    'manager-published-action-menu-unavailable-light',
    // The four that mount it with and without a Fabricate root above its target, one with its menu
    // open on the standalone layer.
    'published-standalone',
    'published-standalone-light',
    'published-standalone-action-menu-open',
    'published-standalone-in-window',
  ]),
  // The pill multi-select, whose add menu became a `SearchablePopover` in the same change.
  'src/ui/svelte/components/ModifierPillSelect.svelte': Object.freeze([
    'manager-recipe-edit-crafting-modifier-cap-reached',
  ]),
  // The uppercase micro-label, on sixteen converted eyebrow sites across nine files.
  'src/ui/svelte/components/Kicker.svelte': Object.freeze([
    'player-crafting-slot-rail',
    'manager-recipe-item-overview',
    'manager-published-leaves-specimen',
  ]),
  // The at-a-glance figure, then the specimen of its content slot.
  'src/ui/svelte/components/StatBox.svelte': Object.freeze([
    'player-crafting-essence-shopping',
    'manager-books-scrolls-item',
    'manager-published-leaves-specimen',
    'manager-published-companion-forms-specimen',
  ]),
  // The surface that reports something that just happened, on two callers. Then the
  // specimens that mount it through the published seam, its dismissal's two among them
  // and its assertive fault panel.
  'src/ui/svelte/components/Notice.svelte': Object.freeze([
    'player-inventory-bulk-report',
    'manager-published-leaves-specimen',
    'manager-published-controls-specimen',
    'manager-published-buttons-specimen',
    'manager-published-notice-dismiss-focus',
    'manager-published-notice-dismissed',
    'manager-published-callout-actions-specimen',
  ]),
  // The fact list: the gathering settings snapshot's world state, wide and narrow.
  'src/ui/svelte/components/FactList.svelte': Object.freeze([
    'manager-gathering-settings-snapshot-ready',
    'manager-gathering-settings-snapshot-narrow',
  ]),
  // The fact row: a closed run's reward facts, a started stage's consumed facts, and the keyed
  // check evidence rows with their prose sentences.
  'src/ui/svelte/components/FactRow.svelte': Object.freeze([
    'player-journal-reward-awards',
    'fabricate-journal-lifecycle-stage-consumed',
    'player-crafting-roll-result-count-pass',
  ]),
  // The strip of current values: the check card's badge, target and source facts, its
  // formula fact over the danger notice, and the gathering stamina pool under its kicker.
  'src/ui/svelte/components/InfoStrip.svelte': Object.freeze([
    'player-crafting-check-descriptor-under-resolved',
    'player-crafting-check-formula-unresolved',
    'player-gathering-economy-strip',
    'manager-published-leaves-specimen',
  ]),
  // The standing statement, widened onto its specimen and re-authored at 15 importing
  // files, and the specimens that mount it through the published seam.
  'src/ui/svelte/components/Callout.svelte': Object.freeze([
    'manager-tool-parity-04-requirements-1280x720',
    'player-salvage',
    'manager-recipe-edit-results-failure-policy-never-present',
    // The `items` form, which only the essence On craft primer draws.
    'manager-essence-edit-unscoped-on-craft',
    'manager-published-callout-specimen',
    'manager-published-callout-actions-specimen',
  ]),
  // The fact row at `rule` density: the essence catalogue's world-default cards and the tool entry's
  // effective-rules rail.
  'src/ui/svelte/apps/manager/IconFactRow.svelte': Object.freeze([
    'world-essence-catalogue',
    'world-tool-entry-overview',
    'world-tool-entry-on-break-replace',
    'world-tool-entry-destroyed-preview',
  ]),
  // The modal chrome's banded frame, which every dialog draws.
  'src/ui/svelte/components/Modal.svelte': Object.freeze([
    'player-crafting-roll-prompt-basic',
    'player-crafting-roll-prompt-compact',
    'manager-import-report',
    'manager-components-add-from-catalogue',
    'manager-import-folder-mapping',
    // The dialog mounted through the published seam: open, and closed from its close glyph.
    'manager-published-modal-specimen',
    'manager-published-modal-close',
    // Two open dialogs over busy panes, without a scrim and with the dim one.
    'manager-published-modal-scrim-specimen',
    // Three open dialogs, one per width rung, each with its icon and subtitle.
    'manager-published-modal-sizes-specimen',
    // The one that opens it with no Fabricate root above its target, on the standalone layer.
    'published-standalone-modal-open',
  ]),
  // The anchored popover: two nudges mounted through the published seam, one flipped.
  'src/ui/svelte/components/Popover.svelte': Object.freeze(['manager-published-popover-specimen']),
  // The inspector rail section: the essence inspector's labelled sections, the tool
  // inspector's two groups and the recipe-item editor's preview rail.
  'src/ui/svelte/components/Rail.svelte': Object.freeze([
    'manager-essences-normal',
    'manager-tool-parity-01-library-1280x720',
    'manager-recipe-item-overview',
    'manager-published-leaves-specimen',
  ]),
  // The well below a card: the Formula card's roll-prompt and additional-dice groups, the roll
  // prompt's additional-dice control, the specimens that mount it through the published seam, and
  // the three that mount it with and without a Fabricate root above its target.
  'src/ui/svelte/components/Well.svelte': Object.freeze([
    'manager-checks-crafting-advantage-keep',
    'manager-checks-v3-count-under',
    'player-crafting-roll-prompt-count-additional',
    'manager-published-well-specimen',
    'manager-published-card-tones-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The player window's chips: the recipe header's status chip and each row's icon-only one.
  // Then the manager recipe row's two status pills and the inspector's chip row, and
  // the forms the published seam draws.
  'src/ui/svelte/components/Chip.svelte': Object.freeze([
    'player-crafting-simple',
    'manager-published-leaves-specimen',
    'manager-published-chip-forms-specimen',
    'manager-recipes-narrow-status-row',
    'manager-recipes-inspector-cant-enable',
  ]),
  // `Chip`'s root and every rule that paints it, so the same frames.
  'src/ui/svelte/components/ChipFrame.svelte': Object.freeze([
    'player-crafting-simple',
    'manager-published-leaves-specimen',
    'manager-published-chip-forms-specimen',
    'manager-recipes-narrow-status-row',
    'manager-recipes-inspector-cant-enable',
  ]),
  // The player window draws it in the journal's run action bar: the primary, then the danger and
  // neutral pair. Then the three specimens that mount it through the published seam,
  // the forms specimen, the companion forms specimens' roles and the
  // confirm role and tinted cards, and the three that mount it with and without
  // a Fabricate root above its target.
  'src/ui/svelte/components/Button.svelte': Object.freeze([
    'fabricate-journal-lifecycle-ready-single',
    'fabricate-journal-lifecycle-cancel-confirmation',
    'manager-published-leaves-specimen',
    'manager-published-controls-specimen',
    'manager-published-buttons-specimen',
    'manager-published-button-forms-specimen',
    'manager-published-companion-forms-specimen',
    'manager-published-companion-forms-accent-focus',
    'manager-published-companion-forms-urgent-focus',
    'manager-published-button-roles-specimen',
    'manager-published-button-roles-confirm-focus',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The arm-then-confirm control: the three bulk-delete cards and a knowledge row,
  // armed, then the world component entry and bulk panel beside a refused delete note; then the
  // three frames that mount it at rest through the published seam, and the one that arms it as an
  // inline confirm row.
  'src/ui/svelte/components/ArmedDangerButton.svelte': Object.freeze([
    'manager-published-armed-danger-row-specimen',
    'manager-recipes-bulk-delete-armed',
    'manager-components-bulk-delete-armed',
    'manager-essences-bulk-delete-armed',
    'manager-knowledge-delete-armed',
    'world-component-entry-delete-held',
    'world-component-catalogue-bulk-delete-held',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The pager's two player forms (the inventory's persistent bar and the recipe browser's threshold
  // one), its manager footer on a second page, and the journal's compact pager.
  'src/ui/svelte/components/Pagination.svelte': Object.freeze([
    'player-inventory',
    'player-crafting-simple',
    'world-tool-catalogue-page-two',
    'player-journal-stacked',
    // The pager mounted through the published seam: a keyboard page turn and a size choice.
    'manager-published-pagination-specimen',
    'manager-published-pagination-size-specimen',
    // The compact pager closing a companion's frame at its edge.
    'manager-published-log-list-divided-specimen',
    // The three that mount it with and without a Fabricate root above its target.
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The requirement chooser: open on a choice slot, and the rail's three slot states;
  // its award face at the ceiling; and the partly delivered essences.
  'src/ui/svelte/components/RequirementChooser.svelte': Object.freeze([
    'player-crafting-chooser-open',
    'player-crafting-slot-rail',
    'player-journal-award-choice-ceiling',
    'player-crafting-essence-pool-shared',
    'player-crafting-essence-shopping',
    'player-crafting-pick-for-me',
  ]),
  // The track: its 30px inline rung is drawn by the requirement row's amount toggle and the compact pager's page-size control.
  'src/ui/svelte/components/SegmentedControl.svelte': Object.freeze([
    'manager-recipe-edit-results-rolled',
    'player-journal-stacked',
    // The control mounted through the published seam, keyboard-chosen, its forms, and the three that mount it
    // with and without a Fabricate root.
    'manager-published-segmented-specimen',
    'manager-published-segmented-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ]),
  // The expression field: the cases that draw it, in a shell, an amount box and the baseline.
  'src/ui/svelte/components/RollDataExpressionInput.svelte': Object.freeze([
    'manager-system-edit-lists',
    'manager-checks-stacked-floor',
    'manager-checks-formula-card',
    'manager-checks-character-value-unresolved',
    'manager-checks-parity-under-attribute',
    'manager-checks-v3-count-over-narrow',
    'manager-checks-v3-count-additional-dice-path',
    'manager-recipe-edit-results-rolled',
    'manager-recipe-edit-results-rolled-narrow',
    'manager-component-edit-salvage-rolled-narrow',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-recipe-edit-results-group-rolled-upto-repeats-narrow',
    'manager-recipe-edit-results-group-rolled-upto-repeats-640',
    'manager-recipe-edit-results-group-rolled-overlap',
    'manager-recipe-edit-results-group-rolled-overlap-narrow',
    'manager-recipe-edit-results-group-failure-role',
    // An iterative counter's Start formula, through the amount's formula mode.
    'manager-recipe-edit-iterative-counters-bounds',
    // Its specimen mounted through the published seam.
    'manager-published-picker-rows-specimen',
  ]),
  // The requirement row family, each part on the states that draw it: the row itself on
  // ingredients, results, every chooser and strategy cell, salvage, a gathering task and Tool repair.
  'src/ui/svelte/components/PickerRow.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-suggestions',
    'manager-recipe-edit-ingredients-or-menu',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-currency-body-filled',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-player-upto',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-component-edit-salvage',
    'manager-gathering-task-editor-straight-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
    'world-tool-entry-on-break-repair-empty-tag',
    'world-tool-entry-on-break-repair-suggestions',
    'manager-component-edit-salvage-suggestions',
    'manager-recipe-edit-tag-picker-new-tag',
    'manager-recipe-edit-tag-picker-new-tag-created',
    'manager-recipe-edit-ingredients-tag-row-two-tags',
    'manager-recipe-edit-ingredients-cost',
    'manager-recipe-edit-tag-picker',
    'world-tool-entry-on-break-repair-tag-picker-empty',
    // Its specimen mounted through the published seam.
    'manager-published-picker-rows-specimen',
  ]),
  // The requirement row's tag arm: its chips, any-of / all-of control and catalogue adder.
  'src/ui/svelte/components/PickerRowTagField.svelte': Object.freeze([
    'manager-recipe-edit-tag-picker',
    'manager-recipe-edit-tag-picker-new-tag',
    'manager-recipe-edit-tag-picker-new-tag-created',
    'manager-recipe-edit-ingredients-tag-row-two-tags',
    'world-tool-entry-on-break-repair-empty-tag',
    'world-tool-entry-on-break-repair-tag-picker-empty',
  ]),
  'src/ui/svelte/components/PickerRowNameField.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-suggestions',
    'manager-recipe-edit-ingredients-or-menu',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-suggestions',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-player-upto',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-component-edit-salvage-suggestions',
    'manager-component-edit-salvage-narrow',
    'manager-gathering-task-editor-straight-rolled',
    'world-tool-entry-on-break-repair-suggestions',
    'manager-tool-stress-repair',
  ]),
  'src/ui/svelte/components/PickerRowAmount.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-suggestions',
    'manager-recipe-edit-ingredients-or-menu',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-rolled',
    'manager-recipe-edit-results-rolled-narrow',
    'manager-recipe-edit-results-currency-body-filled',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-player-upto',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-component-edit-salvage-rolled-narrow',
    'manager-gathering-task-editor-straight-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
    // The formula mode's Fixed | Formula toggle on an iterative counter's Start.
    'manager-recipe-edit-iterative-counters-bounds',
  ]),
  'src/ui/svelte/components/PickerRowKindMenu.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-or-menu',
    'manager-recipe-edit-ingredients-all-of-menu',
    'manager-recipe-edit-ingredients-kind-list',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-kinds',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
  ]),
  'src/ui/svelte/components/PickerRowRewardBody.svelte': Object.freeze([
    'manager-recipe-edit-results-kinds',
    'manager-recipe-edit-results-kinds-narrow',
    'manager-recipe-edit-results-currency-body-empty',
    'manager-recipe-edit-results-currency-body-filled',
    'manager-recipe-edit-results-learning-off',
    'manager-recipe-edit-results-missing-recipe',
  ]),
  'src/ui/svelte/components/PickerRowRangeCell.svelte': Object.freeze([
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-recipe-edit-results-group-rolled-upto-repeats-narrow',
    'manager-recipe-edit-results-group-rolled-upto-repeats-640',
    'manager-recipe-edit-results-group-rolled-overlap',
    'manager-recipe-edit-results-group-rolled-overlap-narrow',
    'manager-recipe-edit-validation-choice-group',
    // Its specimen mounted through the published seam.
    'manager-published-choice-groups-specimen',
  ]),
  'src/ui/svelte/components/ChoiceGroup.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-suggestions',
    'manager-recipe-edit-choice-group-menu',
    'manager-recipe-edit-ingredients-adder-menu',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-results-currency-body-filled',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-player-upto',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-recipe-edit-results-group-failure-role',
    'manager-recipe-edit-results-all-of',
    'manager-recipe-edit-results-all-of-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
    'manager-gathering-task-editor-straight-rolled',
    // Its specimen mounted through the published seam.
    'manager-published-choice-groups-specimen',
  ]),
  'src/ui/svelte/components/ChoiceGroupIngredient.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-suggestions',
    'manager-recipe-edit-ingredients-adder-menu',
    'manager-recipe-edit-ingredients-all-of',
    'manager-recipe-edit-ingredients-all-of-invalid',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
  ]),
  'src/ui/svelte/components/ChoiceGroupAllOf.svelte': Object.freeze([
    'manager-recipe-edit-ingredients-all-of',
    'manager-recipe-edit-ingredients-all-of-invalid',
    'manager-recipe-edit-results-all-of',
    'manager-recipe-edit-results-all-of-rolled',
  ]),
  'src/ui/svelte/components/ChoiceGroupAwardHeader.svelte': Object.freeze([
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-player-upto',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-recipe-edit-results-group-rolled-upto-repeats-narrow',
    'manager-recipe-edit-results-group-rolled-upto-repeats-640',
    'manager-recipe-edit-results-group-rolled-overlap',
    'manager-recipe-edit-results-group-rolled-overlap-narrow',
    'manager-recipe-edit-results-group-failure-role',
    'manager-recipe-edit-validation-choice-group',
    // Its specimen mounted through the published seam.
    'manager-published-choice-groups-specimen',
  ]),
  'src/ui/svelte/components/KindAdder.svelte': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-ingredients-adder-menu',
    'manager-recipe-edit-choice-group-menu',
    'manager-recipe-edit-ingredients-sets',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-results-progressive-adder',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-rolled-anyone',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
    'world-tool-entry-on-break-repair-empty-tag',
    // Its specimen mounted through the published seam.
    'manager-published-picker-rows-specimen',
  ]),
  'src/ui/svelte/components/pickerRowKinds.js': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-ingredients-kind-list',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-kinds',
    'manager-component-edit-salvage',
    'manager-component-edit-salvage-kind-list',
  ]),
  'src/ui/svelte/components/resultGroupEdits.js': Object.freeze([
    'manager-recipe-edit-ingredients-choice-group',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-all-of',
    'manager-recipe-edit-results-group-player-anyone',
    'manager-recipe-edit-results-group-rolled-upto-repeats',
    'manager-recipe-edit-validation-choice-group',
  ]),
  'src/ui/svelte/components/resultAllOfActions.js': Object.freeze([
    'manager-recipe-edit-results-all-of',
  ]),
  'src/ui/svelte/components/resultRows.js': Object.freeze([
    'manager-recipe-edit-ingredients',
    'manager-recipe-edit-results',
    'manager-recipe-edit-results-rolled',
    'manager-recipe-edit-results-kinds',
    'manager-component-edit-salvage',
    'manager-component-edit-salvage-rolled-narrow',
  ]),
  // The sheet itself, and the first entry here whose key is not a component.
  // Every module-sheet partial stands as this key, so four of them name one frame
  // each: the set card's rules in the recipe-editor sheet, the recipe editor's set chrome, the
  // single bare set, and the salvage group card; another adds the Overview's routing card.
  'styles/fabricate.css': Object.freeze([
    'manager-gathering-task-editor-normal',
    'manager-world-downtime-tracking',
    'manager-world-downtime-boards',
    'manager-recipe-edit-results-routed-shared',
    'manager-recipe-edit-ingredients-sets',
    'manager-recipe-edit-ingredients',
    'manager-component-edit-salvage',
    'manager-recipe-edit-overview-routing-check',
    // The side rails below the 1120px rung: the full and d100 gathering task editors,
    // a recipe editor, the knowledge and tool breakage views, and the world downtime settings.
    'manager-gathering-task-editor-straight-narrow',
    'manager-gathering-task-editor-stacked',
    'manager-recipe-edit-results-narrow',
    'manager-knowledge-narrow',
    'manager-tool-parity-06-breakage-900x700',
    // The world downtime board under its stacked rail, in a short narrow Manager.
    'manager-world-downtime-test-companion-stacked',
  ]),
});

/** One player screen and one manager screen: enough to show a shared-primitive change in context. */
export const REPRESENTATIVE_CASE_IDS = Object.freeze([
  'fabricate-app-shell',
  'manager-components-normal',
]);
