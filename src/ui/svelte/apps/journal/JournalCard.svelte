<!-- Svelte 5 runes mode -->
<!--
  JournalCard is the titled card for the Journal's right column (RecentResults, AboutThisRun,
  WhatToExpect, JournalTips). It draws its box through the shared InspectorCard and its title
  as a Kicker, so the right-column cards do not each paste the same chrome. The body is
  supplied as children.
-->
<script>
  import Kicker from '../../components/Kicker.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';

  let { kind = '', title = '', children } = $props();
</script>

<InspectorCard data-journal-card={kind}>
  <div class="journal-card-body">
    {#if title !== ''}
      <!--
        `h3` is one of the three `as` hosts `Kicker` takes, so this card's heading keeps its place
        in the document outline.
      -->
      <Kicker as="h3">{title}</Kicker>
    {/if}
    {@render children?.()}
  </div>
</InspectorCard>

<style>
  .journal-card-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
