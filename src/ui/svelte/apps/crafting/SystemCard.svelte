<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the workshop's crafting-system card, ListRow's card layout filled with a system's picture, words and count; not a primitive for other screens -->
<!--
  SystemCard is one crafting system on the workshop's Crafting systems shelf: its picture (a glyph
  when it has none), its name, its description and how many of its recipes are craftable. Opening
  it opens the library filtered to that system.

  Props: `system` (`{ id, name, description, img, craftable, total }`); callback `onOpen(id)`.
-->
<script>
  import ListRow from '../../components/ListRow.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { system, onOpen = null } = $props();

  const counts = $derived(
    localize('FABRICATE.App.Crafting.Workshop.SystemCounts', {
      craftable: system?.craftable ?? 0,
      total: system?.total ?? 0,
    })
  );
  const description = $derived(String(system?.description ?? ''));
</script>

{#snippet thumb()}
  <Medallion art={system?.img ?? ''} icon="fas fa-layer-group" alt="" size={44} />
{/snippet}

{#snippet meta()}
  <span class="workshop-system-words" data-workshop-system-words>{description}</span>
{/snippet}

<ListRow
  layout="card"
  name={String(system?.name ?? '')}
  truncateName
  class="workshop-card"
  data-system-id={String(system?.id ?? '')}
  onOpen={() => onOpen?.(system?.id)}
  openProps={{ class: 'workshop-card-open', 'aria-label': `${system?.name ?? ''}, ${counts}` }}
  leading={thumb}
  meta={description ? meta : null}
>
  <span class="workshop-system-counts" data-workshop-system-counts>{counts}</span>
</ListRow>

<style>
  .workshop-system-words {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .workshop-system-counts {
    font-size: 11px;
    color: var(--fab-text-muted);
  }
</style>
