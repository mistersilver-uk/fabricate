<!-- A shelf whose items are wells, standing in for a caller's cards; each well's words are the row's items. -->
<script>
  import Well from '../../../../src/ui/svelte/components/Well.svelte';

  let { component: Specimen, props = {} } = $props();

  function ignore() {}
</script>

{#snippet card(entry)}
  <Well>{entry.name}</Well>
{/snippet}

<Specimen {...props} item={card} onViewAll={ignore} />
