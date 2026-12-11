<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of `Chip` rows that the import report and the Publish modal share; it adds no visual vocabulary of its own -->
<!--
  The manager's list of reported document references: each row names its owner and shows the
  reference value in a mono chip that wraps anywhere, led by a kind chip when the row carries one.
  The import report and the Publish modal both render their references through it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rows` | `{ key, owner, reference, kindLabel?, kindTone? }[]` | `[]` | already localized; `key` is unique in the list |

  Invariants:
  - Each row carries `data-reference-row`, and its reference chip `data-reference-ref`.
-->
<script>
  import Chip from '../../components/Chip.svelte';

  let { rows = [] } = $props();
</script>

<ul class="manager-reference-rows">
  {#each rows as row (row.key)}
    <li class="manager-reference-row" data-reference-row>
      {#if row.kindLabel}
        <Chip tone={row.kindTone ?? ''} density="row" data-reference-kind>{row.kindLabel}</Chip>
      {/if}
      <span class="manager-reference-owner">{row.owner}</span>
      <Chip mono class="manager-reference-ref" data-reference-ref>{row.reference}</Chip>
    </li>
  {/each}
</ul>

<style>
  .manager-reference-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .manager-reference-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* A real basis: a reference too long to share the line wraps below the owner, never squeezing it. */
  .manager-reference-owner {
    flex: 1 1 10rem;
    min-width: 0;
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    overflow-wrap: anywhere;
  }

  /* The reference is a `Chip`, so this component's scoping hash is not on it. */
  .manager-reference-row :global(.manager-reference-ref) {
    max-width: 100%;
    overflow-wrap: anywhere;
    word-break: break-all;
  }
</style>
