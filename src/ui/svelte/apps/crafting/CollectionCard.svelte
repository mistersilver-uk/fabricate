<!-- Svelte 5 runes mode -->
<!--
  CollectionCard is one collection on the workshop's My collections shelf: its mark and name, the
  pictures of its first five recipes, and how many of them are craftable, or that it holds none.
  Opening it opens the collection's page.

  Props: `collection` (a `collectionTiles` entry); callback `onOpen(id)`.
-->
<script>
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { localize } from '../../util/foundryBridge.js';
  import WorkshopCard from './WorkshopCard.svelte';

  let { collection, onOpen = null } = $props();

  const THUMBS = 5;
  const name = $derived(String(collection?.name ?? ''));
  const counts = $derived(
    collection?.total > 0
      ? localize('FABRICATE.App.Crafting.Workshop.SystemCounts', {
          craftable: collection.craftable,
          total: collection.total,
        })
      : localize('FABRICATE.App.Crafting.Workshop.Collections.TileEmpty')
  );
  const thumbs = $derived((collection?.recipes ?? []).slice(0, THUMBS));
</script>

{#snippet art()}
  <Medallion icon={collection?.icon} tint={collection?.colour} size={26} />
{/snippet}

{#snippet words()}
  {#if thumbs.length > 0}
    <span class="workshop-collection-thumbs" aria-hidden="true">
      {#each thumbs as recipe (recipe.id)}
        {@const tile = resolveCraftingArt(recipe.img)}
        <Medallion art={tile.art} icon={tile.icon} alt="" size={26} />
      {/each}
    </span>
  {/if}
  <span class="workshop-collection-counts" data-workshop-collection-counts>{counts}</span>
{/snippet}

<WorkshopCard
  {name}
  label={`${name}, ${counts}`}
  onOpen={() => onOpen?.(collection?.id)}
  {art}
  {words}
  data-workshop-collection={String(collection?.id ?? '')}
/>

<style>
  .workshop-collection-thumbs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
    margin-top: var(--fab-space-1);
  }

  .workshop-collection-counts {
    display: block;
    margin-top: var(--fab-space-1);
    font-size: 11px;
    color: var(--fab-text-muted);
  }
</style>
