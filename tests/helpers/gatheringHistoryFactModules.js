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
  ...['SortableList', 'DiceTiles', 'RowDisclosure'].map(
    (name) => `src/ui/svelte/components/${name}.svelte`
  ),
  ...['checkEvidenceRows', 'countEvidenceRows', 'countDiceTiles', 'htmlEscape'].map(
    (name) => `src/ui/presenters/${name}.js`
  ),
  'src/systems/checkModifierRouter.js',
  'src/ui/presenters/itemDetailsKeys.js',
  'src/ui/svelte/apps/crafting/itemDetailsContext.js',
]);
