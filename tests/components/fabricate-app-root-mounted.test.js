// ratchet-exempt(file-size): the module roster lives in this one list, and the player seam's badge and actor-selection cases mount through it
/** The player shell's mounted tier. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { tick } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { CRAFTING_DATA_CHANGED_HOOK } from '../../src/systems/craftingDataChange.js';
import {
  DOMAIN_CONSUMERS,
  INVALIDATION_DOMAIN_NAMES,
  INVALIDATION_DOMAINS,
  INVALIDATION_STORES,
} from '../../src/systems/invalidationDomains.js';
import { createPlayerExtensionsRegistry } from '../../src/ui/playerExtensions.js';
import { deriveExtensionSurfaces, resolveActiveTab } from '../../src/ui/playerNavModel.js';
import { supplyOf } from '../../src/ui/presenters/iterative/iterativeSupply.js';
import { durationToSeconds } from '../../src/ui/presenters/runJournalActions.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import {
  ADDITIONAL_DICE_NOTICE_RAW_MODULES,
  CHECK_EVIDENCE_RAW_MODULES,
  CHECK_TARGET_RAW_MODULES,
  ITERATIVE_CRAFTING_FACE_RAW_MODULES,
  MARKS_AND_NOTICES_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  WORKPIECE_VIEW_COMPILED_MODULES,
  WORKPIECE_VIEW_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-app-root-',
  // Built by RUNNING the suite and reading the harness's thrown "add it to the named list"
  // message, never by guessing: `validateMountedComponentDependencies` walks the whole static
  // import closure and names the importer chain, the specifier and the target list.
  rawModules: [
    // The Workpiece view an active iterative run draws.
    ...WORKPIECE_VIEW_RAW_MODULES,
    // The iterative recipe's Crafting-tab face and the formula display the builder delegates to.
    ...ITERATIVE_CRAFTING_FACE_RAW_MODULES,
    'src/ui/svelte/util/rollPromptOrigin.js',
    // A candidate and its slot tile keep focus across a pending command.
    'src/ui/svelte/util/focusWhenEnabled.js',
    // The salvage action's state the inspector header and panel share.
    'src/ui/svelte/apps/inventory/detail/salvage/salvageAction.js',
    // The one tone map the converted status pills read at a dynamic site.
    ...STATUS_TONE_RAW_MODULES,
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/config/flags.js',
    'src/config/hooks.js',
    'src/config/stackQuantityPathPresets.js',
    'src/gatheringImageDefaults.js',
    'src/ui/presenters/CraftingListingBuilder.js',
    'src/ui/presenters/resultOutputRows.js',
    // A reward row's glyph and its unit's display name, and the choice-group shape.
    'src/ui/presenters/resultKindGlyphs.js',
    'src/utils/choiceGroupShape.js',
    'src/systems/currencyProfile.js',
    'src/utils/randomId.js',
    'src/config/currencyPresets.js',
    // The check card's roll-under or character-value target line.
    'src/ui/presenters/checkDescriptor.js',
    // A count card's successes needed, read as the engine reads it.
    'src/systems/countCheck.js',
    'src/systems/craftingCheckRefusal.js',
    'src/ui/presenters/heldToolBonus.js',
    ...CHECK_TARGET_RAW_MODULES,
    'src/systems/countEvaluation.js',
    'src/systems/characterLibraries.js',
    'src/systems/checkModifierResolver.js',
    'src/systems/checkModifierRouter.js',
    'src/ui/presenters/craftingBrowseStatus.js',
    'src/systems/foundryCalendar.js',
    'src/systems/inventorySnapshot.js',
    'src/utils/itemEssences.js',
    // The shared salvage-failure fallback literal, read by SalvageRollSummary.
    'src/systems/salvageMessages.js',
    // The listing builder and the inventory snapshot enter
    // through the SHARED READ SEAM rather than reading `system.components` directly, and
    // these seven are that seam's whole closure. Same mechanical rule as everything else in
    // this list: drop one and this suite HANGS (`# cancelled`) rather than fails.
    'src/systems/scopedEntityReads.js',
    'src/systems/componentScope.js',
    'src/systems/essenceScope.js',
    'src/systems/toolScope.js',
    'src/systems/scopedDefinitions.js',
    'src/systems/SettingsBackedStore.js',
    'src/systems/scopedDefinitionStore.js',
    'src/utils/scalars.js',
    'src/systems/worldScopeEntityGrouping.js',
    'src/systems/invalidationDomains.js',
    'src/systems/itemStackQuantity.js',
    'src/systems/passInventorySnapshot.js',
    'src/systems/salvageCheckUsability.js',
    'src/systems/stepRecipeView.js',
    'src/models/toolAlternatives.js',
    'src/ui/presenters/summaryProjection.js',
    'src/ui/presenters/summaryToolPresence.js',
    'src/systems/toolCheckBonus.js',
    'src/ui/extensionRegistry.js',
    'src/ui/playerExtensions.js',
    'src/ui/navTabBadgeStore.js',
    'src/ui/playerNavModel.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    // `ActorSelectTopBar`'s picker is a `<SearchablePopover>`.
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/apps/gathering/gatheringBlockedReasons.js',
    'src/ui/svelte/apps/gathering/scopedSelection.js',
    'src/ui/svelte/apps/gathering/selectionDefault.js',
    'src/ui/presenters/runStageAnchor.js',
    'src/ui/svelte/apps/journal/journalRunStatus.js',
    'src/ui/svelte/apps/journal/historyPresentation.js',
    'src/utils/ingredientOptionLeaves.js',
    'src/ui/svelte/apps/journal/runStateNotice.js',
    // The award face's rows.
    'src/ui/presenters/awardChoiceRows.js',
    'src/ui/svelte/apps/journal/runDetailPresentation.js',
    'src/ui/svelte/apps/journal/stageHeading.js',
    'src/ui/svelte/apps/journal/runRecovery.js',
    'src/systems/runLifecycleState.js',
    // The run kinds the journal store filters by and its kind filter counts.
    'src/ui/svelte/util/journalRunKinds.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/craftingRecipeStatus.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/svelte/util/essenceTint.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/formatDuration.js',
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...CHECK_EVIDENCE_RAW_MODULES,
    // The player stores and GatheringView word additional-dice notices through it.
    ...ADDITIONAL_DICE_NOTICE_RAW_MODULES,
    // The shared authority-refusal wording the Journal panels and stores read.
    'src/ui/presenters/journalRunReasons.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/gatheringConditionIcons.js',
    'src/ui/svelte/util/gatheringFormat.js',
    'src/ui/svelte/util/dropRateTier.js',
    'src/ui/svelte/util/ingredientOptionStatus.js',
    'src/ui/svelte/util/recipeDuration.js',
    'src/ui/svelte/util/localizedRecipeDuration.js',
    'src/ui/svelte/util/bookRecipeBrowse.js',
    'src/ui/svelte/util/disclosurePhrase.js',
    'src/ui/svelte/util/recipeItemAccessBadge.js',
    'src/ui/svelte/util/requirementSlots.js',
    'src/ui/svelte/apps/crafting/detail/essenceOvershoot.js',
    'src/ui/svelte/util/sceneImages.js',
    'src/ui/svelte/apps/gathering/linkedSceneImage.js',
    'src/ui/presenters/worldTimeLabel.js',
    'src/utils/checkModifierPicks.js',
    // The player complication projection. Reached TWICE from this tree:
    'src/utils/complicationPlan.js',
    'src/utils/componentCategories.js',
    // The ONE implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    'src/utils/componentComplications.js',
    'src/utils/craftingCheckExpression.js',
    'src/utils/definitionIndex.js',
    'src/utils/objectPath.js',
    'src/utils/progressiveStageComplications.js',
    'src/utils/progressiveStageThresholds.js',
    'src/utils/recipeCategories.js',
    'src/utils/rollExpressionAverage.js',
    'src/utils/rollFormulaRollability.js',
    'src/utils/sourceReferenceUnion.js',
    'src/utils/sourceUuid.js',
    'src/ui/svelte/apps/crafting/itemDetailsContext.js',
    'src/ui/presenters/itemDetailsKeys.js',
    'src/ui/svelte/actions/scrim.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/util/itemSheetAccess.js',
  ],
  compiledModules: [
    ...WORKPIECE_VIEW_COMPILED_MODULES,
    // The player window's own shared roster, spread rather than listed.
    ...PLAYER_APP_COMPILED_MODULES,
    'src/ui/svelte/apps/PlayerExtensionHost.svelte',
    'src/ui/svelte/apps/alchemy/AlchemyDisciplineChooser.svelte',
    'src/ui/svelte/apps/alchemy/AlchemyView.svelte',
    'src/ui/svelte/apps/alchemy/ComponentInventoryColumn.svelte',
    'src/ui/svelte/apps/alchemy/EssenceChips.svelte',
    'src/ui/svelte/apps/alchemy/KnownRecipesColumn.svelte',
    'src/ui/svelte/apps/alchemy/Workbench.svelte',
    'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte',
    // Its sources picker.
    'src/ui/svelte/components/SetPicker.svelte',
    'src/ui/svelte/apps/crafting/CraftButton.svelte',
    'src/ui/svelte/apps/crafting/CraftingView.svelte',
    'src/ui/svelte/apps/crafting/RecipeBrowser.svelte',
    'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
    'src/ui/svelte/apps/crafting/RecipeDetailHeader.svelte',
    'src/ui/svelte/apps/crafting/RecipeListRow.svelte',
    'src/ui/svelte/apps/crafting/RunSummaryPanel.svelte',
    'src/ui/svelte/apps/crafting/ShoppingList.svelte',
    'src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte',
    'src/ui/svelte/apps/crafting/detail/CraftingCheckCard.svelte',
    'src/ui/svelte/apps/crafting/detail/EssenceContribution.svelte',
    'src/ui/svelte/apps/crafting/detail/EssencePoolPanel.svelte',
    'src/ui/svelte/apps/crafting/detail/IngredientOptionSelector.svelte',
    'src/ui/svelte/apps/crafting/detail/IngredientRoutedBody.svelte',
    'src/ui/svelte/apps/crafting/detail/IngredientSetSelector.svelte',
    'src/ui/svelte/apps/crafting/detail/IoTable.svelte',
    'src/ui/svelte/components/DataTable.svelte',
    'src/ui/svelte/apps/crafting/detail/OutcomeTierTable.svelte',
    'src/ui/svelte/apps/crafting/detail/AwardPill.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveBody.svelte',
    'src/ui/svelte/apps/crafting/detail/IterativeRecipeBody.svelte',
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
    'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
    // The shared complication summary row and the two leaves it renders.
    'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
    // The shared `<Select>`'s whole compiled closure.
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/apps/crafting/detail/RecipeBodyShell.svelte',
    'src/ui/svelte/apps/crafting/detail/RequirementRail.svelte',
    'src/ui/svelte/apps/crafting/detail/RollResultBox.svelte',
    'src/ui/svelte/apps/crafting/detail/RoutedByCheckBody.svelte',
    'src/ui/svelte/apps/crafting/detail/SimpleRecipeBody.svelte',
    'src/ui/svelte/apps/crafting/detail/StepRequirementsList.svelte',
    'src/ui/svelte/components/BandedBar.svelte',
    'src/ui/svelte/apps/gathering/ChanceBar.svelte',
    'src/ui/svelte/apps/gathering/EnvironmentCard.svelte',
    'src/ui/svelte/apps/gathering/GatheringDetail.svelte',
    'src/ui/svelte/apps/gathering/GatheringDetailTabs.svelte',
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/gathering/GatheringDropModifiers.svelte',
    'src/ui/svelte/apps/gathering/GatheringEnvironmentList.svelte',
    'src/ui/svelte/apps/gathering/GatheringEventDetail.svelte',
    'src/ui/svelte/apps/gathering/GatheringEventRow.svelte',
    'src/ui/svelte/apps/gathering/GatheringEventsPanel.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskDrops.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskRow.svelte',
    'src/ui/svelte/apps/gathering/GatheringTasksPanel.svelte',
    'src/ui/svelte/apps/gathering/GatheringView.svelte',
    'src/ui/svelte/apps/gathering/LinkedScene.svelte',
    'src/ui/svelte/apps/inventory/InventoryDetail.svelte',
    'src/ui/svelte/apps/inventory/InventoryFilters.svelte',
    'src/ui/svelte/apps/inventory/InventoryGrid.svelte',
    'src/ui/svelte/apps/inventory/InventoryItemCard.svelte',
    'src/ui/svelte/apps/inventory/InventoryView.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkComplicationGroup.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkPanel.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkReport.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkRow.svelte',
    'src/ui/svelte/apps/inventory/bulk/InventoryBulkSection.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryBookDetail.svelte',
    // The inspector's cross-reference lists.
    'src/ui/svelte/components/XrefList.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryComponentDetail.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryDetailHeader.svelte',
    'src/ui/svelte/apps/inventory/detail/InventoryDetailPager.svelte',
    'src/ui/svelte/apps/inventory/detail/InventorySalvagePanel.svelte',
    'src/ui/svelte/apps/inventory/detail/InventorySystemSelector.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageMisconfiguredBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageProgressiveBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageRollSummary.svelte',
    'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
    'src/ui/svelte/components/DiceTiles.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageRoutedBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageSimpleBody.svelte',
    'src/ui/svelte/apps/inventory/detail/salvage/SalvageToolRequirements.svelte',
    'src/ui/svelte/apps/journal/AboutThisRun.svelte',
    'src/ui/svelte/apps/journal/ActionsPanel.svelte',
    'src/ui/svelte/apps/journal/ActiveRunsList.svelte',
    'src/ui/svelte/apps/journal/HistoryList.svelte',
    'src/ui/svelte/components/LogList.svelte',
    'src/ui/svelte/apps/journal/JournalCard.svelte',
    'src/ui/svelte/apps/journal/JournalFactRow.svelte',
    'src/ui/svelte/apps/journal/JournalListShell.svelte',
    'src/ui/svelte/apps/journal/JournalTopBarChips.svelte',
    'src/ui/svelte/apps/journal/JournalTips.svelte',
    'src/ui/svelte/apps/journal/JournalKindFilter.svelte',
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/apps/journal/JournalView.svelte',
    'src/ui/svelte/apps/journal/RecentResults.svelte',
    'src/ui/svelte/apps/journal/RunCard.svelte',
    'src/ui/svelte/apps/journal/RunDetail.svelte',
    'src/ui/svelte/apps/journal/GatheringYieldPreview.svelte',
    'src/ui/svelte/apps/journal/RunSummary.svelte',
    'src/ui/svelte/apps/journal/StageFutureInputs.svelte',
    'src/ui/svelte/apps/journal/RunAwardChoice.svelte',
    'src/ui/svelte/apps/journal/HistoricalRunDetail.svelte',
    'src/ui/svelte/apps/journal/RecoveryEvidence.svelte',
    'src/ui/svelte/apps/journal/ThisRun.svelte',
    'src/ui/svelte/apps/journal/StepDetails.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/apps/journal/StepTimeline.svelte',
    'src/ui/svelte/apps/journal/TimeRemainingBox.svelte',
    'src/ui/svelte/apps/journal/WhatToExpect.svelte',
    'src/ui/svelte/apps/ActorSelectTopBar.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/RunActionBar.svelte',
    'src/ui/svelte/components/SlotTile.svelte',
    'src/ui/svelte/components/ChoiceOptionList.svelte',
    'src/ui/svelte/components/SlotRow.svelte',
    'src/ui/svelte/components/EssencePool.svelte',
    'src/ui/svelte/components/RunProgress.svelte',
    'src/ui/svelte/components/StageBars.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/StageNav.svelte',
    'src/ui/svelte/components/StageCard.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/components/YieldScale.svelte',
    'src/ui/svelte/components/OutcomeLadder.svelte',
    'src/ui/svelte/components/WorldClockChip.svelte',
    'src/ui/svelte/components/FillBar.svelte',
    ...PAGINATION_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    ...MARKS_AND_NOTICES_COMPILED_MODULES,
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/apps/FabricateAppRoot.svelte',
    'src/ui/svelte/apps/crafting/ItemDetailsModal.svelte',
    'src/ui/svelte/apps/crafting/DiscoveryNotices.svelte',
    'src/ui/svelte/components/DetailsButton.svelte',
    'src/ui/svelte/components/Modal.svelte',
    'src/ui/svelte/apps/crafting/ItemDetailsProvider.svelte',
  ],
  // The real Actor selection store, for the companion's `selectActor` path.
  runeModules: ['src/ui/svelte/stores/actorBarStore.svelte.js'],
  componentPath: 'src/ui/svelte/apps/FabricateAppRoot.svelte',
});

const DEFAULT_TAB = 'crafting';

/** The character's supply of an iterative system that banks sessions from game time, as the listing carries it. */
const TIMED_SUPPLY = Object.freeze(
  supplyOf({
    systemId: 'sys-iron',
    actor: {
      getFlag: (_scope, key) =>
        key.endsWith('sessionSupply')
          ? { 'sys-iron': { available: 2, accruedThrough: 28_800 } }
          : null,
    },
    system: {
      name: 'Ironworks',
      iterative: {
        sessionSupply: { mode: 'time', start: 0, every: 8, unit: 'hours', bankLimit: 5 },
      },
    },
    toSeconds: durationToSeconds,
  })
);

