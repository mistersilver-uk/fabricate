<!-- A `Shelf` of buttons whose count the page changes, for `shelf-rendered.test.js`. -->
<script>
  import Shelf from '../../../src/ui/svelte/components/Shelf.svelte';

  let {
    count = $bindable(0),
    itemWidth = 200,
    hint = 'Yours to open',
    onViewAll = undefined,
  } = $props();

  const items = $derived(Array.from({ length: count }, (_, at) => ({ id: `item-${at}` })));

  export function setCount(next) {
    count = next;
  }
</script>

{#snippet card(entry)}
  <button type="button" class="card" data-item={entry.id}>{entry.id}</button>
{/snippet}

<Shelf title="Crafting systems" {hint} {items} {itemWidth} {onViewAll} item={card} />
