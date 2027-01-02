<script>
  // The one dialog group checks add: on your own, or with others. Rolls use the app's own RollPrompt.
  import Modal from '../components/Modal.svelte';
  import Button from '../components/Button.svelte';
  import { withRollPromptOrigin } from '../util/rollPromptOrigin.js';
  import GcBlocks from './GcBlocks.svelte';
  import { gc } from './gc.js';
  import { modalView } from './groupViews.js';
  const view = $derived(modalView());
</script>

{#if view}
  <Modal open title={view.title} subtitle={view.subtitle} width="500px" footerLayout="end" closeOnOutsideClick={false} onClose={() => (gc.modal = null)}>
    {#snippet body()}<div class="gc-modal"><GcBlocks blocks={view.blocks} /></div>{/snippet}
    {#snippet footer()}{#each view.footer as a}<Button role={a.role ?? 'neutral'} size="38" icon={a.icon ?? ''} disabled={a.disabled} onclick={(e) => withRollPromptOrigin(e, a.onClick)}>{a.label}</Button>{/each}{/snippet}
  </Modal>
{/if}

<style>
  .gc-modal { display: flex; flex-direction: column; gap: var(--fab-space-4); min-height: 0; overflow-y: auto; color: var(--fab-text); }
  .gc-modal > :global(*) { flex: none; }
</style>
