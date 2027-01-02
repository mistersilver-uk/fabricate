<script>
  // One titled Journal list section, at JournalListShell's own title geometry.
  import GcBlocks from './GcBlocks.svelte';
  let { s } = $props();
</script>

<section class="gc-section">
  <h3>{s.title}<span>({s.items.length})</span></h3>
  {#if s.items.length}<GcBlocks blocks={[{ t: 'rows', truncate: true, items: s.items }]} />
  {:else}<GcBlocks blocks={[{ t: 'text', text: s.empty }]} />{/if}
</section>

<style>
  .gc-section { display: flex; flex-direction: column; gap: var(--fab-space-2); padding: 0 var(--fab-space-2) var(--fab-space-3); }
  h3 { margin: 0; min-height: 30px; display: flex; align-items: center; font-size: 14px; font-weight: 700; color: var(--fab-text); }
  h3 span { margin-left: var(--fab-space-chip); font-size: 12px; font-weight: 600; color: var(--fab-text-muted); }
</style>