/**
 * A player provider whose tab set is its OWN — three tabs, none of them a Core id.
 *
 * @param {object} [options] Fixture behaviour.
 * @returns {object} `{ provider, calls }`.
 */
function makeProvider({ id = 'downtime', throwOnMount = false, ownsActorSelection } = {}) {
  // `cleanups` records `connected` because that is the whole guarantee.
  const calls = { mounts: [], cleanups: [] };
  const provider = {
    apiVersion: 1,
    id,
    tabs: [
      {
        id: 'board',
        label: 'Downtime board',
        icon: 'fab fa-fort-awesome',
        accessibleName: 'Open the Downtime board',
        tooltip: 'Plan downtime activities',
        count: 12,
      },
      { id: 'ledger', label: 'Ledger', icon: 'fas fa-scroll', ownsActorSelection },
    ],
    mount({ target, tabId, context }) {
      calls.mounts.push({ tabId, context });
      const node = target.ownerDocument.createElement('button');
      node.type = 'button';
      node.textContent = `companion ${tabId}`;
      node.dataset.companionControl = tabId;
      target.append(node);
      if (throwOnMount) throw new Error('companion exploded');
      return () => {
        calls.cleanups.push({ tabId, connected: target.isConnected });
      };
    },
  };
  return { provider, calls };
}

