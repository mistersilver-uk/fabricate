/**
 * What a direct mount of the gathering task editor's Results rail compiles beyond the player
 * preview's closure: the shared try-out roll, its Preview-as picker over `SearchablePopover`, the
 * Routed, d100 and Progressive bodies, d100's Failure reading and failed-attempt card, and the
 * plain modules they read. Omitting one HANGS a mounted suite.
 */
import {
  GATHERING_TASK_PLAYER_PREVIEW_COMPILED_MODULES,
  GATHERING_TASK_PLAYER_PREVIEW_RAW_MODULES,
} from './gatheringTaskPlayerPreviewModules.js';
import {
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
} from './svelte-component-harness.js';

const TASK = 'src/ui/svelte/apps/manager/gathering-task/';

export const GATHERING_TASK_RESULTS_RAIL_PATH = `${TASK}GatheringTaskResultsRail.svelte`;

export const GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES = Object.freeze([
  ...new Set([
    ...GATHERING_TASK_PLAYER_PREVIEW_COMPILED_MODULES,
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/checks/PreviewAsPicker.svelte',
    'src/ui/svelte/components/Caption.svelte',
    'src/ui/svelte/components/FactList.svelte',
    'src/ui/svelte/components/FactRow.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Meter.svelte',
    `${TASK}GatheringTaskD100Chances.svelte`,
    `${TASK}GatheringTaskD100FailureRail.svelte`,
    `${TASK}GatheringTaskD100TryBody.svelte`,
    `${TASK}GatheringTaskFailedPlayerCard.svelte`,
    `${TASK}GatheringTaskProgressiveLadder.svelte`,
    `${TASK}GatheringTaskRoutedTiers.svelte`,
    `${TASK}GatheringTaskRoutedTryBody.svelte`,
    'src/ui/svelte/components/OutcomeLadder.svelte',
    'src/ui/svelte/components/DetailsButton.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    `${TASK}GatheringTaskTryRoll.svelte`,
    GATHERING_TASK_RESULTS_RAIL_PATH,
  ]),
]);

export const GATHERING_TASK_RESULTS_RAIL_RAW_MODULES = Object.freeze([
  ...new Set([
    ...GATHERING_TASK_PLAYER_PREVIEW_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/apps/manager/checks/checkPreview.js',
    'src/ui/svelte/apps/manager/checks/checkTriggerSummary.js',
    'src/ui/svelte/apps/manager/complicationVocabularies.js',
    'src/ui/model/complicationSummary.js',
    'src/systems/characterPrerequisites.js',
    'src/utils/craftingCheckExpression.js',
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/apps/manager/checks/previewActorId.js',
    'src/ui/svelte/apps/gathering/gatheringRoutedLadder.js',
    'src/ui/svelte/util/essenceTint.js',
    'src/ui/svelte/util/formatDuration.js',
    'src/systems/foundryCalendar.js',
    `${TASK}gatheringD100FailurePreview.js`,
    `${TASK}gatheringD100TryModel.js`,
    `${TASK}gatheringFailedAttemptCard.js`,
    'src/models/consumedRequirements.js',
    'src/models/toolAlternatives.js',
    'src/ui/svelte/actions/watchOverflow.js',
    `${TASK}gatheringFailureTab.js`,
    `${TASK}gatheringRoutedRefusalCaptions.js`,
    'src/systems/gatheringRoutedGroups.js',
    'src/ui/svelte/util/foundryLocalize.js',
    `${TASK}gatheringProgressiveTryModel.js`,
    `${TASK}gatheringResultWords.js`,
    'src/systems/currencyProfile.js',
    'src/systems/gatheringProgressiveStages.js',
    'src/utils/complicationPlan.js',
    'src/utils/componentComplications.js',
    'src/utils/progressiveStageThresholds.js',
    'src/ui/svelte/util/draftId.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringRoutedResultsModel.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringRoutedTryModel.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTryModel.js',
    'src/utils/fillPlaceholders.js',
  ]),
]);
