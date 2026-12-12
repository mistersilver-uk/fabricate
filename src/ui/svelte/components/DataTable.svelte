<!--
  The library's `<DataTable>`: records compared down columns, under a visible `<caption>` stating
  `heading` and `count`, with the shipped pager when `perPage` is set. A row is selected by a pointer
  click on the `<tr>` or by focus entering a control in it (`selectedKey` + `onSelectRow`), and is
  never focusable itself. `rowData(row)` spreads on each `<tr>` and `rowAction` runs on it.

  `hint` is a second caption line, outside the table's accessible name, that describes the table
  through `aria-describedby`. `footer` is a snippet drawn inside the frame after the scroll container
  and, when `perPage > 0`, after the pager. `pagerDensity` is the pager's `density`, `default` or
  `compact`, and any other value reads `default`; a compact pager closes the frame as its `edge`.

  `paginationLabels` is `{ ariaLabel, navLabel, perPageAriaLabel }`, resolved strings the pager names
  its region, its nav and its page-size group by; a blank or missing one keeps the pager's default.

  `count` may be a string such as "4 of 36 characters"; `total` is then the pager's numeric row total
  (default: `count` when a number, else `rows.length`;
  only a null or undefined `total` falls back, so `0` is a total).

  `rowTone(row)` answers `''`, `info` or `danger`, and writes `is-tone-info` or `is-tone-danger` on
  that row's `<tr>`; any other answer writes nothing, so a caller passing none renders as before. A
  toned row takes the tone's soft ground and a 3px first-cell bar in its border colour, drawn as
  the selected row's bar is; a selected row's face wins. The tone never states the state alone.
-->
<script>
  import EmptyState from './EmptyState.svelte';
  import Pagination from './Pagination.svelte';
  import { localizeOr } from '../util/localizeOr.js';

  let {
    columns = [],
    rows = [],
    rowKey,
    heading = '',
    count = null,
    total = null,
    search = undefined,
    hint = '',
    footer = undefined,
    cell = undefined,
    sort = null,
    onSort = null,
    page = 0,
    perPage = 0,
    perPageOptions = undefined,
    onPageChange = () => {},
    onPerPageChange = () => {},
    pagerDensity = 'default',
    paginationLabels = {},
    loading = false,
    error = '',
    empty = null,
    selectedKey = '',
    onSelectRow = null,
    rowData = () => ({}),
    rowTone = () => '',
    rowAction = () => {},
    class: extraClass = '',
    ...rest
  } = $props();

  const id = $props.id();
  const classes = $derived(
    ['fabricate-data-table', onSelectRow ? 'is-selectable' : '', extraClass]
      .filter(Boolean)
      .join(' ')
  );
  const shownCount = $derived(count ?? rows.length);
  const pagerTotal = $derived(total ?? (typeof count === 'number' ? count : rows.length));
  const phase = $derived.by(() => {
    if (loading) return 'loading';
    if (error) return 'error';
    return rows.length > 0 ? 'rows' : 'empty';
  });

  function direction(column) {
    return sort?.key === column.key ? sort.dir : '';
  }

  function ariaSort(column) {
    if (!column.sortable || !onSort) return undefined;
    return { asc: 'ascending', desc: 'descending' }[direction(column)] ?? 'none';
  }

  const ALIGN_CLASSES = Object.freeze({ center: 'is-align-center', end: 'is-align-end' });
  const ROW_TONES = new Set(['info', 'danger']);

  function toneOf(row) {
    const tone = rowTone(row);
    return ROW_TONES.has(tone) ? tone : '';
  }

  function cellClass(base, column) {
    return [base, ALIGN_CLASSES[column.align] ?? '', column.mono ? 'is-mono' : '']
      .filter(Boolean)
      .join(' ');
  }
</script>