/** The shared player services the shell reads; `sessionSupplies` are the Journal listing's. */
function fakeServices({ selectedActorId = '', sessionSupplies = [], selectScopedActor } = {}) {
  return {
    actorBar: {
      selectedActorId,
      selectableActors: [],
      loaded: true,
      conditions: null,
      conditionVisibility: {},
      realmContext: { enabled: false, realms: [] },
      selectedActor: null,
      loadSelectableActors: () => {},
      refreshConditions: () => {},
      selectScopedActor: selectScopedActor ?? (() => false),
      selectActor: () => {},
    },
    journal: {
      navCount: 0,
      loadedOnce: true,
      load: () => {},
      worldTime: 28_800,
      listing: { selectedActorId: selectedActorId || null, sessionSupplies },
    },
    getWorldTimeComponents: () => ({ day: 13, hour: 8, minute: 0, secondsPerDay: 86_400 }),
  };
}

/** Drive the shell exactly as the application host does. */
function makeHost(registry, initialTab = DEFAULT_TAB, sessionSupplies = []) {
  let activeTab = initialTab;
  let selectedActorId = '';
  // The bar's owner-scoped list, as `actorBarStore.selectScopedActor` reads it.
  const ownedActorIds = ['actor-7'];
  const selectScopedActor = (actorId) => {
    if (!ownedActorIds.includes(actorId)) return false;
    selectedActorId = actorId;
    return true;
  };
  return {
    get activeTab() {
      return activeTab;
    },
    // The window-wide Actor selection, changed as `ActorSelectTopBar` would change it.
    selectActor(actorId) {
      selectedActorId = actorId;
    },
    props() {
      return {
        activeTab,
        showAlchemy: false,
        onSelectTab: (tab) => {
          activeTab = tab;
        },
        services: fakeServices({ selectedActorId, sessionSupplies, selectScopedActor }),
        // The gate is stated OPEN in this suite throughout.
        extensionSurfaces: deriveExtensionSurfaces(registry),
        extensionNavTabBadges: registry.allNavTabBadges(),
        playerExtensions: registry,
      };
    },
    // The offered set read off what the shell RENDERED.
    applyFallback(root) {
      const navTabs = railKeys(root).map((routeKey) => ({ routeKey }));
      activeTab = resolveActiveTab(activeTab, navTabs, DEFAULT_TAB);
      return activeTab;
    },
  };
}

function railButtons(root) {
  return Array.from(root.querySelectorAll('[data-player-nav-tab]'));
}

function railKeys(root) {
  return railButtons(root).map((button) => button.dataset.playerNavTab);
}

function railButton(root, routeKey) {
  return root.querySelector(`[data-player-nav-tab="${routeKey}"]`);
}

function focusedNavTab(root) {
  return root.ownerDocument.activeElement?.dataset?.playerNavTab ?? null;
}

/**
 * Register one provider into a fresh real registry and mount the shell on one of its tabs.
 *
 * @param {object} [options] Scenario inputs.
 * @returns {Promise<object>} `{ registry, provider, calls, host, root, unregister }`.
 */
async function mountOnCompanionTab({
  id = 'downtime',
  tabId = 'board',
  emitHook = () => {},
  ownsActorSelection,
} = {}) {
  const registry = createPlayerExtensionsRegistry({ emitHook });
  const { provider, calls } = makeProvider({ id, ownsActorSelection });
  const unregister = registry.publicApi.registerPlayerNavProvider(provider);
  const host = makeHost(registry, `ext:${id}:${tabId}`);
  const root = await harness.mount(host.props());
  return { registry, provider, calls, host, root, unregister };
}

