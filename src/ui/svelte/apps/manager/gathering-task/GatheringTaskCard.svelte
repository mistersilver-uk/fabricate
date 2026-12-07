<!--
  One gathering task editor card: the shared `<Card>` the resolution, stamina, check, node and
  result cards render through, headed by its own title and optional note. `class` names the card;
  the rest spread carries the card's hooks.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';

  let { class: cardClass = '', title, hint = '', children, ...rest } = $props();
</script>

{#snippet heading()}{title}{/snippet}
{#snippet note()}{hint}{/snippet}

<!-- ratchet-exempt(design-system): the rest carries only each card's own data-* hooks -->
<InspectorCard class={cardClass} title={heading} note={hint ? note : undefined} {...rest}>
  <div class="manager-task-card-body">{@render children?.()}</div>
</InspectorCard>

<style>
  /* Layout only; the card draws its own box and head. */
  .manager-task-card-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
    margin-top: var(--fab-space-3);
  }

  .manager-task-card-body > :global(.manager-recipe-results-section) {
    display: grid;
    gap: var(--fab-space-3);
  }
</style>
