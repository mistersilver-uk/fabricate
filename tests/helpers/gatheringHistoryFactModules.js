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
