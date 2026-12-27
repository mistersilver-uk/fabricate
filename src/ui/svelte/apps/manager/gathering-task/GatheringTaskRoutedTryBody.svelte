<!-- Svelte 5 runes mode -->
<!--
  A Routed task's try-out roll, read through the one router: the outcome the total reached and
  the result set it awards, or why it awards nothing. An outcome no set is assigned to, or one
  several share, is refused before it costs anything and never reads as awarding.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `reading` | `routedTryReading`'s answer | required | `{ rows, note }`; the chip is drawn by the shared roll. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import FactList from '../../../components/FactList.svelte';
  import FactRow from '../../../components/FactRow.svelte';

  let { reading } = $props();
</script>

<FactList data-gathering-task-try-routed="">
  {#each reading.rows as row (row.id)}
    <FactRow
      icon={row.icon}
      label={row.label}
      value={row.value}
      danger={row.danger === true}
      data-gathering-task-try-fact={row.id}
    />
  {/each}
</FactList>
{#if reading.note}
  <Caption text={reading.note} data-gathering-task-try-note="" />
{/if}
