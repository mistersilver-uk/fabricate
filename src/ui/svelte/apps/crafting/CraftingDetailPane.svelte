<!-- Svelte 5 runes mode -->
<!--
  CraftingDetailPane is the closable pane a crafting recipe opens in. It holds a close button, then
  the run summary and its discovery notices when the caller has one, then the recipe's detail.

  Props: `onClose` (the close button's callback), `summary` (an optional snippet drawn at the top)
  and `children` (the detail). The pane draws nothing of its own when the caller does not mount it.
-->
<script>
  import IconButton from '../../components/IconButton.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { onClose = null, summary = null, children = null } = $props();
</script>

<div class="crafting-detail-pane" data-crafting-detail-pane>
  <div class="crafting-detail-pane-bar">
    <IconButton
      role="ghost"
      size="28"
      icon="fas fa-xmark"
      ariaLabel={localize('FABRICATE.App.Crafting.Detail.ClosePane')}
      data-crafting-detail-close=""
      onclick={() => onClose?.()}
    />
  </div>

  {#if summary}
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
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .crafting-detail-pane-bar {
    display: flex;
    justify-content: flex-end;
    padding: var(--fab-space-2) var(--fab-space-2) 0;
  }

  .crafting-detail-pane-summary {
    flex: 0 0 auto;
    max-height: 60%;
    overflow-y: auto;
    padding: 0 var(--fab-space-4);
  }

  .crafting-detail-pane-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }
</style>
