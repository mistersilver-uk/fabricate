/**
 * What a direct mount of the gathering task editor's Results rail compiles beyond the player
 * preview's closure: the shared try-out roll, its Preview-as picker over `SearchablePopover`, the
 * Routed body and the plain modules they read. Omitting one HANGS a mounted suite.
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
    `${TASK}GatheringTaskRoutedTryBody.svelte`,
    `${TASK}GatheringTaskTryRoll.svelte`,
    GATHERING_TASK_RESULTS_RAIL_PATH,
  ]),
]);

export const GATHERING_TASK_RESULTS_RAIL_RAW_MODULES = Object.freeze([
  ...new Set([
    ...GATHERING_TASK_PLAYER_PREVIEW_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/apps/manager/checks/checkPreview.js',
    'src/ui/svelte/apps/manager/checks/previewActorId.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringRoutedResultsModel.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringRoutedTryModel.js',
    'src/ui/svelte/apps/manager/gathering-task/gatheringTaskTryModel.js',
    'src/utils/fillPlaceholders.js',
  ]),
]);