{#snippet content(row, column, index)}
  {#if cell}{@render cell(row, column, index)}{:else}{row?.[column.key] ?? ''}{/if}
{/snippet}

<div class={classes} {...rest}>
  <div class="fabricate-data-table-scroll">
    <table
      class="fabricate-data-table-table"
      aria-labelledby={`${id}-heading ${id}-count`}
      aria-describedby={hint ? `${id}-hint` : undefined}
      aria-busy={loading || undefined}
    >
      <caption class="fabricate-data-table-caption">
        <span class="fabricate-data-table-caption-line">
          <span class="fabricate-data-table-heading" id={`${id}-heading`}>{heading}</span>
          <span class="fabricate-data-table-count" id={`${id}-count`}>{shownCount}</span>
          {#if search}<span class="fabricate-data-table-search">{@render search()}</span>{/if}
        </span>
        {#if hint}<span class="fabricate-data-table-hint" id={`${id}-hint`}>{hint}</span>{/if}
      </caption>
      {#if phase === 'rows'}
        <colgroup>
          {#each columns as column (column.key)}<col style:width={column.width} />{/each}
        </colgroup>
        <thead>
          <tr class="fabricate-data-table-head-row">
            {#each columns as column (column.key)}
              <th
                scope="col"
                class={cellClass('fabricate-data-table-head', column)}
                aria-label={column.ariaLabel || undefined}
                aria-sort={ariaSort(column)}
              >
                {#if column.sortable && onSort}
                  <button
                    type="button"
                    class="fabricate-data-table-sort"
                    class:is-sorted={direction(column) !== ''}
                    data-keyboard-focus="true"
                    onclick={() =>
                      onSort({
                        key: column.key,
                        dir: direction(column) === 'asc' ? 'desc' : 'asc',
                      })}
                    >{column.label}<i
                      class={`fas ${direction(column) === 'desc' ? 'fa-caret-down' : 'fa-caret-up'}`}
                      aria-hidden="true"
                    ></i></button
                  >
                {:else}{column.label}{/if}
              </th>
            {/each}
          </tr>
        </thead>
      {/if}
      <tbody>
        {#if phase === 'rows'}
          {#each rows as row, index (rowKey(row, index))}
            {@const selected = selectedKey !== '' && rowKey(row, index) === selectedKey}
            {@const tone = toneOf(row)}
            <!-- Never focusable: a focusable row is invisible to Foundry's
                 `KeyboardManager#hasFocus`, so focus entering a cell's control selects it instead. -->
            <tr
              {...rowData(row)}
              class="fabricate-data-table-row"
              class:is-selected={selected}
              class:is-tone-info={tone === 'info'}
              class:is-tone-danger={tone === 'danger'}
              use:rowAction={row}
              onclick={onSelectRow ? () => onSelectRow(row) : undefined}
              onfocusin={onSelectRow && !selected ? () => onSelectRow(row) : undefined}
            >
              {#each columns as column (column.key)}
                {#if column.rowHeader}
                  <th scope="row" class={cellClass('fabricate-data-table-cell', column)}
                    >{@render content(row, column, index)}</th
                  >
                {:else}
                  <td class={cellClass('fabricate-data-table-cell', column)}
                    >{@render content(row, column, index)}</td
                  >
                {/if}
              {/each}
            </tr>
          {/each}
        {:else}
          <tr class="fabricate-data-table-status-row">
            <td class="fabricate-data-table-status" colspan={Math.max(1, columns.length)}>
              {#if phase === 'loading'}
                <p role="status">{localizeOr('FABRICATE.Common.Picker.Loading', 'Loading…')}</p>
              {:else if phase === 'error'}
                <p role="alert">{error}</p>
              {:else}
                <EmptyState
                  icon={empty?.icon ?? ''}
                  title={empty?.title ?? ''}
                  hint={empty?.hint ?? ''}>{@render empty?.action?.()}</EmptyState
                >
              {/if}
            </td>
          </tr>
        {/if}
      </tbody>
    </table>
  </div>
  {#if perPage > 0}
    <Pagination
      totalCount={pagerTotal}
      pageSize={perPage}
      pageIndex={page}
      pageSizeOptions={perPageOptions}
      {onPageChange}
      onPageSizeChange={onPerPageChange}
      density={pagerDensity === 'compact' ? 'compact' : 'default'}
      edge={pagerDensity === 'compact'}
      ariaLabel={paginationLabels?.ariaLabel ?? ''}
      navLabel={paginationLabels?.navLabel ?? ''}
      perPageAriaLabel={paginationLabels?.perPageAriaLabel ?? ''}
    />
  {/if}
  {#if footer}<div class="fabricate-data-table-footer">{@render footer()}</div>{/if}
</div>

<style>
  /* Global, so the root and every caller's HTML stay as they were: a scoped rule would add its hash class to the dynamic root. */
  :global(.fabricate-data-table .fabricate-data-table-hint) {
    display: block;
    margin-top: var(--fab-space-1);
    color: var(--fab-text-muted);
    font-size: 11.5px;
    font-weight: 400;
    line-height: 1.4;
  }

  /* A toned row: the tone's soft ground, and its border colour as the first cell's 3px bar, drawn as
     the selected row's accent bar is, so nothing moves; a selected row keeps its own face. */
  :global(
    .fabricate-data-table
      .fabricate-data-table-row.is-tone-info:not(.is-selected)
      > .fabricate-data-table-cell
  ) {
    background: var(--fab-info-soft);
  }

  :global(
    .fabricate-data-table
      .fabricate-data-table-row.is-tone-danger:not(.is-selected)
      > .fabricate-data-table-cell
  ) {
    background: var(--fab-danger-soft);
  }

  :global(
    .fabricate-data-table
      .fabricate-data-table-row:is(.is-tone-info, .is-tone-danger):not(.is-selected)
      > .fabricate-data-table-cell:first-child
  ) {
    position: relative;
  }

  :global(
    .fabricate-data-table
      .fabricate-data-table-row:is(.is-tone-info, .is-tone-danger):not(.is-selected)
      > .fabricate-data-table-cell:first-child::before
  ) {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    /* ratchet-exempt(design-system): a toned row's first-cell bar is drawn in the tone's border colour */
    background: var(--fab-info-border);
  }

  :global(
    .fabricate-data-table
      .fabricate-data-table-row.is-tone-danger:not(.is-selected)
      > .fabricate-data-table-cell:first-child::before
  ) {
    /* ratchet-exempt(design-system): a toned row's first-cell bar is drawn in the tone's border colour */
    background: var(--fab-danger-border);
  }

  /* Inside the frame, below the scroll container and the pager, on the pager's own band. */
  :global(.fabricate-data-table .fabricate-data-table-footer) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    padding: var(--fab-space-2) var(--fab-space-3);
    border-top: 1px solid var(--fab-border);
    background: var(--fab-bg-1);
  }
</style>
