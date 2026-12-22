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
  - The label and sub may shrink and cut with an ellipsis, so the cell holds in a narrow column.
-->
<script>
  import Avatar from './Avatar.svelte';
  import Medallion from './Medallion.svelte';
  import { identityCell } from '../util/dataTableCells.js';

  let { value = null } = $props();

  const identity = $derived(identityCell(value));
</script>

{#if identity}
  <span class="fabricate-data-table-identity" data-data-table-identity="">
    {#if identity.icon}
      <Medallion art={identity.art} icon={identity.icon} alt="" size={28} />
    {:else}
      <Avatar art={identity.art} name={identity.label} alt="" size={28} />
    {/if}
    <span class="fabricate-data-table-identity-text">
      <span class="fabricate-data-table-identity-label" title={identity.label}
        >{identity.label}</span
      >{#if identity.sub}{' '}<span class="fabricate-data-table-identity-sub" title={identity.sub}
          >{identity.sub}</span
        >{/if}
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

  .fabricate-data-table-identity-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;
  }

  .fabricate-data-table-identity-label,
  .fabricate-data-table-identity-sub {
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