/** The declaration text of the shell's own compiled stylesheet, as injected into `root`'s document. */
function shellStyleSheet(root) {
  const css = Array.from(root.ownerDocument.querySelectorAll('style'))
    .map((node) => node.textContent ?? '')
    .find((text) => text.includes('.fabricate-app-nav-item'));
  assert.ok(Boolean(css), "the shell's compiled stylesheet is injected into the mounted document");
  return css.replaceAll(/\/\*[\s\S]*?\*\//g, '');
}

function ruleBody(css, className) {
  return new RegExp(`\\.${className}(?![\\w-])[^{}]*\\{([^{}]*)\\}`).exec(css)?.[1] ?? '';
}

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('FabricateAppRoot (mounted, against a real player registry)', () => {
  it('shows the read-only shared world clock and the sessions chip only while the Journal tab is active', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const host = makeHost(registry, 'journal', [TIMED_SUPPLY]);
    host.selectActor('actor-1');
    const root = await harness.mount(host.props());
    const clock = root.querySelector(':scope .fabricate-app-journal-clock > [data-world-clock]');
    assert.ok(clock, 'the Journal top bar contains the world clock');
    assert.equal(
      root.querySelector('.fabricate-app-actor-bar').style.background,
      'transparent',
      'the actor child releases its second translucent fill'
    );
    assert.ok(clock.classList.contains('is-clock'));
    assert.match(
      clock.textContent,
      /WorldClock\.Label.*Time\.ClockHeader.*"day":14,"time":"08:00"/s,
      'the World clock label, then the clock-header formatter'
    );
    assert.ok(clock.querySelector('button, input') === null, 'the clock is read-only');
    const sessions = clock.previousElementSibling;
    assert.ok(
      sessions.matches('[data-iterative-supply="sys-iron"]:not([role])'),
      'the sessions chip, left of the clock'
    );
    assert.match(
      sessions.querySelector(':scope > [role="status"]').textContent,
      /Supply\.CountBanked:\{"n":2,"bankLimit":5\}/,
      'only the count is a polite status'
    );
    assert.match(
      sessions.textContent,
      /Supply\.CountBanked:\{"n":2,"bankLimit":5\}.*Supply\.NextIn/s
    );

    railButton(root, 'crafting').click();
    await tick();
    await harness.setProps(host.props());
    assert.ok(root.querySelector('[data-world-clock]') === null, 'other tabs do not duplicate it');
    assert.ok(!root.querySelector('[data-iterative-supply]'), 'nor draw the sessions chip');
    assert.equal(
      root.querySelector('.fabricate-app-actor-bar').style.background,
      '',
      'other tabs keep the ordinary actor surface'
    );
  });

  it('appends provider tabs after the Core tabs and addresses them by route key', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider(makeProvider().provider);
    const host = makeHost(registry);
    const root = await harness.mount(host.props());

    assert.deepEqual(railKeys(root), [
      'crafting',
      'gathering',
      'journal',
      'inventory',
      'ext:downtime:board',
      'ext:downtime:ledger',
    ]);
    // A Core entry's route key IS its tab id.
    assert.equal(railButton(root, 'crafting').id, 'player-nav-tab-crafting');
    assert.equal(railButton(root, 'ext:downtime:board').id, 'player-nav-tab-ext:downtime:board');
  });

  it('renders provider labels VERBATIM and Core labels localized, with the icon class list as given', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider(makeProvider().provider);
    const root = await harness.mount(makeHost(registry).props());

    assert.equal(
      railButton(root, 'crafting').querySelector('.fabricate-app-nav-label').textContent,
      'FABRICATE.App.Nav.Crafting',
      'a Core label goes through localize (the harness localizer is identity)'
    );
    assert.equal(
      railButton(root, 'ext:downtime:board').querySelector('.fabricate-app-nav-label').textContent,
      'Downtime board',
      "a provider's label is final display text and is never fed to the localizer"
    );
    // Compared as a class SET (minus Svelte's injected scope class) rather than as the raw
    // attribute, so the assertion is about the glyph classes rather than about compiler output.
    const glyphClasses = (routeKey) =>
      Array.from(railButton(root, routeKey).querySelector('i').classList).filter(
        (name) => !name.startsWith('svelte-')
      );
    assert.deepEqual(
      glyphClasses('crafting'),
      ['fas', 'fa-hammer'],
      'Core prefixes the family for its own bare glyph names'
    );
    assert.deepEqual(
      glyphClasses('ext:downtime:board'),
      ['fab', 'fa-fort-awesome'],
      'a provider supplies the WHOLE class list, so a brands glyph is not given a second family'
    );
  });

  it('ignores a provider-declared count, so no companion tab can render a badge', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider(makeProvider().provider);
    const root = await harness.mount(makeHost(registry).props());

    assert.ok(
      !railButton(root, 'ext:downtime:board').querySelector('.fabricate-app-nav-count'),
      'the allowlist projection makes an unvalidated, unbounded badge unrepresentable'
    );
    assert.ok(
      !root.querySelector('[data-nav-count="ext:downtime:board"]'),
      'and no route key reaches the badge attribute'
    );
  });

  it('wires the tablist: aria-controls, a labelled panel, roving tabindex and the optional pair', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider(makeProvider().provider);
    const root = await harness.mount(makeHost(registry, 'ext:downtime:board').props());

    const panel = root.querySelector('#player-nav-panel');
    assert.ok(Boolean(panel), 'the content area is an addressable panel');
    assert.equal(panel.getAttribute('role'), 'tabpanel');
    assert.equal(panel.getAttribute('tabindex'), '0');
    assert.equal(panel.getAttribute('aria-labelledby'), 'player-nav-tab-ext:downtime:board');
    for (const button of railButtons(root)) {
      assert.equal(button.getAttribute('aria-controls'), 'player-nav-panel');
    }
    assert.deepEqual(
      railButtons(root).map((button) => button.getAttribute('tabindex')),
      ['-1', '-1', '-1', '-1', '0', '-1'],
      'exactly one rail button is in the tab order, and it is the active one'
    );

    const active = railButton(root, 'ext:downtime:board');
    assert.equal(active.getAttribute('aria-label'), 'Open the Downtime board');
    assert.equal(active.getAttribute('aria-describedby'), 'player-nav-tooltip-ext:downtime:board');
    // Selected by ATTRIBUTE, never by id.
    const tooltip = root.querySelector('[id="player-nav-tooltip-ext:downtime:board"]');
    assert.equal(tooltip?.getAttribute('role'), 'tooltip');
    assert.equal(tooltip?.textContent, 'Plan downtime activities');
    // A Core tab's visible label IS its accessible name, so nothing may replace it.
    assert.ok(
      !railButton(root, 'crafting').hasAttribute('aria-label'),
      'Core tabs carry no aria-label'
    );
    assert.ok(
      !railButton(root, 'ext:downtime:ledger').hasAttribute('aria-label'),
      'nor does a provider tab that supplied no accessibleName'
    );
  });

  it('mounts the active companion tab into a stamped, Core-owned target', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const { provider, calls } = makeProvider();
    registry.publicApi.registerPlayerNavProvider(provider);
    const root = await harness.mount(makeHost(registry, 'ext:downtime:board').props());

    const mountTarget = root.querySelector('[data-player-extension-mounted]');
    assert.ok(Boolean(mountTarget), 'the mount succeeded and stamped its target');
    assert.equal(mountTarget.dataset.playerExtensionMounted, 'downtime');
    assert.equal(mountTarget.dataset.playerExtensionTab, 'board');
    assert.equal(calls.mounts.length, 1);
    assert.equal(calls.mounts[0].tabId, 'board', 'the provider gets its own BARE tab id');
    assert.ok(Object.isFrozen(calls.mounts[0].context));
    assert.equal(
      calls.mounts[0].context.actorId,
      null,
      'an unselected actor is null, never the empty string the store holds'
    );
  });

  it('keeps the rail entry, holds the active tab and renders the Core error state on a fault', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const { provider } = makeProvider({ throwOnMount: true });
    registry.publicApi.registerPlayerNavProvider(provider);
    const host = makeHost(registry, 'ext:downtime:board');
    const root = await harness.mount(host.props());
    await tick();

    assert.deepEqual(
      railKeys(root),
      [
        'crafting',
        'gathering',
        'journal',
        'inventory',
        'ext:downtime:board',
        'ext:downtime:ledger',
      ],
      "the faulted surface's rail entries STAY — removing them is indistinguishable from a mis-click"
    );
    assert.equal(host.activeTab, 'ext:downtime:board', 'and the active tab does not move');
    const fault = root.querySelector('[data-player-extension-fault]');
    assert.ok(Boolean(fault), 'Core renders its own error state in the panel');
    assert.equal(fault.dataset.playerExtensionFault, 'downtime');
    assert.match(fault.textContent, /downtime/, 'and it names the provider that failed');
    // The strip is the shared `Notice`.
    assert.equal(fault.getAttribute('role'), 'alert', 'the strip is still announced as an alert');
    assert.equal(
      fault.getAttribute('aria-live'),
      null,
      'and `blocking` is what keeps it: a non-blocking notice would demote this to `status` ' +
        'with `aria-live="polite"`, which is not what a companion whose mount threw is'
    );
    assert.equal(
      fault.getAttribute('data-notice-tone'),
      'danger',
      'and the tone is danger, which is a published frame move: the deleted rule drew a NEUTRAL ' +
        'band, `--fab-border-strong` over `--fab-surface-raised`, with only the glyph in the ' +
        'danger ink. Measured in the View Lab as 560.00x85.09 becoming 560.00x77.09, unmoved in ' +
        'width because the `max-width` and the margin stayed on this caller`s own wrapper'
    );
    assert.ok(
      !root.querySelector('[data-companion-control]'),
      'the partial content the companion appended before throwing is gone'
    );
    // The registration SURVIVES: the unregister handle stays the companion's.
    assert.equal(registry.getPlayerNavProvider('downtime'), provider);
  });

  it('recovers focus onto the faulted surface rail button rather than losing it to the body', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider(makeProvider({ throwOnMount: true }).provider);
    const root = await harness.mount(makeHost(registry, 'ext:downtime:board').props());
    await tick();
    await tick();

    // Compared through `id`, never as elements.
    assert.equal(
      root.ownerDocument.activeElement?.getAttribute?.('data-player-nav-tab') ?? null,
      'ext:downtime:board',
      'focus lands on the faulted surface own rail button rather than dropping to the body'
    );
  });

  it('mounts a replacement provider on the next snapshot: a fault is never inherited', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const unregister = registry.publicApi.registerPlayerNavProvider(
      makeProvider({ throwOnMount: true }).provider
    );
    const host = makeHost(registry, 'ext:downtime:board');
    const root = await harness.mount(host.props());
    await tick();
    assert.ok(Boolean(root.querySelector('[data-player-extension-fault]')));

    unregister();
    const { provider: healthy, calls } = makeProvider();
    registry.publicApi.registerPlayerNavProvider(healthy);
    await harness.setProps(host.props());
    await tick();

    assert.ok(
      !root.querySelector('[data-player-extension-fault]'),
      'a replacement provider is never pre-blamed for the previous one fault'
    );
    assert.equal(calls.mounts.length, 1, 'and it is given the surface');
  });

  it('falls the active route back to crafting when the provider unregisters', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const unregister = registry.publicApi.registerPlayerNavProvider(makeProvider().provider);
    const host = makeHost(registry, 'ext:downtime:board');
    const root = await harness.mount(host.props());
    assert.ok(Boolean(root.querySelector('[data-player-extension-mounted]')));

    unregister();
    await harness.setProps(host.props());
    assert.equal(
      host.applyFallback(root),
      DEFAULT_TAB,
      'a route key the new set no longer offers falls back rather than leaving an empty panel'
    );
    await harness.setProps(host.props());

    assert.deepEqual(railKeys(root), ['crafting', 'gathering', 'journal', 'inventory']);
    assert.equal(root.querySelector('.fabricate-app-shell').dataset.activeTab, DEFAULT_TAB);
    assert.ok(
      !root.querySelector('[data-player-extension-mounted]'),
      'and the companion target is gone with its surface'
    );
  });

  it('moves focus and selection with the vertical arrow keys, wrapping at both ends', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider(makeProvider().provider);
    const host = makeHost(registry);
    const root = await harness.mount(host.props());

    const press = (routeKey, key) => {
      const button = railButton(root, routeKey);
      button.dispatchEvent(
        new root.ownerDocument.defaultView.KeyboardEvent('keydown', { key, bubbles: true })
      );
    };

    // FOCUS IS PINNED ALONGSIDE SELECTION, and it is the half that matters.
    const settle = async () => {
      await tick();
      await tick();
    };

    press('crafting', 'ArrowUp');
    assert.equal(
      host.activeTab,
      'ext:downtime:ledger',
      'Up from the first entry wraps to the last'
    );
    await settle();
    assert.equal(focusedNavTab(root), 'ext:downtime:ledger', 'and focus wraps with it');
    press('crafting', 'End');
    assert.equal(host.activeTab, 'ext:downtime:ledger');
    await settle();
    assert.equal(focusedNavTab(root), 'ext:downtime:ledger');
    press('crafting', 'ArrowDown');
    assert.equal(host.activeTab, 'gathering');
    await settle();
    assert.equal(focusedNavTab(root), 'gathering');
    press('crafting', 'Home');
    assert.equal(host.activeTab, 'crafting');
    await settle();
    assert.equal(focusedNavTab(root), 'crafting');
  });

  it('keeps one rail tab stop when the active tab names no rendered entry', async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    // `CORE_TABS` admits `alchemy` unconditionally while `showAlchemy` is computed
    // independently, so this pair is reachable: an open on `alchemy` while Alchemy is
    // unavailable renders a rail no entry of which matches the active tab.
    const root = await harness.mount({
      activeTab: 'alchemy',
      showAlchemy: false,
      onSelectTab: () => {},
      services: fakeServices(),
      extensionSurfaces: deriveExtensionSurfaces(registry),
      playerExtensions: registry,
    });

    assert.deepEqual(railKeys(root), ['crafting', 'gathering', 'journal', 'inventory']);
    assert.deepEqual(
      railButtons(root).map((button) => button.getAttribute('tabindex')),
      ['0', '-1', '-1', '-1'],
      'the tab stop falls back to the first entry rather than leaving every button at -1, ' +
        'which would take the whole rail out of the Tab order'
    );
    assert.deepEqual(
      railButtons(root).map((button) => button.getAttribute('aria-selected')),
      ['false', 'false', 'false', 'false'],
      'only the tab STOP falls back; aria-selected stays bound to the active tab, so nothing ' +
        'claims a selection the panel is not showing'
    );
  });

  it('emits the tooltip nodes outside the tablist, whose owned children are all tabs', async () => {
    const { root } = await mountOnCompanionTab();

    const tablist = root.querySelector('[role="tablist"]');
    assert.deepEqual(
      Array.from(tablist.children).map((child) => child.getAttribute('role')),
      ['tab', 'tab', 'tab', 'tab', 'tab', 'tab'],
      "a tablist's only permitted owned role is tab, so a tooltip child is unallowed content " +
        "axe-core's aria-required-children reports"
    );
    // Selected by ATTRIBUTE, never by id: an id selector containing a colon is invalid CSS.
    const tooltip = root.querySelector('[id="player-nav-tooltip-ext:downtime:board"]');
    assert.equal(tooltip?.getAttribute('role'), 'tooltip', 'the tooltip node still exists');
    assert.ok(!tablist.contains(tooltip), 'and it is no longer owned by the tablist');
    assert.ok(
      Boolean(tooltip.closest('.fabricate-app-shell')),
      'it stays inside the shell, and an IDREF resolves document-wide, so the association the ' +
        'rail button declares is unchanged'
    );
    assert.equal(
      railButton(root, 'ext:downtime:board').getAttribute('aria-describedby'),
      'player-nav-tooltip-ext:downtime:board'
    );
  });

  it('draws the rail as 72px of 44px wells that yield the scrollbar gutter', async () => {
    // Asserted as declarations: headless Chromium's overlay scrollbars take no layout width.
    const { root } = await mountOnCompanionTab();
    const css = shellStyleSheet(root);

    assert.match(ruleBody(css, 'fabricate-app-nav'), /flex:\s*0 0 72px/, 'the rail is 72px');
    assert.match(
      ruleBody(css, 'fabricate-app-nav'),
      /background:\s*var\(--fab-bg-1\)/,
      'the rail paints the --fab-bg-1 level (design-system spec: rails sit on bg-1)'
    );
    const ownerDoc = root.ownerDocument;
    ownerDoc.documentElement.style.setProperty('--fab-bg-1', 'rgb(1, 2, 3)');
    const probe = ownerDoc.createElement('div');
    probe.style.background = 'var(--fab-bg-1)';
    ownerDoc.body.append(probe);
    const rail = root.querySelector('.fabricate-app-nav');
    assert.equal(
      getComputedStyle(probe).backgroundColor,
      'rgb(1, 2, 3)',
      'NON-VACUITY: the probe resolves the token'
    );
    assert.equal(
      getComputedStyle(rail).backgroundColor,
      getComputedStyle(probe).backgroundColor,
      'the mounted rail computes the --fab-bg-1 colour'
    );
    probe.remove();
    ownerDoc.documentElement.style.removeProperty('--fab-bg-1');
    assert.match(
      ruleBody(css, 'fabricate-app-nav'),
      /scrollbar-gutter:\s*stable/,
      'the gutter is reserved up front, so crossing the entry count that starts the scroll does ' +
        'not reflow the column'
    );
    const item = ruleBody(css, 'fabricate-app-nav-item');
    assert.match(
      item,
      /width:\s*100%/,
      'an item fills the rail column rather than capping at 64px'
    );
    assert.match(
      item,
      /height:\s*auto/,
      'and grows with its well and label rather than a fixed 64px'
    );
    assert.doesNotMatch(
      item,
      /position\s*:/,
      "the item declares no position, so it is never the pip's containing block"
    );
    const well = ruleBody(css, 'fabricate-app-nav-well');
    assert.match(well, /position:\s*relative/, "the well is the pip's containing block");
    assert.match(well, /height:\s*44px/, 'each item is a 44px icon well');
    assert.match(well, /border-radius:\s*9px/, 'at radius 9');
    assert.match(
      well,
      /width:\s*min\(44px,\s*100%\)/,
      'a well that cannot shrink below 44px inside a 60px rail puts a visible horizontal ' +
        'scrollbar in it once a thin classic scrollbar takes its ~12px'
    );
    assert.match(ruleBody(css, 'fabricate-app-nav-label'), /font-size:\s*10px/, 'labels are 10px');
    assert.match(
      ruleBody(css, 'fabricate-app-nav-label'),
      /text-overflow:\s*ellipsis/,
      'an unbounded companion label truncates rather than scrolling the 72px rail'
    );
  });

  it("puts the journal count pip on the well's outer corner with a ground ring", async () => {
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const props = makeHost(registry).props();
    props.services.journal.navCount = 3;
    const root = await harness.mount(props);

    const pip = root.querySelector('[data-nav-count="journal"]');
    assert.equal(pip?.textContent, '3', 'the journal entry renders its active-run count');
    assert.ok(pip.classList.contains('fabricate-app-nav-count'), 'it is the namespaced pip');
    assert.ok(
      pip.parentElement.classList.contains('fabricate-app-nav-well'),
      'the pip is positioned against the icon well, never against the whole item'
    );
    const sheet = readStylesheet();
    const pipRule =
      /\.fabricate-nav \.fabricate-app-nav-count\s*\{([^}]*)\}/.exec(sheet)?.[1] ?? '';
    assert.match(pipRule, /top:\s*-3px/, 'the pip overhangs the top edge of the well');
    assert.match(pipRule, /right:\s*-3px/, 'and its right edge, clear of the glyph');
    assert.match(
      pipRule,
      /box-shadow:\s*0 0 0 2px var\(--fab-bg-1\)\s*;/,
      'a single 2px ring in the rail ground separates the pip from the well it overhangs'
    );
    assert.doesNotMatch(pipRule, /--fab-surface-soft/, "the pip's ring is not the soft surface");
    assert.match(pipRule, /min-width:\s*16px/, 'the pip is at least 16px');
  });
});

