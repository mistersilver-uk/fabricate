<!-- Svelte 5 runes mode -->
<!--
  CraftingDetailPane is the closable pane a crafting recipe opens in, a labelled region named for
  the recipe it holds. Its close button sits in the pane's top-right corner, level with the
  header, and the top block leaves room for it. The run summary and its discovery notices come
  first when the caller has one, then the recipe's detail.

  Props: `name` (the recipe the pane holds, for its accessible name), `onClose` (the close button's
  callback), `hasSummary` (whether the `summary` snippet has anything to draw, which it then draws at
  the top) and `children` (the detail). The pane
  draws nothing of its own when the caller does not mount it.
-->
<script>
  import IconButton from '../../components/IconButton.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { name = '', onClose = null, hasSummary = false, summary = null, children = null } = $props();
</script>

<div
  class="crafting-detail-pane"
  class:has-summary={hasSummary}
  role="region"
  aria-label={localize('FABRICATE.App.Crafting.Detail.PaneLabel', { name })}
  data-crafting-detail-pane
>
  <IconButton
    class="crafting-detail-pane-close"
    role="ghost"
    size="28"
    icon="fas fa-xmark"
    ariaLabel={localize('FABRICATE.App.Crafting.Detail.ClosePane')}
    data-crafting-detail-close=""
    onclick={() => onClose?.()}
  />

  {#if summary && hasSummary}
    <div class="crafting-detail-pane-summary">
      {@render summary()}
    </div>
  {/if}

  {#if children}
    <div class="crafting-detail-pane-body">
      {@render children()}
    </div>
  {/if}
</div>

<style>
  .crafting-detail-pane {
    --crafting-pane-close-inset: calc(28px + var(--fab-space-3));
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .crafting-detail-pane :global(.crafting-detail-pane-close) {
    position: absolute;
    z-index: 1;
    top: var(--fab-space-2);
    right: var(--fab-space-2);
  }

  /* The summary fills about two fifths of the pane at most and scrolls beyond that. */
  .crafting-detail-pane-summary {
    flex: 0 1 auto;
    max-height: 45%;
    overflow-y: auto;
    padding: var(--fab-space-2) var(--crafting-pane-close-inset) 0 var(--fab-space-4);
  }

  .crafting-detail-pane-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }

  /* With no summary above it, the header's own top row clears the corner button. */
  .crafting-detail-pane:not(.has-summary) .crafting-detail-pane-body :global([data-recipe-header]) {
    padding-inline-end: var(--crafting-pane-close-inset);
  }
</style>
