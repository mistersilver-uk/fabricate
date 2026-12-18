/** The dependency manifest the mounted world essence suites compile against. */
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  STATUS_TONE_RAW_MODULES,
} from './svelte-component-harness.js';

export const ESSENCE_WORLD_SCOPE_RAW_MODULES = Object.freeze([
  // The one tone map the converted status pills read at a dynamic site.
  ...STATUS_TONE_RAW_MODULES,
  // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
  ...SEARCHABLE_POPOVER_RAW_MODULES,
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/apps/manager/scoped/scopedStudio.js',
  'src/ui/svelte/apps/manager/scoped/essenceScoped.js',
  'src/ui/svelte/apps/manager/scoped/componentScoped.js',
  'src/ui/svelte/apps/manager/scoped/componentCategoryFilter.js',
  'src/ui/svelte/stores/worldScopeProjection.js',
  // `worldScopeProjection.js` counts the World Vocabulary's
  // per-entry references, so its own static closure reaches the vocabulary core and the
  // shipped counter. The harness validates this closure and names the miss, unlike the
  // hand-rolled trees elsewhere.
  'src/systems/worldVocabulary.js',
  'src/ui/model/vocabularyUsage.js',
  'src/utils/ingredientOptionLeaves.js',
  'src/utils/componentCategories.js',
  // The one implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  'src/utils/recipeCategories.js',
  'src/systems/componentScope.js',
  'src/systems/essenceScope.js',
  'src/systems/toolScope.js',
  'src/systems/scopedDefinitions.js',
  'src/systems/SettingsBackedStore.js',
  'src/systems/scopedDefinitionStore.js',
  'src/utils/scalars.js',
  'src/systems/worldScopeEntityGrouping.js',
  'src/utils/definitionIndex.js',
  'src/utils/sourceReferenceUnion.js',
  'src/ui/model/browserPagination.js',
  'src/utils/bulkSelectionModel.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/ui/model/scopedEntityListModel.js',
  // The frame's lifted view-state.
  'src/ui/model/managerBrowserViewState.js',
]);

export const ESSENCE_WORLD_SHELL_MODULES = Object.freeze([
  'src/ui/svelte/components/Callout.svelte',
  // The catalogue's row stat captions.
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte',
  'src/ui/svelte/components/ArmedDangerButton.svelte',
  // The manager's icon-only push-button. Not mounted directly by anything here.
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  ...PAGINATION_COMPILED_MODULES,
  // Select's own compiled closure is spread beside this list wherever it is used
  // (`...ESSENCE_WORLD_SHELL_MODULES, ...SELECT_COMPILED_MODULES`), not folded in here: the frame below
  // imports `Select`, so it and `SearchablePopover` are transitive dependencies of this shell
  // rather than new controls on these screens.
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/FilterBar.svelte',
  // The manager's on/off switch. Not mounted directly by anything here.
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/apps/manager/scoped/EntityListInspectorFrame.svelte',
  'src/ui/svelte/apps/manager/scoped/EmptiedSelectionAnnouncer.svelte',
  // The shared frame's membership filter is a segmented track.
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/apps/manager/scoped/MembershipActions.svelte',
  // The extracted `SYSTEM RULES n / m` panel. A rendered child missing from this
  // list does not fail — it hangs, and `node --test` reports the blocked tests as `# cancelled`.
  'src/ui/svelte/apps/manager/scoped/SystemRulesRoster.svelte',
  // The world-default cards render through the fact row.
  'src/ui/svelte/apps/manager/IconFactRow.svelte',
  'src/ui/svelte/apps/manager/scoped/EntityCatalogueShell.svelte',
]);

/** The catalogue page's bulk face: its panel, the bulk chrome and both pickers. */
export const ESSENCE_CATALOGUE_BULK_RAW_MODULES = Object.freeze([
  'src/ui/model/essenceBulkEditModel.js',
  'src/ui/svelte/util/essenceIcons.js',
  'src/ui/labelInName.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  'src/ui/svelte/util/managerColorTokens.js',
]);

export const ESSENCE_CATALOGUE_BULK_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte',
  'src/ui/svelte/apps/manager/InspectorPanel.svelte',
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/apps/manager/BulkEditSection.svelte',
  'src/ui/svelte/components/IconPicker.svelte',
  'src/ui/svelte/components/TintSwatches.svelte',
  'src/ui/svelte/components/TintPicker.svelte',
  'src/ui/svelte/apps/manager/scoped/EssenceCatalogueBulkPanel.svelte',
]);