/** The shell's invalidation-domain routing, mounted. */
describe('FabricateAppRoot invalidation-domain routing (mounted)', () => {
  /** The stores THIS component owns. `gathering` belongs to `GatheringView`. */
  const SHELL_STORES = [
    INVALIDATION_STORES.CRAFTING,
    INVALIDATION_STORES.INVENTORY,
    INVALIDATION_STORES.ALCHEMY,
    INVALIDATION_STORES.JOURNAL,
  ];

  let hooks = null;

  /** A Hooks fake with `callAll`, so the shell's subscriptions register and can be fired. */
  function installHooks() {
    const handlers = new Map();
    let nextId = 0;
    hooks = {
      on(name, fn) {
        if (!handlers.has(name)) handlers.set(name, new Map());
        nextId += 1;
        handlers.get(name).set(nextId, fn);
        return nextId;
      },
      off(name, id) {
        handlers.get(name)?.delete(id);
      },
      callAll(name, ...args) {
        for (const fn of [...(handlers.get(name)?.values() ?? [])]) fn(...args);
      },
      count: (name) => handlers.get(name)?.size ?? 0,
    };
    globalThis.Hooks = hooks;
  }

  /**
   * The shared services, with every store seam the shell can reach replaced by a counter.
   * `inventory` carries BOTH seams: `reloadOnDocumentChange` is the bulk-run guard the shell
   * must use, and `load` is the bypass it must never call. Counting them separately is what
   * lets one case assert routing and the absence of the bypass at the same time.
   *
   * @returns {{calls: object, services: object}}
   */
  function spyServices() {
    const calls = {
      craftingSources: 0,
      crafting: 0,
      inventory: 0,
      inventoryBypass: 0,
      alchemy: 0,
      journal: 0,
    };
    const bump = (key) => () => {
      calls[key] += 1;
    };
    return {
      calls,
      services: {
        ...fakeServices(),
        // `setCraftingActor` is not decoration: the Crafting tab is the DEFAULT route.
        craftingSources: { load: bump('craftingSources'), setCraftingActor: () => {} },
        crafting: { load: bump('crafting') },
        inventory: { reloadOnDocumentChange: bump('inventory'), load: bump('inventoryBypass') },
        alchemy: { load: bump('alchemy') },
        journal: { navCount: 0, loadedOnce: true, load: bump('journal') },
        getSelectedCraftingActorId: () => 'actor-1',
        getCraftingComponentSourceIds: () => ['actor-1'],
      },
    };
  }

  /** Mount the shell with counting services and a live Hooks fake. */
  async function mountWithSpies(serviceOverrides = {}) {
    installHooks();
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    const { calls, services } = spyServices();
    await harness.mount({
      activeTab: DEFAULT_TAB,
      showAlchemy: false,
      onSelectTab: () => {},
      services: { ...services, ...serviceOverrides },
      extensionSurfaces: deriveExtensionSurfaces(registry),
      playerExtensions: registry,
    });
    // Reset AFTER mount: the shell's own start-up reads must not be counted as routing.
    for (const key of Object.keys(calls)) calls[key] = 0;
    return calls;
  }

  /** The stores a change actually reached, in taxonomy order. */
  const reached = (calls) => SHELL_STORES.filter((store) => calls[store] > 0);

  /** One well-formed change naming exactly one domain. */
  const oneDomain = (domain) => ({
    source: 'recipes',
    scopes: [{ systemId: 'sys-a', domains: [domain] }],
  });

  afterEach(() => {
    delete globalThis.Hooks;
    hooks = null;
  });

  it('subscribes once per shell store, on the unpublished scoped hook only', async () => {
    await mountWithSpies();

    assert.equal(
      hooks.count(CRAFTING_DATA_CHANGED_HOOK),
      SHELL_STORES.length,
      'one subscription per store, each carrying its own derived domain set'
    );
    assert.equal(
      hooks.count('fabricate.recipesChanged'),
      0,
      'the zero-argument legacy bindings are gone — they discarded the payload, so no ' +
        'narrowing was possible however good a delta was emitted'
    );
    assert.equal(hooks.count('fabricate.craftingSystemsChanged'), 0);
  });

  it('quietly refreshes Journal dismissals across tabs and actor switches, then unsubscribes', async () => {
    const dismissalHook = 'fabricate.journalDismissalsChanged';
    const loads = [];
    let selectedActorId = 'actor-1';
    const services = fakeServices({ selectedActorId });
    services.getSelectedActorId = () => selectedActorId;
    services.journal.load = (quiet) => loads.push({ actorId: selectedActorId, quiet });
    await mountWithSpies(services);
    assert.deepEqual(loads, [], 'subscribing does not itself reload an already-loaded Journal');

    const localDismissal = (actorId) => ({
      actorUuid: `Actor.${actorId}`,
      runType: 'crafting',
      runId: 'finished-run',
    });
    const expectQuietRefresh = async (payload) => {
      loads.length = 0;
      hooks.callAll(dismissalHook, payload);
      await tick();
      assert.deepEqual(loads, [{ actorId: selectedActorId, quiet: true }]);
      assert.equal(hooks.count(dismissalHook), 1, 'exactly one shell-owned dismissal listener');
    };

    await expectQuietRefresh(localDismissal(selectedActorId));
    await expectQuietRefresh(undefined); // Both createSetting and updateSetting publish no args.
    loads.length = 0;
    hooks.callAll(dismissalHook, localDismissal('actor-2'));
    assert.deepEqual(loads, [], 'an unrelated local actor dismissal does not reload this Journal');

    await harness.setProps({ activeTab: 'journal' });
    await expectQuietRefresh(undefined);
    selectedActorId = 'actor-2';
    await harness.setProps({
      services: {
        ...services,
        actorBar: { ...services.actorBar, selectedActorId },
      },
    });
    loads.length = 0;
    hooks.callAll(dismissalHook, localDismissal('actor-1'));
    assert.deepEqual(loads, [], 'the listener does not retain the outgoing actor selection');
    await expectQuietRefresh(localDismissal(selectedActorId));

    await harness.setProps({ activeTab: 'crafting' });
    await expectQuietRefresh(undefined);
    await harness.remount();
    assert.equal(hooks.count(dismissalHook), 0, 'unmount removes the dismissal hook by its id');
    loads.length = 0;
    hooks.callAll(dismissalHook);
    await tick();
    assert.deepEqual(loads, [], 'a closed shell cannot keep refreshing the Journal');
  });

  const runFlag = { flags: { fabricate: { fabricate: { craftingRuns: { active: {} } } } } };

  /** Run `body` with a `foundry.utils.hasProperty` the run-flag filter can read a diff through. */
  async function withHasProperty(body) {
    const hasProperty = (object, path) =>
      path.split('.').reduce((node, key) => (node == null ? node : node[key]), object) !==
      undefined;
    const prior = Object.getOwnPropertyDescriptor(globalThis, 'foundry');
    const value = { ...prior?.value, utils: { ...prior?.value?.utils, hasProperty } };
    Object.defineProperty(globalThis, 'foundry', { value, configurable: true, writable: true });
    try {
      await body();
    } finally {
      if (prior) Object.defineProperty(globalThis, 'foundry', prior);
      else delete globalThis.foundry;
    }
  }

  it("quietly refreshes the Crafting tab when the selected crafting actor's run flags change", async () =>
    withHasProperty(async () => {
      const calls = await mountWithSpies({ getSelectedActorId: () => 'actor-J' });
      const fire = (actorId, changes) => hooks.callAll('updateActor', { id: actorId }, changes);

      fire('actor-1', runFlag);
      assert.equal(calls.crafting, 1, 'the selected crafting actor reloads the Crafting tab');
      assert.equal(calls.journal, 0, 'and not the Journal, which lists another actor');
      calls.crafting = 0;
      fire('actor-J', runFlag);
      assert.equal(calls.journal, 1, 'the Journal reloads for its own actor');
      assert.equal(calls.crafting, 0, 'and the Crafting tab does not');
      calls.journal = 0;
      fire('actor-2', runFlag);
      fire('actor-1', { system: { attributes: { hp: { value: 3 } } } });
      assert.equal(
        calls.crafting + calls.journal,
        0,
        'another actor or a non-run change is ignored'
      );

      await harness.remount();
      assert.equal(hooks.count('updateActor'), 0, 'unmount removes both listeners');
    }));

  it('each store reloads quietly for its OWN selected actor, read when the hook fires', async () =>
    withHasProperty(async () => {
      const loads = [];
      let journalActor = 'actor-J';
      let craftingActor = 'actor-C';
      await mountWithSpies({
        getSelectedActorId: () => journalActor,
        getSelectedCraftingActorId: () => craftingActor,
        journal: {
          navCount: 0,
          loadedOnce: true,
          load: (...args) => {
            loads.push(['journal', ...args]);
          },
        },
        crafting: {
          load: (...args) => {
            loads.push(['crafting', ...args]);
          },
        },
        inventory: {
          reloadOnDocumentChange: () => {
            loads.push(['inventory']);
          },
        },
      });
      const fire = (id) => hooks.callAll('updateActor', { id }, runFlag);
      loads.length = 0;
      fire('actor-J');
      assert.deepEqual(loads, [['journal', true]]);
      loads.length = 0;
      fire('actor-C');
      assert.deepEqual(loads, [['crafting', true], ['inventory']]);
      loads.length = 0;
      craftingActor = 'actor-Z';
      journalActor = 'actor-C';
      fire('actor-C');
      assert.deepEqual(loads, [['journal', true]], 'selection read at fire time');
    }));

  it('quietly rebuilds the Journal when the run authority reports its refusal lifted', async () => {
    // The listing captures the authority's availability as it builds.
    const restoredHook = 'fabricate.journalRunAuthorityRestored';
    const loads = [];
    const services = fakeServices();
    services.journal.load = (quiet) => loads.push({ quiet });
    await mountWithSpies(services);
    assert.deepEqual(loads, [], 'subscribing does not itself reload an already-loaded Journal');
    assert.equal(hooks.count(restoredHook), 1, 'exactly one shell-owned listener');

    hooks.callAll(restoredHook);
    await tick();
    assert.deepEqual(loads, [{ quiet: true }], 'a quiet rebuild, with no loading flicker');

    await harness.remount();
    assert.equal(hooks.count(restoredHook), 0, 'unmount removes the listener by its id');
    loads.length = 0;
    hooks.callAll(restoredHook);
    await tick();
    assert.deepEqual(loads, [], 'a closed shell cannot keep refreshing the Journal');
  });

  // TABLE-DRIVEN, from the shipped constant. A domain added to the taxonomy without a
  // decision about every store reddens here rather than shipping a silent broad refresh.
  for (const domain of INVALIDATION_DOMAIN_NAMES) {
    it(`routes a ${domain} change to exactly its consuming stores`, async () => {
      const calls = await mountWithSpies();

      hooks.callAll(CRAFTING_DATA_CHANGED_HOOK, oneDomain(domain));

      assert.deepEqual(
        reached(calls),
        SHELL_STORES.filter((store) => DOMAIN_CONSUMERS[domain].includes(store)),
        `the shell's actual behaviour must equal the shipped DOMAIN_CONSUMERS row for ${domain}`
      );
      assert.equal(
        calls.inventoryBypass,
        0,
        'and the inventory listing is never rebuilt through the seam that bypasses the ' +
          'bulk-run guard'
      );
    });
  }

  it('does NOT rebuild the journal for prose, measured from a warmed non-zero baseline', async () => {
    const calls = await mountWithSpies();

    // WARM. `assert.equal(journal, 0)` against a cold fixture is vacuous.
    hooks.callAll(CRAFTING_DATA_CHANGED_HOOK, oneDomain(INVALIDATION_DOMAINS.LABELLING));
    assert.ok(calls.journal > 0, 'the baseline: a labelling change DOES rebuild the journal');
    const warmed = calls.journal;
    calls.journal = 0;

    hooks.callAll(CRAFTING_DATA_CHANGED_HOOK, oneDomain(INVALIDATION_DOMAINS.NARRATIVE));

    assert.equal(
      calls.journal,
      0,
      `the journal reloaded ${warmed} time(s) for a label and must reload zero times for prose`
    );
    assert.ok(calls.crafting > 0, 'while the stores that DO read prose still rebuild');
    assert.ok(calls.inventory > 0);
    assert.ok(calls.alchemy > 0);
  });

  it('reloads EVERY store when the change names no domain', async () => {
    // The fail-safe, asserted BEHAVIOURALLY rather than through the fallback counter.
    const calls = await mountWithSpies();

    hooks.callAll(CRAFTING_DATA_CHANGED_HOOK, { source: 'recipes', scopes: [] });

    assert.deepEqual(reached(calls), SHELL_STORES);
    assert.equal(calls.inventoryBypass, 0);
  });

  it('carries craftingSources with the crafting store rather than as a taxonomy store', async () => {
    // It holds the selectable component-source ACTORS, not a definition-derived read model.
    const calls = await mountWithSpies();

    hooks.callAll(CRAFTING_DATA_CHANGED_HOOK, oneDomain(INVALIDATION_DOMAINS.LABELLING));

    assert.equal(calls.craftingSources, calls.crafting);
    assert.ok(calls.craftingSources > 0);
  });

  it('routes an owned-item change through the held-inventory domain', async () => {
    // The shell's SECOND broad handler. Its consumers are now derived from the taxonomy too,
    // which is what brought the journal into it: a run's redaction reads the owned-copy branch.
    const calls = await mountWithSpies();

    hooks.callAll('updateItem', { actor: { id: 'actor-1' } });
    await new Promise((resolve) => setTimeout(resolve, 80));

    assert.deepEqual(
      reached(calls),
      SHELL_STORES.filter((store) =>
        DOMAIN_CONSUMERS[INVALIDATION_DOMAINS.HELD_INVENTORY].includes(store)
      )
    );
    assert.equal(calls.inventoryBypass, 0);
  });

  it('ignores an owned-item change on an actor this window does not read', async () => {
    const calls = await mountWithSpies();

    hooks.callAll('updateItem', { actor: { id: 'someone-else' } });
    await new Promise((resolve) => setTimeout(resolve, 80));

    assert.deepEqual(reached(calls), [], 'the relevance filter still gates the item path');
  });
});

