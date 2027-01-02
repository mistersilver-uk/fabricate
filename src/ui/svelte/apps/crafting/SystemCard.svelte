<!-- Svelte 5 runes mode -->
<!--
  SystemCard is one crafting system on the workshop's Crafting systems shelf: its picture (a glyph
  when it has none) beside its name and description, and how many of its recipes are craftable. A
  system with no description says so in muted words. Opening it opens the library filtered to that
  system.

  Props: `system` (`{ id, name, description, img, craftable, total }`); callback `onOpen(id)`.
-->
<script>
  import Medallion from '../../components/Medallion.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import WorkshopCard from './WorkshopCard.svelte';

  let { system, onOpen = null } = $props();

  const counts = $derived(
    localize('FABRICATE.App.Crafting.Workshop.SystemCounts', {
      craftable: system?.craftable ?? 0,
      total: system?.total ?? 0,
    })
  );
  const description = $derived(String(system?.description ?? ''));
  const name = $derived(String(system?.name ?? ''));
</script>

{#snippet art()}
  <Medallion art={system?.img ?? ''} icon="fas fa-layer-group" alt="" size={56} />
{/snippet}

{#snippet words()}
  <span class="workshop-system-words" class:is-none={!description} data-workshop-system-words>
    {description || localize('FABRICATE.App.Crafting.Workshop.Systems.NoDescription')}
  </span>
  <span class="workshop-system-counts" data-workshop-system-counts>{counts}</span>
{/snippet}

<WorkshopCard
  {name}
  label={`${name}, ${counts}`}
  onOpen={() => onOpen?.(system?.id)}
  {art}
  {words}
  data-system-id={String(system?.id ?? '')}
/>

<style>
  .workshop-system-words {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 12px;
    color: var(--fab-text-secondary);
  }

  .workshop-system-words.is-none {
    color: var(--fab-text-muted);
  }

  .workshop-system-counts {
    display: block;
    margin-top: var(--fab-space-1);
    font-size: 11px;
    color: var(--fab-text-muted);
  }
</style>
