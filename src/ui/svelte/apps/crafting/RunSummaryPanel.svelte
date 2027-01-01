<!-- Svelte 5 runes mode -->
<!--
  RunSummaryPanel is the card at the top of the crafting details pane, shown when a recipe has a
  just-completed / in-flight craft run. It is a compact, self-contained summary of
  the latest outcome with one action: "Craft another", which re-invokes store.craft for
  the same recipe, or "Continue in Journal" while the run has steps left. A visible/keyboard
  dismiss button hides the summary. While
  `awardPending`, the outcome's reward still to pick is named, and `onOpenRun(runId)`
  opens that run in the Journal. The craft reply's `discoveries` each get a notice naming the item.
-->
<script>
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Button from '../../components/Button.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Notice from '../../components/Notice.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import { withRollPromptOrigin } from '../../util/rollPromptOrigin.js';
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
  const craftLabel = $derived(
    busy
      ? localize('FABRICATE.App.Crafting.Button.Crafting')
      : craftRefused && disabledReason
        ? disabledReason
        : localize('FABRICATE.App.Crafting.Button.CraftAnother')
  );
</script>

<InspectorCard class="crafting-run" data-crafting-run-summary="">
  {#snippet title()}{localize('FABRICATE.App.Crafting.Run.Title')}{/snippet}
  {#snippet trailing()}
    <Button role="ghost" data-crafting-run-dismiss="" onclick={() => onDismiss?.()}>
      <i class="fas fa-xmark" aria-hidden="true"></i>
      <span>{localize('FABRICATE.App.Crafting.Run.DismissSummary')}</span>
    </Button>
  {/snippet}

  <div class="crafting-run-body">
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
        <Button
          role="ghost"
          fullWidth
          data-crafting-run-craft-another=""
          data-crafting-run-craft-another-disabled={craftRefused || busy ? 'true' : 'false'}
          disabled={craftRefused && !busy}
          {busy}
          title={craftLabel}
          ariaLabel={craftLabel}
          onclick={(event) => withRollPromptOrigin(event, () => onCraftAnother?.())}
        >
          {#if busy}
            <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
            <span>{localize('FABRICATE.App.Crafting.Button.Crafting')}</span>
          {:else}
            <i class="fas fa-hammer" aria-hidden="true"></i>
            <span>{localize('FABRICATE.App.Crafting.Button.CraftAnother')}</span>
          {/if}
        </Button>
      {/if}
    </div>
  </div>
</InspectorCard>

<style>
  .crafting-run-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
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
    margin-top: var(--fab-space-1);
  }
</style>