describe('FabricateAppRoot companion disposal (mounted)', () => {
  it('disposes the companion while its target is connected when the tab leaves for a Core tab', async () => {
    const { calls, host, root } = await mountOnCompanionTab();
    assert.equal(calls.mounts.length, 1);

    railButton(root, 'crafting').click();
    await harness.setProps(host.props());

    assert.equal(host.activeTab, 'crafting');
    assert.deepEqual(
      calls.cleanups,
      [{ tabId: 'board', connected: true }],
      'the {#if activeRoute} branch destroys the host, and destroy_effect removes its DOM ' +
        'BEFORE running teardowns, so without the shell disposing first this ran detached'
    );
    assert.ok(!root.querySelector('[data-player-extension-mounted]'), 'and the target is gone');
  });

  it('disposes the outgoing companion while connected when the tab moves to another surface', async () => {
    const { registry, calls, host, root } = await mountOnCompanionTab();
    const { provider: second, calls: secondCalls } = makeProvider({ id: 'crewquarters' });
    registry.publicApi.registerPlayerNavProvider(second);
    await harness.setProps(host.props());

    railButton(root, 'ext:crewquarters:board').click();
    await harness.setProps(host.props());

    assert.deepEqual(
      calls.cleanups,
      [{ tabId: 'board', connected: true }],
      'the {#key activeSurface.surfaceId} block recreates the host on a cross-surface swap'
    );
    assert.equal(secondCalls.mounts.length, 1, 'and the incoming surface is mounted');
  });

  it('disposes the companion while connected when its provider unregisters under the live tab', async () => {
    const { calls, host, unregister } = await mountOnCompanionTab();

    unregister();
    // The publication path: `_refreshExtensionSurfaces` pushes the new snapshot.
    await harness.setProps(host.props());

    assert.deepEqual(calls.cleanups, [{ tabId: 'board', connected: true }]);
  });

  it('runs the companion cleanup against a connected target when the application disposes the shell', async () => {
    const { calls } = await mountOnCompanionTab();

    // The seam `SvelteFabricateApp.close()` reaches immediately before `super.close()`. The
    // close-ordering fixture proves the application calls the SHELL; this is the other half —
    // that the shell reaches the HOST, and does so while the target is still in the document.
    harness.component.disposePlayerProvidersBeforeRemoval();

    assert.deepEqual(calls.cleanups, [{ tabId: 'board', connected: true }]);
  });

  it('remounts the surface with a fresh context when the companion calls requestRemount', async () => {
    const { calls } = await mountOnCompanionTab();

    // The documented public context method, invoked exactly as a companion would.
    calls.mounts[0].context.requestRemount();
    await tick();

    assert.equal(calls.mounts.length, 2, 'the shell produces a NEW context identity');
    assert.notEqual(calls.mounts[0].context, calls.mounts[1].context, 'replaced, never mutated');
    assert.equal(calls.mounts[1].context.revision, 1, 'and the revision advanced');
    assert.deepEqual(calls.cleanups, [{ tabId: 'board', connected: true }]);
  });

  it('emits the surface hooks through the registry edge the shell threads down', async () => {
    const hooks = [];
    const { host, root } = await mountOnCompanionTab({
      emitHook: (name, payload) => hooks.push([name, payload]),
    });
    const surfaceHooks = () =>
      hooks.map(([name]) => name).filter((name) => name.startsWith('fabricate.player.surface'));

    assert.deepEqual(
      surfaceHooks(),
      ['fabricate.player.surfaceMounted'],
      'the shell passes the registry own emitHook down, so the host hooks travel the same edge'
    );

    railButton(root, 'ext:downtime:ledger').click();
    await harness.setProps(host.props());

    assert.deepEqual(surfaceHooks(), [
      'fabricate.player.surfaceMounted',
      'fabricate.player.surfaceTabChanged',
    ]);
    const tabChanged = hooks.find(([name]) => name === 'fabricate.player.surfaceTabChanged');
    assert.equal(tabChanged[1].previousTabId, 'board');
    assert.equal(tabChanged[1].tabId, 'ledger');
  });
});

