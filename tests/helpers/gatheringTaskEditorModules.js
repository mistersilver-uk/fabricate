/**
 * What a direct mount of `GatheringTaskEditView` compiles beyond the editor itself:
 * its tab strip and the tabs and cards under `gathering-task/`, its readiness module, and the
 * validation surface and row action its Validation tab reaches.
 */
import {
  CHOICE_GROUP_COMPILED_MODULES,
  KIND_MENU_COMPILED_MODULES,
} from './svelte-component-harness.js';

const PART = (name) => `src/ui/svelte/apps/manager/gathering-task/GatheringTask${name}.svelte`;

/** `.svelte` modules, leaves first; omitting one HANGS a mounted suite (# cancelled). */
export const GATHERING_TASK_EDITOR_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  // The Biomes card's rows.
  'src/ui/svelte/components/ListRow.svelte',
  // The component browser's tag typeahead.
  'src/ui/svelte/components/Typeahead.svelte',
  // The drop rules' list and the adder's Item drop zone.
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/components/SortableList.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  // The d100 Failure tab and its events-on-failure rows.
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskFailureTab.svelte',
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskFailureEvents.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  // The Resource node card's shared pool fields, its dice field and their captions.
  'src/ui/svelte/components/Caption.svelte',
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  'src/ui/svelte/apps/manager/gathering-task/NodePoolFields.svelte',
  // The Results tab's mode callout.
  'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte',
  // A Routed task's outcome list.
  'src/ui/svelte/components/RoutingOverview.svelte',
  // The Duration card's unit field, and the popover its other form opens.
  'src/ui/svelte/components/Popover.svelte',
  'src/ui/svelte/components/DurationField.svelte',
  // The Required tools card's picker rows, as the recipe Tools tab draws them.
  'src/ui/svelte/components/PickerRow.svelte',
  'src/ui/svelte/components/PickerRowAmount.svelte',
  'src/ui/svelte/components/PickerRowNameField.svelte',
  'src/ui/svelte/components/PickerRowRewardBody.svelte',
  'src/ui/svelte/components/ChoiceGroup.svelte',
  'src/ui/svelte/components/KindAdder.svelte',
  ...KIND_MENU_COMPILED_MODULES,
  ...CHOICE_GROUP_COMPILED_MODULES,
  'src/ui/svelte/apps/manager/recipe/DisclosureControls.svelte',
  'src/ui/svelte/apps/manager/recipe/DisclosureDialog.svelte',
  'src/ui/svelte/components/Modal.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeToolsSection.svelte',
  'src/ui/svelte/apps/manager/recipe/RecipeIngredientSetCard.svelte',
  // A drop rule's opened body: the shared modifier panel and its rule rows.
  'src/ui/svelte/components/RuleSentence.svelte',
  'src/ui/svelte/components/RuleRow.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/apps/manager/environment/GatheringModifierEditor.svelte',
  ...[
    'Card',
    'AvailabilityCard',
    'StaminaCard',
    'DurationCard',
    'CheckOverrideCard',
    'ToolsCard',
    'ConsumedCard',
    'NodesCard',
    'DropRuleNotes',
    'DropRows',
    'OverviewTab',
    'BiomesCard',
    'BiomeRow',
    'CheckModifiersCard',
    'AwardSteps',
    'ResultsTab',
    'SimpleResults',
    'RoutedResults',
    'HeldFailureNotice',
    'ValidationTab',
    'EditorTabs',
  ].map(PART),
]);

/** Plain modules the parts import. */
export const GATHERING_TASK_EDITOR_RAW_MODULES = Object.freeze([
  'src/ui/svelte/apps/manager/gathering-task/taskEditorLookups.js',
  // The Biomes card's reading of a task's biome check terms under its system's mode.
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskBiomeTerms.js',
  'src/systems/gatheringRules.js',
  'src/utils/exportVersion.js',
  'src/systems/gatheringResolutionMode.js',
  'src/systems/gatheringEventVisibility.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskCurrencyRows.js',
  'src/systems/gatheringCurrencyBlockers.js',
  'src/utils/objectPath.js',
  'src/config/currencyPresets.js',
  'src/systems/gatheringAwardableSets.js',
  'src/systems/currencyProfile.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringRoutedResultsModel.js',
  'src/systems/gatheringRoutedTierErrors.js',
  'src/ui/svelte/apps/manager/gathering-task/taskToolReferences.js',
  'src/ui/svelte/apps/manager/gathering-task/taskConsumedReferences.js',
  'src/models/consumedRequirements.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js',
  // The d100 Failure tab's routes, count and tie edits, and the ties as the save path keeps them.
  'src/ui/svelte/apps/manager/gathering-task/gatheringFailureTab.js',
  // The result cards' help line, with how a result becomes a choice.
  'src/ui/svelte/apps/manager/gathering-task/gatheringChoiceHint.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringFailureReadiness.js',
  'src/utils/gatheringFailureEvents.js',
  // The Drops tab's rule notes, read from the Rules tab's own rule definitions.
  'src/ui/svelte/apps/manager/gathering-task/gatheringDropRuleNotes.js',
  'src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js',
  // The Overview's switched-off callout copy, and the mode labels and results pairing it reads.
  'src/ui/svelte/apps/manager/gathering-task/gatheringSwitchOffCopy.js',
  'src/ui/svelte/apps/manager/gathering-settings/gatheringModeChangeWarning.js',
  'src/ui/svelte/apps/manager/gatheringModeOptions.js',
  'src/utils/fillPlaceholders.js',
  'src/ui/svelte/apps/manager/validationFocus.js',
  'src/ui/svelte/apps/manager/validationAnnouncement.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/systems/gatheringTaskModes.js',
  // Add node pool's copy of the system's node pool defaults.
  'src/systems/gatheringNodeConfig.js',
  'src/systems/gatheringPoolWriteKey.js',
  'src/ui/svelte/apps/manager/checks/checkModeCallout.js',
  'src/ui/svelte/apps/manager/checks/checksCopy.js',
  // The Duration card's reading of the stored value, and the unit field's value rules.
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskDurationModel.js',
  'src/utils/timeRequirement.js',
  'src/ui/svelte/components/durationFieldValue.js',
  'src/ui/svelte/util/recipeDuration.js',
  'src/ui/svelte/actions/followAnchor.js',
  'src/ui/svelte/actions/popoverFocus.js',
  'src/ui/svelte/util/itemSheetAccess.js',
  'src/utils/plainTextDescription.js',
  'src/models/toolAlternatives.js',
  'src/ui/managerObserverServices.js',
  'src/ui/svelte/actions/scrim.js',
  'src/ui/svelte/apps/manager/recipe/toolDisclosureSubject.js',
  'src/ui/svelte/apps/manager/recipe/toolRequirementRows.js',
  'src/ui/svelte/util/modalFocus.js',
  'src/ui/svelte/util/popoverLayout.js',
  // The drop rules adder's Item drop zone reads a drop's uuid.
  'src/ui/svelte/util/dropUtils.js',
  // A Progressive task's Award steps read their thresholds and award sentence as the rail does.
  'src/ui/svelte/apps/manager/gathering-task/gatheringProgressiveTryModel.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringResultWords.js',
  // The one rule whether a set may hold a choice group, which the result kinds offer reads.
  'src/systems/gatheringResultGroups.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTryModel.js',
  'src/ui/svelte/apps/manager/checks/checkTriggerSummary.js',
  'src/systems/gatheringProgressiveStages.js',
  'src/utils/complicationPlan.js',
  'src/utils/componentComplications.js',
  'src/utils/progressiveStageThresholds.js',
  'src/utils/randomId.js',
]);
