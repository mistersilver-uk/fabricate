<!-- ratchet-exempt(design-system): promoted at target by TreeTable becoming its second caller; the library specifies the run as a DataTable cell, not an entry -->
<!--
  `DataTable`'s and `TreeTable`'s chip run: a chip cell's chips, or a `DataTable` text cell's after its
  words, each a `row`-density `Chip`. An internal part of the two tables, whose docblocks own the value shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `chips` | `[{ text, tone, icon }]` | `[]` | Read by `chipsCell` in `util/dataTableCells.js`. |

  Invariants:
  - One chip draws the bare `Chip`, as the cell drew before it took a run; two or more sit in one
    span, 4px apart, wrapping onto further lines where the cell is too narrow, so the row grows past
    38px rather than clip a chip — pinned by `tests/components/data-table-cells-mounted.test.js`.
-->
<script>
  import Chip from './Chip.svelte';

  let { chips = [] } = $props();
</script>

{#if chips.length === 1}
  <Chip density="row" tone={chips[0].tone} icon={chips[0].icon}>{chips[0].text}</Chip>
{:else if chips.length > 1}
  <span class="fabricate-data-table-chips">
    {#each chips as chip, at (at)}<Chip density="row" tone={chip.tone} icon={chip.icon}
        >{chip.text}</Chip
      >{/each}
  </span>
{/if}

<style>
  .fabricate-data-table-chips {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-1);
    vertical-align: middle;
  }
</style>
