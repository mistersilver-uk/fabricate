<!-- Svelte 5 runes mode -->
<!-- A run notice's evidence: an Iterative Attempt's ledger, the counters a contributing step start
     began with, each its own node (issue 3088), and the yields a verdict names. -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import ListRow from '../../components/ListRow.svelte';
  import AttemptLedger from './iterative/AttemptLedger.svelte';
  import StartedSentence from './iterative/StartedSentence.svelte';
  import { quantityText } from './runDetailPresentation.js';

  let { notice } = $props();

  const started = $derived(notice?.started ?? null);
</script>

{#if notice?.ledger}<AttemptLedger row={notice.ledger} />{/if}
{#if started}<p class="run-notice-started"><StartedSentence {started} /></p>{/if}
{#each notice?.yields ?? [] as item (item.id)}
  <ListRow
    name={item.name ?? ''}
    art={item.img ?? ''}
    quantity={quantityText(item.quantity, localize)}
  />
{/each}

<style>
  .run-notice-started {
    margin: 0;
  }
</style>