describe('FabricateAppRoot companion context stability (mounted)', () => {
  it('does not remount a live companion when a value-identical snapshot is republished', async () => {
    const { calls, host } = await mountOnCompanionTab();
    assert.equal(calls.mounts.length, 1);

    // `deriveExtensionSurfaces` allocates a FRESH frozen `{ surfaceId, provider }` wrapper on
    // every call, so each of these re-seeds is a new `activeSurface` identity carrying
    // identical values — which is precisely what a republication looks like in production.
    await harness.setProps(host.props());
    await harness.setProps(host.props());

    assert.equal(calls.mounts.length, 1, 'identical values must not produce a new context');
    assert.deepEqual(calls.cleanups, [], 'so nothing was torn down and rebuilt');
  });

  it('does not remount a live companion when an unrelated provider registers', async () => {
    const { registry, calls, host, root } = await mountOnCompanionTab();

    registry.publicApi.registerPlayerNavProvider(makeProvider({ id: 'crewquarters' }).provider);
    await harness.setProps(host.props());

    assert.equal(railKeys(root).length, 8, 'the second companion really did reach the rail');
    assert.equal(
      calls.mounts.length,
      1,
      "another companion registering must not churn an unrelated live panel's scroll position, " +
        'focus and in-flight state'
    );
    assert.deepEqual(calls.cleanups, []);
  });

  it('mounts exactly once across the open path: the seeded snapshot and the registry replay', async () => {
    // `_prepareSvelteProps` seeds snapshot #1.
    const { registry, calls, host } = await mountOnCompanionTab();
    const pushes = [];
    const unsubscribe = registry.subscribeSurfaceIds(() =>
      pushes.push(harness.setProps(host.props()))
    );
    await Promise.all(pushes);
    unsubscribe();

    assert.equal(pushes.length, 1, 'the replay really did push a second snapshot');
    assert.equal(calls.mounts.length, 1, 'opening the window calls the companion mount ONCE');
    assert.deepEqual(calls.cleanups, [], 'and never tore it down and rebuilt it mid-open');
  });

  // THE OTHER DIRECTION, and the one with teeth. `FabricateAppRoot`'s `CONTEXT_VALUE_KEYS` is a
  // hand-maintained mirror of the frozen context literal it compares, and it is what the
  // memoization proved above keys on — so a key MISSING from that list fails silently rather than
  // loudly: the shell republishes the STALE context and the companion keeps a value the window no
  // longer holds. `surfaceId`, `tabId` and `revision` are covered by the cross-surface swap, the
  // tab-change hook case and `requestRemount` respectively; these two cover the remaining pair.
  it('remounts with a fresh context when the shared actor selection changes', async () => {
    const { calls, host } = await mountOnCompanionTab();
    assert.equal(calls.mounts[0].context.actorId, null, 'nothing is selected to begin with');

    host.selectActor('actor-7');
    await harness.setProps(host.props());

    assert.equal(calls.mounts.length, 2, 'a change of actor produces a new context and a remount');
    assert.equal(
      calls.mounts[1].context.actorId,
      'actor-7',
      'and the companion is handed the NEW selection rather than a memoized stale one'
    );
    assert.deepEqual(
      calls.cleanups,
      [{ tabId: 'board', connected: true }],
      'the outgoing mount was cleaned up first, while its target was still connected'
    );
  });

  it('remounts with a fresh context when the GM role behind isGM changes', async () => {
    const { calls, host } = await mountOnCompanionTab();
    assert.equal(calls.mounts[0].context.isGM, false, 'the fixture user is not a GM to begin with');

    // `isGameMaster()` reads the Foundry global at derivation time and subscribes to nothing.
    globalThis.game.user = { isGM: true };
    try {
      await harness.setProps(host.props());
    } finally {
      delete globalThis.game.user;
    }

    assert.equal(calls.mounts.length, 2, 'the changed value produces a new context and a remount');
    assert.equal(
      calls.mounts[1].context.isGM,
      true,
      'and the companion sees the promotion rather than the context it was first given'
    );
  });
});

