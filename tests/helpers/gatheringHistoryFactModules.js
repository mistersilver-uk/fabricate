/**
 * The modules a mounted Journal record needs beside `HistoricalRunDetail` for a finished gathering
 * run's facts: its Routed check rows, its Progressive steps in the shared stage rows, and their
 * presenter. The harness adds them wherever that component is listed.
 */
export const GATHERING_HISTORY_FACT_MODULES = Object.freeze([
  'src/ui/svelte/apps/journal/gatheringHistoryFacts.js',
  'src/ui/svelte/apps/journal/GatheringHistorySteps.svelte',
  'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  ...['SortableList', 'DiceTiles', 'RowDisclosure', 'Caption'].map(
    (name) => `src/ui/svelte/components/${name}.svelte`
  ),
  ...[
    'checkEvidenceRows',
    'rolledRow',
    'checkDiceLine',
    'countEvidenceRows',
    'countDiceTiles',
    'htmlEscape',
  ].map((name) => `src/ui/presenters/${name}.js`),
  'src/systems/checkModifierRouter.js',
  'src/ui/presenters/itemDetailsKeys.js',
  'src/ui/svelte/apps/crafting/itemDetailsContext.js',
]);

/**
 * The reader `RunJournalBuilder` projects a gathering run's facts through, and what it imports
 * that the Journal's yield modules do not already list. The harness adds them beside the builder.
 */
export const GATHERING_RUN_FACT_MODULES = Object.freeze([
  'src/ui/presenters/gatheringRunFacts.js',
  'src/ui/presenters/checkDisplay.js',
  'src/ui/presenters/countDiceTiles.js',
  'src/systems/checkModifierRouter.js',
  'src/systems/gatheringEventVisibility.js',
  'src/systems/gatheringFailureSettlement.js',
  'src/systems/gatheringEffectRunner.js',
  'src/systems/gatheringPoolWriteKey.js',
  'src/systems/gatheringRichStateInternals.js',
  'src/systems/gatheringRules.js',
  'src/systems/gatheringResolutionMode.js',
  'src/systems/runLifecycleState.js',
]);

// The last attempt's outcome under the task header: its summary and the presenter it reads through.
export const ATTEMPT_OUTCOME_MODULES = Object.freeze([
  'src/systems/runLifecycleState.js',
  'src/ui/svelte/apps/gathering/GatheringRollSummary.svelte',
  'src/ui/svelte/apps/gathering/gatheringOutcomeFacts.js',
  'src/ui/presenters/worldTimeLabel.js',
  'src/ui/svelte/apps/journal/historyPresentation.js',
  'src/ui/svelte/apps/crafting/detail/AwardPill.svelte',
  'src/ui/svelte/components/FactRow.svelte',
  'src/utils/ingredientOptionLeaves.js',
  'src/ui/presenters/allOfLabel.js',
  'src/ui/presenters/resultKindGlyphs.js',
  'src/ui/svelte/apps/journal/runDetailPresentation.js',
  'src/utils/checkAdjustmentFormat.js',
  'src/utils/scalars.js',
  'src/ui/presenters/allOfJoin.js',
  'src/systems/countEvaluation.js',
  'src/systems/checkEvaluation.js',
  'src/systems/checkTarget.js',
  'src/systems/expressionReader.js',
  'src/systems/normalize/checkEvaluation.js',
  ...GATHERING_HISTORY_FACT_MODULES,
]);

// Gathering's target rule and what it reads: the task's placed biome check term and its rule.
export const GATHERING_CHECK_TARGET_MODULES = Object.freeze([
  'src/systems/gatheringCheckTarget.js',
  'src/systems/gatheringBiomeCheckTerm.js',
  'src/systems/gatheringResolutionMode.js',
  'src/systems/gatheringRules.js',
  'src/systems/gatheringEventVisibility.js',
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
]);

// The Routed router every reader of a tier's sets shares, and its closure.
export const ROUTED_ROUTER_MODULES = Object.freeze([
  'src/systems/gatheringRoutedGroups.js',
  ...['routedOutcomeKeywords', 'failureResultPolicy'].map((name) => `src/utils/${name}.js`),
]);
