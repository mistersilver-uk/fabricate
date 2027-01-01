<!-- Svelte 5 runes mode -->
<!--
  CraftingDetailPane is the closable pane a crafting recipe opens in, a labelled region named for
  the recipe it holds. Its close button sits in the pane's top-right corner, level with the
  header, and the top block leaves room for it. The run summary and its discovery notices come
  first when the caller has one, then the recipe's detail.

  Props: `name` (the recipe the pane holds, for its accessible name), `onClose` (the close button's
  callback), `narrow` (one pane shows at a time, so a labelled "Close recipe" button at the top-left
  replaces the corner button), `hasSummary` (whether the `summary` snippet has anything to draw,
  which it then draws at the top) and `children` (the detail). The pane
  draws nothing of its own when the caller does not mount it.
-->
<script>
  import { tick } from 'svelte';
  import Button from '../../components/Button.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let {
    name = '',
    onClose = null,
    narrow = false,
    hasSummary = false,
    summary = null,
    children = null,
  } = $props();

  let pane = $state(null);
  const closeControl = () => pane?.querySelector('[data-crafting-detail-close]');

  // Crossing the narrow width swaps one close control for the other; focus held on it follows.
  $effect.pre(() => {
    void narrow;
    const held = closeControl()?.contains(pane.ownerDocument.activeElement);
    if (held) tick().then(() => closeControl()?.focus());
  });
</script>

<div
  bind:this={pane}
  class="crafting-detail-pane"
  class:has-summary={hasSummary}
  class:is-narrow={narrow}
  role="region"
  aria-label={localize('FABRICATE.App.Crafting.Detail.PaneLabel', { name })}
  data-crafting-detail-pane
>
  {#if narrow}
    <div class="crafting-detail-pane-back">
      <Button
        role="ghost"
        icon="fas fa-times"
        data-crafting-detail-close=""
        onclick={() => onClose?.()}
      >
        {localize('FABRICATE.App.Crafting.Detail.CloseRecipe')}
      </Button>
    </div>
  {:else}
    <IconButton
      class="crafting-detail-pane-close"
      role="ghost"
      size="28"
      icon="fas fa-xmark"
      ariaLabel={localize('FABRICATE.App.Crafting.Detail.ClosePane')}
      data-crafting-detail-close=""
      onclick={() => onClose?.()}
    />
  {/if}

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
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .crafting-detail-pane :global(.crafting-detail-pane-close) {
    position: absolute;
    z-index: 1;
    top: 8px;
    right: 8px;
  }

  .crafting-detail-pane-back {
    flex: 0 0 auto;
    padding: var(--fab-space-2) var(--fab-space-4) 0;
  }

  /* The summary takes the height it needs up to just under half the pane, and scrolls beyond that;
     a long recipe below never squeezes it. */
  .crafting-detail-pane-summary {
    flex: 0 0 auto;
    max-height: 45%;
    overflow-y: auto;
    /* ratchet-exempt(design-system): derived, the 28px corner button and its 8px offset plus a 4px gap */
    padding: var(--fab-space-2) 40px 0 var(--fab-space-4);
  }

  .crafting-detail-pane.is-narrow .crafting-detail-pane-summary {
    padding-inline-end: var(--fab-space-4);
  }

  .crafting-detail-pane-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }

  /* With no summary above it, the header's own top row clears the corner button. */
  .crafting-detail-pane:not(.has-summary) .crafting-detail-pane-body :global([data-recipe-header]) {
    /* ratchet-exempt(design-system): derived, the 28px corner button and its 8px offset plus a 4px gap */
    padding-inline-end: 40px;
  }

  /* The labelled close button sits above the header, so nothing needs clearing. */
  .crafting-detail-pane.is-narrow .crafting-detail-pane-body :global([data-recipe-header]) {
    padding-inline-end: 0;
  }
</style>
