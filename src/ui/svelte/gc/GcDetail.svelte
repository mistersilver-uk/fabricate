<script>
  // A Journal-shaped detail: the app's PlayerDetailHeader over the blocks, at RunDetail's padding.
  import PlayerDetailHeader from '../apps/PlayerDetailHeader.svelte';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import GcBlocks from './GcBlocks.svelte';
  let { d } = $props();
</script>

<article class="gc-detail">
  <header class="gc-detail-header">
    <PlayerDetailHeader name={d.title} art={d.art} icon="fas fa-hammer">
      {#snippet meta()}{#each d.facts ?? [] as f}<span data-header-fact>{f}</span>{/each}{/snippet}
      {#snippet chips()}{#each d.chips ?? [] as c}<Chip density="list" tone={c.tone ?? 'neutral'} icon={c.icon ?? ''}>{c.label}</Chip>{/each}{/snippet}
    </PlayerDetailHeader>
    <div class="gc-detail-actions">
      {#each d.actions ?? [] as a}<Button role={a.role ?? 'neutral'} size="34" icon={a.icon ?? ''} disabled={a.disabled} onclick={a.onClick}>{a.label}</Button>{/each}
    </div>
  </header>
  <GcBlocks blocks={d.blocks} />
</article>

<style>
  .gc-detail { display: flex; flex-direction: column; gap: var(--fab-space-4); min-width: 0; padding: var(--fab-space-4) var(--fab-space-6); }
  .gc-detail-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: var(--fab-space-3); }
  .gc-detail-header :global([data-header-fact] + [data-header-fact]::before) { content: '·'; margin-right: var(--fab-space-2); }
  .gc-detail-actions { display: flex; gap: var(--fab-space-2); }
</style>
