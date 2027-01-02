<!-- Svelte 5 runes mode -->
<!--
  The Checks Studio's "Changed elsewhere" Notice (#3847): a setting the GM edited was also changed
  elsewhere, so a save holds it back. It sits at the top of the main column, above the section
  tabs, on every Checks route, and names the check, the setting, its section and both values. One
  choice settles every held setting: Use theirs (the main act) or Keep mine. Neither writes.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `clash` | the route model's `checksClash`, or null | `null` | null draws nothing |

  Invariants:
  - A warning `Notice`, not blocking: `role="status"`, announced politely once when it appears;
    focus does not move to it.
  - After a choice the Notice leaves and focus goes to the editor's selected section tab, or to its
    panel where no tab is drawn, never to Save, which may now be disabled.
-->
<script>
  import { tick } from 'svelte';

  import Notice from '../../../components/Notice.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  import { checksClashNotice } from './checksClashCopy.js';

  let { clash = null } = $props();

  let host = $state(null);
  const copy = $derived(clash ? checksClashNotice(clash, localizeOr) : null);

  async function choose(pick) {
    const editor = host?.closest('[data-checks-editor]');
    pick();
    await tick();
    const target =
      editor?.querySelector('[role="tab"][aria-selected="true"]') ??
      editor?.querySelector('[role="tabpanel"]');
    target?.focus();
  }
</script>

{#snippet rows()}
  <ul class="manager-checks-clash-rows" data-checks-clash-rows>
    {#each copy.rows as row (row)}
      <li>{row}</li>
    {/each}
  </ul>
{/snippet}

{#if copy}
  <div class="manager-checks-clash" bind:this={host}>
    <Notice
      tone="warning"
      icon="fas fa-code-compare"
      title={copy.title}
      detail={copy.detail}
      action={{ ...copy.useTheirs, onClick: () => choose(() => clash.useTheirs()) }}
      secondAction={{ ...copy.keepMine, onClick: () => choose(() => clash.keepMine()) }}
      evidence={copy.rows.length > 0 ? rows : undefined}
      data-checks-clash-notice={clash.partial ? 'partial' : 'held'}
    />
  </div>
{/if}

<style>
  /* The editor's grid is tabs over workspace; with tabs drawn, the Notice takes a row above them. */
  :global(
    .fabricate-manager
      .manager-environment-edit-view:has(> .manager-checks-clash):has(> [data-checks-sections])
  ) {
    grid-template-rows: auto auto minmax(0, 1fr);
  }

  .manager-checks-clash-rows {
    margin: 0;
    padding-inline-start: var(--fab-space-4);
    font-variant-numeric: tabular-nums;
  }
</style>
