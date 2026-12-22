<!--
  `DataTable`'s identity cell: a 28px tile, then the label at weight 600 over a muted `sub` line.
  An internal part with one caller; `DataTable`'s docblock owns the cell's value shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ label, sub, art, icon }` | `null` | Read by `identityCell` in `util/dataTableCells.js`: no label draws nothing. An `icon` marks a record, drawn as a `Medallion` of its `art`, else the glyph; without one the tile is an `Avatar` of its `art`, else the label's initials. |

  Invariants:
  - The tile is decoration (`alt=""`, its glyph and initials hidden), so the label and sub, one space
    apart, are the cell's text and an identity row header button's name
    (`data-table-identity-mounted.test.js`).
  - The label and sub add nothing to the column's min-content: they ask their full width where the
    table has it, and cut with an ellipsis, the full text kept as `title`, before the column falls
    below its `minWidth`; without a floor the column may narrow to the tile.
  - Art that cannot draw falls back: `identityCell` drops a video path, and an image that fails to
    load (its `error`, caught in the capture phase, since it does not bubble) draws the initials or
    the glyph until `art` names another path.
-->
<script>
  import Avatar from './Avatar.svelte';
  import Medallion from './Medallion.svelte';
  import { identityCell } from '../util/dataTableCells.js';

  let { value = null } = $props();

  const identity = $derived(identityCell(value));
  let failed = $state('');
  const art = $derived(identity && identity.art !== failed ? identity.art : '');

  // A new path clears the failure, so a path that failed is tried again once `art` returns to it.
  $effect.pre(() => {
    if (identity?.art !== failed) failed = '';
  });

  // An image that has drawn is not failed: the error is a late one, from a path already replaced.
  function fallBack({ target }) {
    if (!(target instanceof HTMLImageElement) || target.naturalWidth > 0) return;
    failed = target.getAttribute('src') ?? '';
  }
</script>

{#if identity}
  <span class="fabricate-data-table-identity" data-data-table-identity="" onerrorcapture={fallBack}>
    {#if identity.icon}
      <Medallion {art} icon={identity.icon} alt="" size={28} />
    {:else}
      <Avatar {art} name={identity.label} alt="" size={28} />
    {/if}
    <span class="fabricate-data-table-identity-text">
      <span class="fabricate-data-table-identity-label" title={identity.label}
        >{identity.label}</span
      >
      {#if identity.sub}
        <span class="fabricate-data-table-identity-sub" title={identity.sub}>{identity.sub}</span>
      {/if}
    </span>
  </span>
{/if}

<style>
  .fabricate-data-table-identity {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
    max-width: 100%;
    min-width: 0;
    vertical-align: middle;
    text-align: start;
  }

  /* One track from nothing to the longest line: the lines add nothing to the column's min-content, so
     the column gives way to its floor and the lines cut, yet ask their full width wherever it is free. */
  .fabricate-data-table-identity-text {
    display: grid;
    grid-template-columns: minmax(0, max-content);
    min-width: 0;
    line-height: 1.3;
  }

  .fabricate-data-table-identity-label,
  .fabricate-data-table-identity-sub {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fabricate-data-table-identity-label {
    color: var(--fab-text);
    font-size: 12px;
    font-weight: 600;
  }

  .fabricate-data-table-identity-sub {
    color: var(--fab-text-muted);
    font-size: 11px;
    font-weight: 400;
  }
</style>
