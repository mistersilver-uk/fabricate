<!--
  The library's `<DataTable>`: records compared down columns, under a visible `<caption>` stating `heading` and
  `count`, with the shipped pager when `perPage` is set. A row is selected by a pointer click on the `<tr>` or by
  focus entering a control in it (`selectedKey` + `onSelectRow(row)`), and is never focusable itself; with no `cell`
  snippet, a `rowHeader` text or identity cell draws as a button carrying `aria-current`, the keyboard path to
  selection. A row's `data` spreads on its `<tr>` as attributes, and `rowAction` runs on it. `rowKey` names the field
  keying each row, or is a function `(row, index)`.

  A column's `cell` is `text` (default), `chip`, `figure`, `progress`, `identity` or `actions`, read from
  `row[column.key]`: a chip is `{ text, tone, icon }` or its text, drawn as `Chip` on a tone a companion may pass, or
  an array of them drawn as a wrapping run (`DataTableChips`); a figure is drawn end-aligned in the mono face; actions
  are `[{ id, label, ariaLabel, icon, role, disabled, disabledReason, description }]`, one with an `icon` drawn as a
  28px `IconButton` named by `ariaLabel`, else `label`, and one without as a 28px `Button` showing `label`, named by
  `ariaLabel` where given. A disabled action is `unavailable`, so it stays focusable, `disabledReason` its
  description, and its tooltip the label then the reason on an icon; an available one's `description` describes it.
  Each action is described by its row's header cell too, and a repeat of an earlier action's `String(id)` is dropped.
  A press calls `onCellAction(rowKey, actionId)`, and neither a press nor focus in an actions cell selects the row.
  Each action button's id is `idStem` (default an instance id), the encoded row key and the encoded action id, joined
  by `-` (`util/dataTableCells.js`). Any other column draws the `cell` snippet when passed, else the text: a value or
  `{ text, chip }`, the chip read as a chip cell's and drawn after the words, a row header's button and the column's
  sorting unchanged. A text column's `muted: true` inks its words in the muted ink, and a value's `sub` is a muted
  second line. `onRowsDrawn(keys)` gets every drawn row's key in order, in a microtask after the flush that drew a
  mount's rows or changed which rows are drawn or their order, outside any effect; `[]` while no row is drawn.

  A progress cell `{ bars: [{ label, value, tone, tag }], more, empty }` draws up to three bars, then "+N more",
  worded by the column's `moreTemplate` (`{count}` is N), else localized English. An identity cell `{ label, sub, art,
  icon }` is drawn by `DataTableIdentity`. The table sorts nothing: a sortable progress or identity column's order is
  the caller's. A column's `hideBelow` (480, 640, 900, 1024) stops drawing it while the box the table scrolls in is
  narrower, never the row header or the first column, and the table then fills its box; its `minWidth` is a floor the
  table scrolls to keep, which a hidden column does not.

  `empty` is `{ icon, title, hint, action }` for the Empty panel; `action` is a snippet, or a `{ label, icon }` drawn
  as a `Button` there, as filtered lists draw Clear search; its press calls `onEmptyAction()`, with a label and
  handler. `hint` is a second caption line, outside the table's accessible name, that describes the table through
  `aria-describedby`. `footer` is a snippet drawn inside the frame after the scroll container and, when `perPage > 0`,
  after the pager. `pagerDensity` is the pager's `density`, `default` or `compact`, and any other value reads
  `default`; a compact pager closes the frame as its `edge`. `pagerPersistent: true` draws the pager however few rows
  there are, as `Pagination`'s `persistent`, and `pagerShowPage: true` its compact "Page 1 of 3" label, as `showPage`;
  only `true` counts for either. `headingHidden: true` keeps the heading and count as the table's name and draws
  neither.

  `fill: true` takes the height of the box the table is placed in, which must have one: its rows scroll under a header
  on an opaque ground, the pager and footer stay at the bottom, and the scroll box is a region named as the table and
  a Tab stop only while it overflows.

  Copy: `paginationLabels` is `{ ariaLabel, navLabel, perPageAriaLabel, previousLabel, nextLabel, perPageLabel,
  rangeTemplate, pageTemplate }`, the pager's own copy, a blank or missing one keeping the pager's default;
  `sortLabels` is `{ ascending, descending }`, a sortable header's description of the order its press applies, drawn
  only where given; `actionsLabel` names an actions column's header where the column states no `label` or `ariaLabel`.
  Every other word localizes through the `APP_LOCALIZER` context, else the English. `count` may be a string such as "4
  of 36 characters"; `total` is then the pager's numeric row total (default: `count` when a number, else
  `rows.length`; only a null or undefined `total` falls back).

  `rowTone(row)` answers `''`, `info` or `danger`, and absent the row's own `tone` is read; either writes
  `is-tone-info` or `is-tone-danger` on that row's `<tr>`, and any other answer writes nothing. A toned row takes the
  tone's soft ground and a 3px first-cell bar in its border colour, as the selected row's bar is drawn; a selected
  row's face wins. The tone never states the state alone.
-->
<script>
  import { getContext } from 'svelte';

  import DataTableActions from './DataTableActions.svelte';
  import DataTableChips from './DataTableChips.svelte';
  import DataTableIdentity from './DataTableIdentity.svelte';
  import DataTableProgress from './DataTableProgress.svelte';
  import DataTableStatus from './DataTableStatus.svelte';
  import Pagination from './Pagination.svelte';
  import { pinCaption, watchOverflow } from '../actions/watchOverflow.js';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import {
    cellKind,
    cellClass,
    chipsCell,
    encodeIdPart,
    figureCell,
    hideBelowClass,
    hideBelowOf,
    rowsDrawnReporter,
    textCell,
  } from '../util/dataTableCells.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

  let {
    columns = [],
    rows = [],
    rowKey,
    heading = '',
    headingHidden = false,
    count = null,
    total = null,
    search = undefined,
    hint = '',
    footer = undefined,
    cell = undefined,
    sort = null,
    onSort = null,
    sortLabels = {},
    page = 0,
    perPage = 0,
    perPageOptions = undefined,
    onPageChange = () => {},
    onPerPageChange = () => {},
    pagerDensity = 'default',
    pagerPersistent = false,
    pagerShowPage = false,
    paginationLabels = {},
    loading = false,
    error = '',
    empty = null,
    onEmptyAction = null,
    selectedKey = '',
    onSelectRow = null,
    idStem = '',
    onCellAction = null,
    actionsLabel = '',
    rowTone = undefined,
    onRowsDrawn = null,
    fill = false,
    rowAction = () => {},
    class: extraClass = '',
    ...rest
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  const id = $props.id();
  const hasRungs = $derived(columns.some(hideBelowOf));
  const stem = $derived(typeof idStem === 'string' && idStem ? idStem : id);
  const rootFlags = $derived([
    onSelectRow && 'is-selectable',
    hasRungs && 'has-hide-below',
    fill === true && 'is-fill',
  ]);
  const classes = $derived(
    ['fabricate-data-table', ...rootFlags, extraClass].filter(Boolean).join(' ')
  );
  const shownCount = $derived(count ?? rows.length);
  const pagerTotal = $derived(total ?? (typeof count === 'number' ? count : rows.length));
  const phase = $derived.by(() => {
    if (loading) return 'loading';
    if (error) return 'error';
    return rows.length > 0 ? 'rows' : 'empty';
  });

  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  // A published `empty.action` is `{ label, icon }`, pressed through `onEmptyAction`; Fabricate's own is a snippet.
  const emptyAction = $derived(
    onEmptyAction && isText(empty?.action?.label) ? empty.action.label : ''
  );
  const pressEmpty = () => onEmptyAction();

  const keyOf = (row, index) => (typeof rowKey === 'function' ? rowKey(row, index) : row?.[rowKey]);

  const direction = (column) => (sort?.key === column.key ? sort.dir : '');

  function ariaSort(column) {
    if (!column.sortable || !onSort) return undefined;
    return { asc: 'ascending', desc: 'descending' }[direction(column)] ?? 'none';
  }

  // An idle header's own mark, never readable as ascending.
  const SORT_GLYPHS = { ascending: 'fa-caret-up', descending: 'fa-caret-down', none: 'fa-sort' };
  // The order a header's press applies, and the caller's words for it.
  const nextDirection = (column) => (direction(column) === 'asc' ? 'desc' : 'asc');
  function sortDescription(column) {
    const words = sortLabels?.[nextDirection(column) === 'asc' ? 'ascending' : 'descending'];
    return isText(words) ? words : '';
  }

  const sortId = (column) => `${id}-sort-${encodeIdPart(column.key)}`;

  function headName(column) {
    if (isText(column.ariaLabel)) return column.ariaLabel;
    if (cellKind(column) !== 'actions' || isText(column.label)) return undefined;
    return isText(actionsLabel)
      ? actionsLabel
      : localizeOr('FABRICATE.Common.DataTable.Actions', 'Actions');
  }

  const ROW_TONES = new Set(['info', 'danger']);

  function toneOf(row) {
    const tone = rowTone ? rowTone(row) : row?.tone;
    return ROW_TONES.has(tone) ? tone : '';
  }

  const act = (key, actionId) => onCellAction?.(key, actionId);

  // A press or focus anywhere in an actions cell, its padding included, is never the row's.
  function pick(event, row) {
    if (!onSelectRow || event.target?.closest?.('.fabricate-data-table-cell.is-actions')) return;
    onSelectRow(row);
  }

  // The row header's id, written only beside an actions column, describes each action in its row, so a user tabbing through the actions hears whose they are.
  // It ends `-_`, which no encoded part spells, so it never meets an action's id or the table's own.
  const hasRowHeader = $derived(columns.some((column) => column.rowHeader));
  const hasActions = $derived(columns.some((column) => cellKind(column) === 'actions'));
  const rowHeaderId = (key) => `${stem}-${encodeIdPart(key)}-_`;
  const describedByRow = (key) => (hasRowHeader ? rowHeaderId(key) : undefined);

  // Without a `cell` snippet, a selectable table's row header is a button carrying `aria-current`, the keyboard path to selection; its press and focus reach the row's own handlers.
  const selectsByHeader = (c) => !cell && c.rowHeader && ['text', 'identity'].includes(cellKind(c));

  // A filled table's scroll box is a named region and a Tab stop only while it overflows, so the keyboard scrolls it.
  let overflowing = $state(false);
  // A focused scroll box stays a stop until focus leaves it: without one, focus would fall to the page.
  let stopFocused = $state(false);
  const scrollStop = $derived(fill === true && (overflowing || stopFocused));
  const reportOverflow = (next) => (overflowing = next);
  // With no search or hint beside them, a hidden heading and count take the caption's band too.
  const hidesCaption = $derived(headingHidden === true && !search && !hint);
  const hiddenClass = (base) => (headingHidden === true ? `${base} visually-hidden` : base);

  const reportDrawn = rowsDrawnReporter();
  $effect(() => reportDrawn(onRowsDrawn, () => (phase === 'rows' ? rows.map(keyOf) : [])));

  const turnPage = (next) => onPageChange(next);
  const changePerPage = (size) => onPerPageChange(size);
</script>

{#snippet content(row, column, index)}
  {@const kind = cellKind(column)}
  {@const value = row?.[column.key]}
  {#if kind === 'chip'}<DataTableChips chips={chipsCell(value)} />
  {:else if kind === 'figure'}{figureCell(value)}
  {:else if kind === 'identity'}<DataTableIdentity {value} />
  {:else if kind === 'progress'}
    <DataTableProgress
      {value}
      moreTemplate={isText(column.moreTemplate)
        ? column.moreTemplate
        : localizeOr('FABRICATE.Common.DataTable.ProgressMore', '+{count} more')}
    />
  {:else if kind === 'actions'}
    {@const key = keyOf(row, index)}
    <DataTableActions
      {value}
      {stem}
      rowKey={key}
      ariaDescribedBy={describedByRow(key)}
      onAction={act}
    />
  {:else if cell}{@render cell(row, column, index)}
  {:else}
    {@const words = textCell(value)}
    {#if words.chips.length}<span class="fabricate-data-table-text-chip"
        >{words.text}<DataTableChips chips={words.chips} /></span
      >{:else}{words.text}{/if}{#if words.sub}<span class="fabricate-data-table-text-sub"
        >{words.sub}</span
      >{/if}
  {/if}
{/snippet}

<div class={classes} {...rest}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="fabricate-data-table-scroll"
    use:watchOverflow={fill === true ? reportOverflow : null}
    use:pinCaption
    role={scrollStop ? 'region' : undefined}
    tabindex={scrollStop ? 0 : undefined}
    aria-labelledby={scrollStop ? `${id}-heading ${id}-count` : undefined}
    data-keyboard-focus="true"
    onfocus={() => (stopFocused = scrollStop)}
    onblur={() => (stopFocused = false)}
  >
    <table
      class="fabricate-data-table-table"
      aria-labelledby={`${id}-heading ${id}-count`}
      aria-describedby={hint ? `${id}-hint` : undefined}
      aria-busy={loading || undefined}
    >
      <caption
        class={hidesCaption
          ? 'fabricate-data-table-caption visually-hidden'
          : 'fabricate-data-table-caption'}
      >
        <span class="fabricate-data-table-caption-line">
          <span class={hiddenClass('fabricate-data-table-heading')} id={`${id}-heading`}
            >{heading}</span
          >
          <span class={hiddenClass('fabricate-data-table-count')} id={`${id}-count`}
            >{shownCount}</span
          >
          {#if search}<span class="fabricate-data-table-search">{@render search()}</span>{/if}
        </span>
        {#if hint}<span class="fabricate-data-table-hint" id={`${id}-hint`}>{hint}</span>{/if}
      </caption>
      {#if phase === 'rows'}
        <colgroup>
          {#each columns as c, at (c.key)}<col
              class={hideBelowClass(c, at)}
              style:width={c.width}
              style:min-width={c.minWidth}
            />{/each}
        </colgroup>
        <thead>
          <tr class="fabricate-data-table-head-row">
            {#each columns as column, at (column.key)}
              <th
                scope="col"
                class={cellClass('fabricate-data-table-head', column, at)}
                style:min-width={column.minWidth}
                aria-label={headName(column)}
                aria-sort={ariaSort(column)}
              >
                {#if column.sortable && onSort}
                  <button
                    type="button"
                    class="fabricate-data-table-sort"
                    class:is-sorted={ariaSort(column) !== 'none'}
                    data-keyboard-focus="true"
                    aria-describedby={sortDescription(column) ? sortId(column) : undefined}
                    onclick={() => onSort({ key: column.key, dir: nextDirection(column) })}
                    >{column.label}<i
                      class={`fas ${SORT_GLYPHS[ariaSort(column)]}`}
                      aria-hidden="true"
                    ></i>{#if sortDescription(column)}<span
                        id={sortId(column)}
                        hidden
                        style:display|important="none">{sortDescription(column)}</span
                      >{/if}</button
                  >
                {:else}{column.label}{/if}
              </th>
            {/each}
          </tr>
        </thead>
      {/if}
      <tbody>
        {#if phase === 'rows'}
          {#each rows as row, index (String(keyOf(row, index)))}
            {@const selected = selectedKey !== '' && keyOf(row, index) === selectedKey}
            {@const tone = toneOf(row)}
            <!-- Never focusable: a focusable row is invisible to Foundry's
                 `KeyboardManager#hasFocus`, so focus entering a cell's control selects it instead. -->
            <tr
              {...row?.data}
              class="fabricate-data-table-row"
              class:is-selected={selected}
              class:is-tone-info={tone === 'info'}
              class:is-tone-danger={tone === 'danger'}
              use:rowAction={row}
              onclick={(event) => pick(event, row)}
              onfocusin={(event) => selected || pick(event, row)}
            >
              {#each columns as column, at (column.key)}
                {#if column.rowHeader}
                  <th
                    scope="row"
                    id={hasActions ? rowHeaderId(keyOf(row, index)) : undefined}
                    class={cellClass('fabricate-data-table-cell', column, at)}
                    style:min-width={column.minWidth}
                  >
                    {#if onSelectRow && selectsByHeader(column)}<button
                        type="button"
                        class="fabricate-data-table-select"
                        data-data-table-select=""
                        data-keyboard-focus="true"
                        aria-current={selected ? 'true' : undefined}
                        >{@render content(row, column, index)}</button
                      >{:else}{@render content(row, column, index)}{/if}
                  </th>
                {:else}
                  <td
                    class={cellClass('fabricate-data-table-cell', column, at)}
                    style:min-width={column.minWidth}>{@render content(row, column, index)}</td
                  >
                {/if}
              {/each}
            </tr>
          {/each}
        {:else}
          <tr class="fabricate-data-table-status-row">
            <td class="fabricate-data-table-status" colspan={Math.max(1, columns.length)}>
              <DataTableStatus
                {phase}
                {error}
                {empty}
                fill={fill === true}
                actionLabel={emptyAction}
                onAction={pressEmpty}
              />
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
      onPageChange={turnPage}
      onPageSizeChange={changePerPage}
      persistent={pagerPersistent === true}
      showPage={pagerShowPage === true}
      density={pagerDensity === 'compact' ? 'compact' : 'default'}
      edge={pagerDensity === 'compact'}
      ariaLabel={paginationLabels?.ariaLabel ?? ''}
      navLabel={paginationLabels?.navLabel ?? ''}
      perPageAriaLabel={paginationLabels?.perPageAriaLabel ?? ''}
      previousLabel={paginationLabels?.previousLabel ?? ''}
      nextLabel={paginationLabels?.nextLabel ?? ''}
      perPageLabel={paginationLabels?.perPageLabel ?? ''}
      rangeTemplate={paginationLabels?.rangeTemplate ?? ''}
      pageTemplate={paginationLabels?.pageTemplate ?? ''}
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

  /* A progress cell's percentage, "+N more" and empty lines, and an identity's sub, ink in the secondary on every row ground but the table's own: selected, hovered, info- or danger-toned, where the muted ink falls under 4.5:1. */
  :global(
    .fabricate-data-table
      .fabricate-data-table-row:is(.is-selected, .is-tone-info, .is-tone-danger)
      :is(
        .fabricate-data-table-progress-figure,
        .fabricate-data-table-progress-note,
        .fabricate-data-table-identity-sub,
        .fabricate-data-table-text-sub,
        .fabricate-data-table-cell.is-muted
      )
  ),
  :global(
    .fabricate-data-table.is-selectable
      .fabricate-data-table-row:hover
      :is(
        .fabricate-data-table-progress-figure,
        .fabricate-data-table-progress-note,
        .fabricate-data-table-identity-sub,
        .fabricate-data-table-text-sub,
        .fabricate-data-table-cell.is-muted
      )
  ) {
    color: var(--fab-text-secondary);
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
</style>
