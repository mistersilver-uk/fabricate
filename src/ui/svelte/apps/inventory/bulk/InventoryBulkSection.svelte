<!-- Svelte 5 runes mode -->
<!--
  One titled list section inside the bulk panel.

  It authors no section chrome of its own: `.inventory-detail-section` is the shell's shared
  leaf, published by `InventoryDetailHeader` as an ancestor-guarded global and in scope here
  because the panel renders inside the shell, and the eyebrow is the shared `Kicker`, the same
  one the Info and Salvage bodies draw.

  The `<ul>` is owned here rather than by each caller so the list geometry (reset,
  column, 6px rhythm) has one owner across the queue, the blocked list, the yield
  preview and the report's three lists.

  Props:
   - title: the ALREADY-localized eyebrow.
   - titleTrailing: an optional snippet pinned to the RIGHT of that eyebrow, on the
     SAME line — the complication block's "N could fire" count. It is a prop rather
     than a second hand-rolled copy because `SalvageProgressiveBody` already draws
     exactly this ("Roll to resolve" / "1 of 3 recovered" beside its own body title,
     the salvage body hint), and a second site is what turns an idiom into a
     primitive. The trailing type is that hint's, a `Kicker`, so the two read as one
     treatment across the inspector rather than two that happen to agree.
   - note: an optional standing note under the title (the blocked list's "these are
     skipped automatically"), rendered before the list because it explains the
     whole section rather than any one row.
   - attrs: extra attributes for the `<section>` (its `data-` hook).
   - children: the `<li>` rows, normally `InventoryBulkRow` or a group card.
-->
<script>
  import Kicker from '../../../components/Kicker.svelte';

  let { title = '', titleTrailing = null, note = '', attrs = {}, children = null } = $props();
</script>

<section class="inventory-detail-section" {...attrs}>
  <!-- The eyebrow row is a wrapper the `Kicker`s sit in, so it keeps ONE shape whether or not
       a trailing slot is filled; the flex row is switched on only when there is a second
       thing to place. The trailing span is owned HERE rather than by the caller because the
       snippet's own elements carry the CALLER's style scope, so a rule keyed on them from
       this component would never match. -->
  <div
    class="bulk-section-title"
    class:has-trailing={titleTrailing != null}
    data-inventory-bulk-section-title
  >
    <Kicker as="span" size="9">{title}</Kicker>
    {#if titleTrailing}
      <span class="bulk-section-title-trailing">
        <Kicker as="span" size="9">{@render titleTrailing()}</Kicker>
      </span>
    {/if}
  </div>
  {#if note}
    <p class="bulk-section-note">{note}</p>
  {/if}
  <ul class="bulk-list">
    {@render children?.()}
  </ul>
</section>

<style>
  .bulk-section-title.has-trailing {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
  }

  /* `margin-left: auto` rather than `justify-content: space-between`, which would strand the
     title when the trailing slot is empty. */
  .bulk-section-title-trailing {
    margin-left: auto;
  }

  .bulk-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    margin: 0;
    padding: 0;
  }

  .bulk-section-note {
    margin: 0;
    font-size: 11px;
    font-weight: 400;
    line-height: 1.5;
    color: var(--fab-text-muted);
  }
</style>
