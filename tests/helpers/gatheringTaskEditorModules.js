/**
 * What a direct mount of `GatheringTaskEditView` compiles beyond the editor itself:
 * its tab strip and the tabs and cards under `gathering-task/`, its readiness module, and the
 * validation surface and row action its Validation tab reaches.
 */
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
  // The drop rules card's table, and the component browser's tag typeahead.
  'src/ui/svelte/components/DataTable.svelte',
  'src/ui/svelte/components/Typeahead.svelte',
  // The Resource node card's shared pool fields, its dice field and their captions.
  'src/ui/svelte/components/Caption.svelte',
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  'src/ui/svelte/apps/manager/gathering-task/NodePoolFields.svelte',
  // The Results tab's mode callout.
  'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte',
  // The Duration card's unit field, and the popover its other form opens.
  'src/ui/svelte/components/Popover.svelte',
  'src/ui/svelte/components/DurationField.svelte',
  ...[
    'Card',
    'AvailabilityCard',
    'StaminaCard',
    'DurationCard',
    'CheckOverrideCard',
    'RequiredToolsCard',
    'NodesCard',
    'ComponentBrowserCard',
    'DropCell',
    'DropsCard',
    'OverviewTab',
    'BiomesCard',
    'CheckModifiersCard',
    'ResultsTab',
    'ValidationTab',
    'EditorTabs',
  ].map(PART),
]);

/** Plain modules the parts import. */
export const GATHERING_TASK_EDITOR_RAW_MODULES = Object.freeze([
  'src/ui/svelte/apps/manager/gathering-task/taskEditorLookups.js',
  'src/systems/gatheringRules.js',
  'src/utils/exportVersion.js',
  'src/systems/gatheringResolutionMode.js',
  'src/systems/gatheringEventVisibility.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js',
  'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js',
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
  'src/ui/svelte/util/popoverLayout.js',
]);