describe('FabricateAppRoot companion badge and actor selection (mounted)', () => {
  const BADGE_ID = 'player-nav-badge-ext:downtime:board';
  const NEED_YOU = Object.freeze({ count: 3, accessibleName: '3 need you' });

  it('draws a runtime badge as a described role=img count, with no remount', async () => {
    const { registry, provider, calls, host, root } = await mountOnCompanionTab({
      tabId: 'ledger',
    });
    assert.equal(registry.publicApi.setPlayerNavTabBadge('downtime', 'board', NEED_YOU), true);
    await harness.setProps(host.props());

    const badge = root.querySelector('[data-player-nav-badge="ext:downtime:board"]');
    assert.ok(Boolean(badge), 'the badge is drawn on its rail tab');
    assert.ok(badge.classList.contains('fabricate-app-nav-count'), 'through the rail count pip');
    assert.equal(badge.textContent, String(NEED_YOU.count));
    assert.equal(badge.getAttribute('role'), 'img');
    assert.equal(badge.getAttribute('aria-label'), NEED_YOU.accessibleName);
    assert.equal(badge.id, BADGE_ID);
    const button = railButton(root, 'ext:downtime:board');
    assert.equal(
      button.getAttribute('aria-describedby'),
      `player-nav-tooltip-ext:downtime:board ${BADGE_ID}`,
      'the badge describes the tab beside its tooltip'
    );
    assert.equal(
      button.getAttribute('aria-label'),
      provider.tabs[0].accessibleName,
      'and never names it'
    );
    assert.equal(calls.mounts.length, 1, 'a badge never remounts the live companion');
    assert.deepEqual(calls.cleanups, []);
  });

  it('suppresses a count of 0 and drops the description with it', async () => {
    const { registry, host, root } = await mountOnCompanionTab();
    registry.publicApi.setPlayerNavTabBadge('downtime', 'board', { ...NEED_YOU, count: 0 });
    await harness.setProps(host.props());

    assert.ok(!root.querySelector('[data-player-nav-badge]'), 'a zero draws no badge');
    assert.equal(
      railButton(root, 'ext:downtime:board').getAttribute('aria-describedby'),
      'player-nav-tooltip-ext:downtime:board'
    );
  });

  it('names a badged tab with no accessibleName by its visible label', async () => {
    const { registry, provider, host, root } = await mountOnCompanionTab();
    registry.publicApi.setPlayerNavTabBadge('downtime', 'ledger', NEED_YOU);
    await harness.setProps(host.props());

    const ledger = railButton(root, 'ext:downtime:ledger');
    assert.equal(
      ledger.getAttribute('aria-label'),
      provider.tabs[1].label,
      'the badge stays out of the name'
    );
    assert.equal(ledger.getAttribute('aria-describedby'), 'player-nav-badge-ext:downtime:ledger');
  });

  it('hides the Actor selection top bar only while a tab that owns the selection is shown', async () => {
    const { host, root } = await mountOnCompanionTab({ tabId: 'ledger', ownsActorSelection: true });
    assert.ok(!root.querySelector('.fabricate-app-topbar'), 'one character selector per window');

    host.props().onSelectTab('ext:downtime:board');
    await harness.setProps(host.props());
    assert.ok(Boolean(root.querySelector('.fabricate-app-topbar')), 'a sibling tab keeps the bar');
  });

  it('lets the companion select an owned actor, which reaches it through the remount', async () => {
    const { calls, host } = await mountOnCompanionTab();
    const { selectActor } = calls.mounts[0].context;

    assert.equal(selectActor('stranger'), false, 'an actor the user may not select is refused');
    assert.equal(selectActor(42), false, 'and so is a non-string id');
    await harness.setProps(host.props());
    assert.equal(calls.mounts.length, 1, 'a refusal changes nothing');

    assert.equal(selectActor('actor-7'), true);
    await harness.setProps(host.props());
    assert.equal(calls.mounts.at(-1).context.actorId, 'actor-7');
    assert.equal(calls.mounts.length, 2, 'through the existing remount');
  });

  it('refuses selectActor from a context whose mount has ended', async () => {
    const { calls, host } = await mountOnCompanionTab();
    const retired = calls.mounts[0].context.selectActor;

    host.props().onSelectTab('ext:downtime:ledger');
    await harness.setProps(host.props());
    assert.equal(retired('actor-7'), false, 'a retired mount selects nobody');
    assert.equal(calls.mounts.at(-1).context.selectActor('actor-7'), true, 'the live one can');

    host.props().onSelectTab('crafting');
    await harness.setProps(host.props());
    assert.equal(calls.mounts.at(-1).context.selectActor('actor-7'), false, 'nor after cleanup');
  });

  it('refuses selectActor once the window has disposed the shell', async () => {
    const { calls } = await mountOnCompanionTab();
    const { selectActor } = calls.mounts[0].context;
    harness.component.disposePlayerProvidersBeforeRemoval();
    assert.equal(selectActor('actor-7'), false, 'a closing window selects nobody');
  });

  it('selects through the real store during the companion first mount', async () => {
    const { createActorBarStore } = await harness.loadRuneModule(
      'src/ui/svelte/stores/actorBarStore.svelte.js'
    );
    const owned = [
      { id: 'a1', name: 'Aria', img: null },
      { id: 'a2', name: 'Borin', img: null },
    ];
    let persisted = 'a1';
    const actorBar = createActorBarStore({
      services: {
        listSelectableActors: () => owned,
        getSelectedActorId: () => persisted,
        setSelectedActorId: (id) => {
          persisted = id;
        },
        getGatheringConditions: () => null,
      },
    });
    const answers = [];
    const mounts = [];
    const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
    registry.publicApi.registerPlayerNavProvider({
      apiVersion: 1,
      id: 'downtime',
      tabs: [{ id: 'board', label: 'Board', icon: 'fas fa-b' }],
      mount({ context }) {
        mounts.push(context.actorId);
        answers.push(context.selectActor('stranger'), context.selectActor('a2'));
      },
    });
    const host = makeHost(registry, 'ext:downtime:board');
    const props = () => ({ ...host.props(), services: { ...host.props().services, actorBar } });
    await harness.mount(props());
    await harness.setProps(props());

    assert.deepEqual(answers.slice(0, 2), [false, true], 'refused, then selected, on first mount');
    assert.equal(actorBar.selectedActorId, 'a2', 'the real store holds the selection');
    assert.equal(persisted, 'a2', 'and persisted it');
    assert.deepEqual(mounts, ['a1', 'a2'], 'the companion is remounted once with the new actor');
  });
});
