<!-- Svelte 5 runes mode -->
<!--
  The Preview's Produced card (`ui-entity-editors` § Iterative Recipe Preview): what each ended
  step's selected result set produces, as authored, on every face. A choice group reads its caption
  over its members, and a multi-step recipe names each row's step.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `produced` | the model's `produced` | required | `{ title, items, empty }`. |
-->
<script>
  import EmptyState from '../../../../../components/EmptyState.svelte';
  import InspectorCard from '../../../../../components/InspectorCard.svelte';
  import ListRow from '../../../../../components/ListRow.svelte';

  let { produced } = $props();

  /** A row's members, then its step. */
  const detailOf = (item) =>
    [(item.members ?? []).map((member) => member.text).join(' · '), item.sub]
      .filter(Boolean)
      .join(' · ');
</script>

<InspectorCard data-iterative-preview-produced="">
  {#snippet title()}{produced.title}{/snippet}
  {#if produced.items.length > 0}
    <div class="iterative-preview-produced">
      {#each produced.items as item (item.id)}
        <ListRow
          name={item.text}
          art={item.img ?? ''}
          icon={item.glyph || 'fas fa-box'}
          quantity={item.kind === 'component' || item.members ? null : item.amount || null}
          detail={detailOf(item)}
        />
      {/each}
    </div>
  {:else}
    <EmptyState inline hint={produced.empty} />
  {/if}
</InspectorCard>

<style>
  .iterative-preview-produced {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }
</style>
