<!-- Svelte 5 runes mode -->
<!-- A run notice's evidence: an Iterative Attempt's ledger, a contributing step start's sentence with
     each started counter as its own node (issue 3088), and the yields a verdict names. -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import ListRow from '../../components/ListRow.svelte';
  import AttemptLedger from './iterative/AttemptLedger.svelte';
  import { quantityText } from './runDetailPresentation.js';

  let { notice } = $props();

  const started = $derived(notice?.started ?? null);
</script>

{#if notice?.ledger}<AttemptLedger row={notice.ledger} />{/if}
{#if started}<p class="run-notice-started" data-iterative-started-with="">
    {started.before}{#each started.rows as row (row.counterId)}{row.lead}<span
        data-start-part={row.parts ? row.counterId : undefined}>{row.text}</span
      >{/each}{started.after}
  </p>{/if}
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
