<!-- Svelte 5 runes mode -->
<!--
  ProgressiveBody renders a progressive recipe: a multi-step craft where each
  attempt advances the run. The body shows the inputs/outputs IO table plus a
  progressive note; the craft button advances the next step (the run-summary panel
  on the right surfaces an in-flight run). Shared composition lives in
  RecipeBodyShell.

  Its stage list is the shared `SortableList`, each row a `ProgressiveStageRow`
  with the per-stage complication band mounted as its body in the `forecast`
  tense, and only that tense. Crafting is forecast-only, and that is a property
  of crafting rather than an omission: the fired record is defined on the salvage RUN
  record and the immediate crafting path writes none, so there is nothing to mark and no
  crafting stage ever claims a complication fired. `CraftingListingBuilder`'s own
  `_buildProgressiveStages` says the same at the point it attaches the forecast. Inventing
  a second carrier for a tense no prototype draws here is out of scope.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import SortableList from '../../../components/SortableList.svelte';
  import RecipeBodyShell from './RecipeBodyShell.svelte';
  import IoSection from './IoSection.svelte';
  import IoTable from './IoTable.svelte';
  import ProgressiveOrderNote from './ProgressiveOrderNote.svelte';
  import ProgressiveStageBand from './ProgressiveStageBand.svelte';
  import ProgressiveStageRow, {
    stageLabel,
    stageRowClass,
    stageRowData,
  } from './ProgressiveStageRow.svelte';

  let {
    recipe = null,
    selectedSetId = null,
    craftability = null,
    onChoose = null,
    onChooseOption = null,
    // The ordered stage list, already reconciled against the player's stored
    // order by craftingStore. Ordering lives in the store, not here: this component
    // renders what it is given.
    progressiveStages = [],
    canReorderStages = true,
    stageAnnouncement = '',
    onReorderStage = null,
    onReorderStageSettled = null,
    // "Use GM's order": whether the drawn order differs from the GM's, whether a craft is in
    // flight, and the reset, all from the store through `RecipeDetail`.
    stageOrderCustom = false,
    stageOrderBusy = false,
    onResetStageOrder = null,
    // The requirement rail's interaction state, spread straight onto
    // IoTable. One cohesive value rather than eight props threaded through four
    // bodies; `{}` renders a read-only rail with no chooser.
    rail = {},
  } = $props();

  const stages = $derived(Array.isArray(progressiveStages) ? progressiveStages : []);
</script>

<div data-recipe-mode="progressive">
  <p class="crafting-progressive-hint" data-recipe-section="progressive-hint">
    <i class="fas fa-list-ol" aria-hidden="true"></i>
    {localize('FABRICATE.App.Crafting.Detail.ProgressiveHint')}
  </p>
  <RecipeBodyShell {recipe} {selectedSetId} {onChoose}>
    {#snippet results()}
      <!-- The ordered stage list REPLACES the generic IoTable here. A progressive
           recipe's output is not a flat set: one roll is spent DOWN this list, so the
           order is the whole point and a table cannot express it. The list sits in an Outcomes card. IoTable remains the
           fallback only when a recipe has no stages (an unconfigured progressive
           recipe), so the inputs half of the body still renders something. -->
      {#if stages.length > 0}
        <IoSection label={localize('FABRICATE.App.Crafting.Detail.OutcomesTitle')} group="outcomes">
          <!-- Keyed on the recipe, so a list never speaks the previous recipe's pending sentence. -->
          {#key recipe?.id}
            <SortableList
              items={stages}
              itemLabel={stageLabel}
              numbered
              reorderable={canReorderStages}
              alwaysOpen
              rowClass={stageRowClass}
              rowData={(stage) => stageRowData(stage, canReorderStages)}
              announcement={stageAnnouncement}
              onReorder={(index, target) => onReorderStage?.(index, target)}
              onReorderSettled={() => onReorderStageSettled?.()}
              data-recipe-section="progressive-stages"
            >
              {#snippet row(stage)}<ProgressiveStageRow {stage} />{/snippet}
              {#snippet body(stage)}<ProgressiveStageBand {stage} tense="forecast" />{/snippet}
            </SortableList>
          {/key}
          <ProgressiveOrderNote
            canReorder={canReorderStages}
            isCustom={stageOrderCustom}
            busy={stageOrderBusy}
            text={localize('FABRICATE.App.Crafting.Detail.StageOrderYours')}
            onReset={onResetStageOrder}
          />
        </IoSection>
      {:else}
        <IoTable {craftability} result={recipe?.result} {onChooseOption} {...rail} />
      {/if}
    {/snippet}
  </RecipeBodyShell>
</div>

<style>
  .crafting-progressive-hint {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin: 0 0 var(--fab-space-3);
    font-size: 12px;
    color: var(--fab-text-muted);
  }
</style>
