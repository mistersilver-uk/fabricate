/** The module lists the mounted Journal view needs, shared by the suites that mount it. */
import { LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  PLAYER_APP_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  ITERATIVE_ATTEMPT_RAW_MODULES,
  OUTCOME_LADDER_RAW_MODULES,
  WORKPIECE_VIEW_COMPILED_MODULES,
  WORKPIECE_VIEW_RAW_MODULES,
} from './svelte-component-harness.js';

const component = (name) => `src/ui/svelte/components/${name}.svelte`;

/** The options `createMountedComponentHarness` takes to mount `JournalView.svelte`. */
export function journalViewHarnessOptions(repoRoot, tmpPrefix) {
  return {
    repoRoot,
    tmpPrefix,
    rawModules: [
      // The Workpiece view an active iterative run draws.
      ...WORKPIECE_VIEW_RAW_MODULES,
      'src/ui/svelte/util/rollPromptOrigin.js',
      // A candidate and its slot tile keep focus across a pending command.
      'src/ui/svelte/util/focusWhenEnabled.js',
      ...SEARCHABLE_POPOVER_RAW_MODULES,
      ...ITERATIVE_ATTEMPT_RAW_MODULES,
      ...LOCALIZE_OR_RAW_MODULES,
      ...STATUS_TONE_RAW_MODULES,
      ...OUTCOME_LADDER_RAW_MODULES,
      'src/ui/svelte/util/listReorderAnnouncement.js',
      'src/ui/svelte/util/formatDuration.js',
      'src/ui/presenters/worldTimeLabel.js',
      // The shared authority-refusal wording the Journal panels and stores read.
      'src/ui/presenters/journalRunReasons.js',
      'src/systems/foundryCalendar.js',
      'src/ui/presenters/runStageAnchor.js',
      'src/ui/svelte/apps/journal/journalRunStatus.js',
      'src/ui/svelte/apps/journal/historyPresentation.js',
      // A reward row's glyph.
      'src/ui/presenters/resultKindGlyphs.js',
      'src/ui/svelte/apps/journal/runStateNotice.js',
      // The award face's rows.
      'src/ui/presenters/awardChoiceRows.js',
      'src/ui/svelte/apps/journal/runDetailPresentation.js',
      // The roll line signs an executed margin with the shared formatter.
      'src/utils/checkAdjustmentFormat.js',
      'src/utils/scalars.js',
      'src/ui/svelte/apps/journal/stageHeading.js',
      'src/ui/svelte/apps/journal/runRecovery.js',
      // The run kinds the store filters by and the kind filter draws and counts.
      'src/ui/svelte/util/journalRunKinds.js',
      // The real store the kind filter drives, and its raw closure.
      'src/ui/presenters/additionalDicePrompt.js',
      'src/systems/additionalDiceReach.js',
      'src/utils/fillPlaceholders.js',
      'src/utils/localizeWithFallback.js',
      'src/systems/countEvaluation.js',
      'src/systems/countTriggerReach.js',
      'src/systems/normalize/checkEvaluation.js',
      'src/systems/checkEvaluation.js',
      'src/systems/expressionReader.js',
      'src/systems/checkTarget.js',
    ],
    runeModules: [
      'src/ui/svelte/stores/browseListing.svelte.js',
      'src/ui/svelte/stores/iterativeAttempt.svelte.js',
      'src/ui/svelte/stores/iterativeAttemptMemory.svelte.js',
      'src/ui/svelte/stores/iterativeMaterialPicks.svelte.js',
      'src/ui/svelte/stores/journalStore.svelte.js',
    ],
    compiledModules: [
      ...WORKPIECE_VIEW_COMPILED_MODULES,
      ...SELECT_COMPILED_MODULES,
      ...PLAYER_APP_COMPILED_MODULES,
      'src/ui/svelte/components/SearchField.svelte',
      ...PAGINATION_COMPILED_MODULES,
      'src/ui/svelte/components/IconButton.svelte',
      component('Button'),
      component('RunActionBar'),
      component('SlotTile'),
      component('ChoiceOptionList'),
      component('SlotRow'),
      'src/ui/svelte/components/Stepper.svelte',
      component('EssencePool'),
      component('RunProgress'),
      'src/ui/svelte/components/StageBars.svelte',
      component('StageNav'),
      component('StageCard'),
      'src/ui/svelte/components/ListRow.svelte',
      'src/ui/svelte/components/YieldScale.svelte',
      'src/ui/svelte/components/OutcomeLadder.svelte',
      'src/ui/svelte/components/InspectorCard.svelte',
      'src/ui/svelte/apps/journal/JournalCard.svelte',
      'src/ui/svelte/apps/journal/JournalListShell.svelte',
      'src/ui/svelte/components/FactRow.svelte',
      'src/ui/svelte/apps/journal/RunCard.svelte',
      'src/ui/svelte/apps/journal/ActiveRunsList.svelte',
      'src/ui/svelte/components/LogList.svelte',
      'src/ui/svelte/apps/journal/HistoryList.svelte',
      'src/ui/svelte/apps/journal/StepDetails.svelte',
      'src/ui/svelte/components/Chip.svelte',
      'src/ui/svelte/components/RadioCardGroup.svelte',
      'src/ui/svelte/apps/journal/TimeRemainingBox.svelte',
      'src/ui/svelte/apps/journal/ActionsPanel.svelte',
      'src/ui/svelte/apps/journal/RunDetail.svelte',
      'src/ui/svelte/apps/journal/GatheringYieldPreview.svelte',
      'src/ui/svelte/apps/journal/RunSummary.svelte',
      'src/ui/svelte/apps/journal/StageFutureInputs.svelte',
      'src/ui/svelte/apps/journal/RunAwardChoice.svelte',
      'src/ui/svelte/apps/journal/HistoricalRunDetail.svelte',
      'src/ui/svelte/apps/journal/RecoveryEvidence.svelte',
      'src/ui/svelte/apps/journal/ThisRun.svelte',
      // The run-type multi-select and the box its rows draw.
      'src/ui/svelte/components/SelectionCheckbox.svelte',
      'src/ui/svelte/apps/journal/JournalKindFilter.svelte',
      'src/ui/svelte/apps/journal/JournalView.svelte',
    ],
    rootClass: 'fabricate-app',
    componentPath: 'src/ui/svelte/apps/journal/JournalView.svelte',
  };
}
