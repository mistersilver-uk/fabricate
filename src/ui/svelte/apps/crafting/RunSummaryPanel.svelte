<!-- Svelte 5 runes mode -->
<!--
  RunSummaryPanel is the right-column body shown when the selected recipe has a
  just-completed / in-flight craft run. It is a compact, self-contained summary of
  the latest outcome with one action: "Craft another", which re-invokes store.craft for
  the same recipe, or "Continue in Journal" while the run has steps left. A visible/keyboard Back affordance returns to the shopping list. While
  `awardPending`, the outcome's reward still to pick is named, and `onOpenRun(runId)`
  opens that run in the Journal. The craft reply's `discoveries` each get a notice naming the item.
-->
<script>
  import Button from '../../components/Button.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Notice from '../../components/Notice.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import CraftButton from './CraftButton.svelte';
  import DiscoveryNotices from './DiscoveryNotices.svelte';
  import RollResultBox from './detail/RollResultBox.svelte';

  let {
    recipe = null,
    rollResult = null,
    awardPending = false,
    canCraft = true,
    // The recipe has left the listing (a spent one-use scroll), so it cannot be crafted again.
    gone = false,
    busy = false,
    onCraftAnother = null,
    onDismiss = null,
    onOpenRun = null,
  } = $props();

  const name = $derived(String(recipe?.name ?? ''));
  // The run has steps left, which the Journal continues; crafting again would start another run.
  const unfinished = $derived(rollResult?.terminal === false && Boolean(rollResult?.runId));
  const craftRefused = $derived(gone || canCraft !== true);
  const disabledReason = $derived.by(() => {
    if (gone) return localize('FABRICATE.App.Crafting.Run.RecipeGone');
    return craftRefused ? localize('FABRICATE.App.Crafting.Button.MissingMaterials') : '';
  });
</script>

<section class="crafting-run" data-crafting-run-summary>
  <header class="crafting-run-head">
    <p class="crafting-run-title">{localize('FABRICATE.App.Crafting.Run.Title')}</p>
    <Button role="ghost" data-crafting-run-dismiss="" onclick={() => onDismiss?.()}>
      <i class="fas fa-arrow-left" aria-hidden="true"></i>
      <span>{localize('FABRICATE.App.Crafting.Run.Dismiss')}</span>
    </Button>
  </header>

  <div class="crafting-run-recipe">
    <Medallion {...resolveCraftingArt(recipe?.img)} alt="" size={38} />
    <span class="crafting-run-recipe-name" title={name}>{name}</span>
  </div>

  <RollResultBox result={rollResult} />

  <DiscoveryNotices discoveries={rollResult?.discoveries} />

  {#if awardPending}
    <Notice
      tone="info"
      title={localize('FABRICATE.App.Crafting.Run.AwardPending')}
      detail={localize('FABRICATE.App.Crafting.Run.AwardPendingDetail')}
      action={{
        label: localize('FABRICATE.App.Crafting.Run.OpenJournal'),
        onClick: () => onOpenRun?.(rollResult.runId),
      }}
      data-crafting-award-pending=""
    />
  {/if}

  <div class="crafting-run-action">
    {#if unfinished}
      <Button
        role="ghost"
        fullWidth
        data-crafting-run-continue=""
        onclick={() => onOpenRun?.(rollResult.runId)}
      >
        <i class="fas fa-book-open" aria-hidden="true"></i>
        <span>{localize('FABRICATE.App.Crafting.Button.ContinueInJournal')}</span>
      </Button>
    {:else}
      <CraftButton
        label={localize('FABRICATE.App.Crafting.Button.CraftAnother')}
        disabled={craftRefused}
        {disabledReason}
        {busy}
        onCraft={() => onCraftAnother?.()}
      />
    {/if}
  </div>
</section>

<style>
  .crafting-run {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
    padding: var(--fab-space-4);
    box-sizing: border-box;
    overflow-y: auto;
  }

  .crafting-run-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .crafting-run-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  .crafting-run-recipe {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
  }

  .crafting-run-recipe-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  .crafting-run-action {
    margin-top: auto;
  }
</style>
