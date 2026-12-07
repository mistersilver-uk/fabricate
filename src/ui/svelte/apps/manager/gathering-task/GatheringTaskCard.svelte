<!--
  One gathering task editor card: the shared `<Card>` the resolution, stamina, check, node and
  result cards render through, opened by an `<h3>` title over an optional muted hint. `class`
  names the card; the rest spread carries the card's hooks.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';

  let { class: cardClass = '', title, hint = '', children, ...rest } = $props();
</script>

<!-- ratchet-exempt(design-system): the rest carries only each card's own data-* hooks -->
<InspectorCard class={['manager-task-editor-card', cardClass].filter(Boolean).join(' ')} {...rest}>
  <div class="manager-task-card-header">
    <div class="manager-task-drop-header-copy">
      <h3>{title}</h3>
      {#if hint}
        <p class="manager-muted">{hint}</p>
      {/if}
    </div>
  </div>
  {@render children?.()}
</InspectorCard>

<style>
  /* Layout only; the card draws its own box. `:global()` because `InspectorCard` writes it. */
  :global(.manager-task-editor-card) {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  :global(.manager-task-results-card .manager-recipe-results-section) {
    display: grid;
    gap: var(--fab-space-3);
  }
</style>
