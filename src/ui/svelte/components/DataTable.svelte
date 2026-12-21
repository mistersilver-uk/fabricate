<!--
  The library's `<DataTable>`: records compared down columns, under a visible `<caption>` stating
  `heading` and `count`, with the shipped pager when `perPage` is set. A row is selected by a pointer
  click on the `<tr>` or by focus entering a control in it (`selectedKey` + `onSelectRow(row)`), and
  is never focusable itself; with no `cell` snippet, a `rowHeader` text cell draws as a button
  carrying `aria-current`, the keyboard path to selection. A row's `data` spreads on its `<tr>` as attributes, and `rowAction`
  runs on it. `rowKey` names the field keying each row, or is a function `(row, index)`.

  A column's `cell` is `text` (the default), `chip`, `figure`, `progress` or `actions`, read from
  `row[column.key]`: a chip is `{ text, tone, icon }` or its text, drawn as `Chip` on a tone a
  companion may pass; a figure is drawn end-aligned in the mono face; actions are
  `[{ id, label, icon, role, disabled, disabledReason }]`, one with an `icon` drawn as a 28px
  `IconButton` named by `label` and one without as a 28px `Button` showing it. A disabled action is
  `unavailable`, so it stays focusable, `disabledReason` its description, and its tooltip the label
  then the reason on an icon. Each action is described by its row's header cell too, and a repeat
  of an earlier action's `String(id)` is dropped. A press calls
  `onCellAction(rowKey, actionId)`, and neither a press nor focus in an actions cell selects the row.
  Each action button's id is `idStem` (default an instance id), the encoded row key and the encoded
  action id, joined by `-` (`util/dataTableCells.js`). Any other column draws the `cell` snippet
  when passed, else the text.

  A progress cell is `{ bars: [{ label, value, tone }], more }`: up to three `FillBar`s at the compact
  density, each a `progressbar` named by its `label` whose `value` is 0..1, then "+N more" for `more`
  and any bar past the third. The column's `moreTemplate` words that line (`{count}` is N), else the
  localized English. A sortable progress column's order is `progressMean(value)`, the caller's to apply.

  `empty` is `{ icon, title, hint, action }` for the Empty panel; `action` is a snippet, or a
  `{ label }` drawn as a `Button` inside the panel, as Fabricate's filtered lists draw Clear search,
  whose press calls `onEmptyAction()`, drawn only with a non-blank label and a handler.

  `hint` is a second caption line, outside the table's accessible name, that describes the table
  through `aria-describedby`. `footer` is a snippet drawn inside the frame after the scroll container
  and, when `perPage > 0`, after the pager. `pagerDensity` is the pager's `density`, `default` or
  `compact`, and any other value reads `default`; a compact pager closes the frame as its `edge`.

  Copy: `paginationLabels` is `{ ariaLabel, navLabel, perPageAriaLabel, previousLabel, nextLabel,
  perPageLabel, rangeTemplate, pageTemplate }`, the pager's own copy, a blank or missing one keeping
  the pager's default; `sortLabels` is `{ ascending, descending }`, a sortable header's description
  of the order its press applies, drawn only where given; `actionsLabel` names an actions column's
  header where the column states no `label` or `ariaLabel`. Every other word localizes through the
  `APP_LOCALIZER` context, and a mount with none draws the English.

  `count` may be a string such as "4 of 36 characters"; `total` is then the pager's numeric row total
  (default: `count` when a number, else `rows.length`;
  only a null or undefined `total` falls back, so `0` is a total).

  `rowTone(row)` answers `''`, `info` or `danger`, and absent the row's own `tone` is read; either
  writes `is-tone-info` or `is-tone-danger` on that row's `<tr>`, and any other answer writes
  nothing. A toned row takes the tone's soft ground and a 3px first-cell bar in its border colour,
  drawn as the selected row's bar is; a selected row's face wins. The tone never states the state
  alone.
-->
<script>
  import { getContext } from 'svelte';

  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import EmptyState from './EmptyState.svelte';
  import FillBar from './FillBar.svelte';
  import IconButton from './IconButton.svelte';
  import Pagination from './Pagination.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import {
    actionElementId,
    actionsCell,
    cellKind,
    chipCell,
    encodeIdPart,
    figureCell,
    progressCell,
  } from '../util/dataTableCells.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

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
    sortLabels = {},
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
    onEmptyAction = null,
    selectedKey = '',
    onSelectRow = null,
    idStem = '',
    onCellAction = null,
    actionsLabel = '',
    rowTone = undefined,
    rowAction = () => {},
    class: extraClass = '',
    ...rest
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  const id = $props.id();
  const stem = $derived(typeof idStem === 'string' && idStem ? idStem : id);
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

  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  // A published `empty.action` is `{ label }`, pressed through `onEmptyAction`; Fabricate's own is a snippet.
  const emptyAction = $derived(
    onEmptyAction && isText(empty?.action?.label) ? empty.action.label : ''
  );
  function pressEmpty() {
    onEmptyAction();
  }

  function keyOf(row, index) {
    return typeof rowKey === 'function' ? rowKey(row, index) : row?.[rowKey];
  }

  function direction(column) {
    return sort?.key === column.key ? sort.dir : '';
  }

  function ariaSort(column) {
    if (!column.sortable || !onSort) return undefined;
    return { asc: 'ascending', desc: 'descending' }[direction(column)] ?? 'none';
  }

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

  const ALIGN_CLASSES = Object.freeze({ center: 'is-align-center', end: 'is-align-end' });
  const ROW_TONES = new Set(['info', 'danger']);
  // A figure and an actions cell sit at the column's end unless the column says otherwise.
  const END_KINDS = new Set(['figure', 'actions']);

  function toneOf(row) {
    const tone = rowTone ? rowTone(row) : row?.tone;
    return ROW_TONES.has(tone) ? tone : '';
  }

  function cellClass(base, column) {
    const kind = cellKind(column);
    const align = column.align ?? (END_KINDS.has(kind) ? 'end' : '');
    return [
      base,
      ALIGN_CLASSES[align] ?? '',
      column.mono || kind === 'figure' ? 'is-mono' : '',
      kind === 'actions' ? 'is-actions' : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // A press or focus anywhere in an actions cell, its padding included, is never the row's.
  function pick(event, row) {
    if (!onSelectRow || event.target?.closest?.('.fabricate-data-table-cell.is-actions')) return;
    onSelectRow(row);
  }

  const act = (key, action) => onCellAction?.(key, action.id);

  function moreText(column, count) {
    const template = isText(column.moreTemplate)
      ? column.moreTemplate
      : localizeOr('FABRICATE.Common.DataTable.ProgressMore', '+{count} more', { count });
    return template.replaceAll('{count}', String(count));
  }

  // The row header's id, written only beside an actions column, describes each action in its row,
  // so a user tabbing through the actions hears whose they are. It ends `-_`, which no encoded part
  // spells, so it never meets an action's id or the table's own.
  const hasRowHeader = $derived(columns.some((column) => column.rowHeader));
  const hasActions = $derived(columns.some((column) => cellKind(column) === 'actions'));
  const rowHeaderId = (key) => `${stem}-${encodeIdPart(key)}-_`;
  const describedByRow = (key) => (hasRowHeader ? rowHeaderId(key) : undefined);

  // An icon action's tooltip is its only visible name, so an unavailable one shows the name and
  // then the reason; a worded action shows its name, so its tooltip is the reason alone.
  function iconTooltip(action) {
    if (!action.disabledReason) return undefined;
    return localizeOr('FABRICATE.Common.DataTable.ActionTooltip', '{name} — {reason}', {
      name: action.label,
      reason: action.disabledReason,
    });
  }

  // Without a `cell` snippet, a selectable table's row header is a button carrying `aria-current`,
  // the keyboard path to selection; its press and focus reach the row's own handlers.
  const selectsByHeader = (column) => !cell && column.rowHeader && cellKind(column) === 'text';

  const turnPage = (next) => onPageChange(next);
  const changePerPage = (size) => onPerPageChange(size);
</script>

{#snippet actionButton(key, action)}
  {#if action.icon}
    <IconButton
      id={actionElementId(stem, key, action.id)}
      icon={action.icon}
      ariaLabel={action.label}
      role={action.role}
      size="28"
      unavailable={action.disabled}
      description={action.disabledReason}
      tooltip={iconTooltip(action)}
      aria-describedby={describedByRow(key)}
      onclick={() => act(key, action)}
    />
  {:else}
    <Button
      id={actionElementId(stem, key, action.id)}
      role={action.role}
      size="28"
      unavailable={action.disabled}
      description={action.disabledReason}
      tooltip={action.disabledReason}
      aria-describedby={describedByRow(key)}
      onclick={() => act(key, action)}>{action.label}</Button
    >
  {/if}
{/snippet}

{#snippet content(row, column, index)}
  {@const kind = cellKind(column)}
  {@const value = row?.[column.key]}
  {#if kind === 'chip'}
    {@const chip = chipCell(value)}
    {#if chip}<Chip density="row" tone={chip.tone} icon={chip.icon}>{chip.text}</Chip>{/if}
  {:else if kind === 'figure'}{figureCell(value)}
  {:else if kind === 'progress'}
    {@const progress = progressCell(value)}
    <span class="fabricate-data-table-progress" data-data-table-progress="">
      {#each progress.bars as bar, barIndex (barIndex)}
        <span class="fabricate-data-table-progress-bar" data-data-table-progress-bar="">
          <span class="fabricate-data-table-progress-label" title={bar.label}>{bar.label}</span>
          <FillBar
            density="compact"
            tone={bar.tone || undefined}
            value={bar.percent}
            role="progressbar"
            aria-label={bar.label}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={bar.percent}
          />
          <span class="fabricate-data-table-progress-figure" aria-hidden="true">{bar.percent}%</span
          >
        </span>
      {/each}
      {#if progress.more > 0}
        <span
          class="fabricate-data-table-progress-more"
          data-data-table-progress-more={progress.more}>{moreText(column, progress.more)}</span
        >
      {/if}
    </span>
  {:else if kind === 'actions'}
    {@const key = keyOf(row, index)}
    <span class="fabricate-data-table-actions">
      {#each actionsCell(value) as action (String(action.id))}{@render actionButton(
          key,
          action
        )}{/each}
    </span>
  {:else if cell}{@render cell(row, column, index)}{:else}{value ?? ''}{/if}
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
                aria-label={headName(column)}
                aria-sort={ariaSort(column)}
              >
                {#if column.sortable && onSort}
                  <button
                    type="button"
                    class="fabricate-data-table-sort"
                    class:is-sorted={direction(column) !== ''}
                    data-keyboard-focus="true"
                    aria-describedby={sortDescription(column) ? sortId(column) : undefined}
                    onclick={() => onSort({ key: column.key, dir: nextDirection(column) })}
                    >{column.label}<i
                      class={`fas ${direction(column) === 'desc' ? 'fa-caret-down' : 'fa-caret-up'}`}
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
              {#each columns as column (column.key)}
                {#if column.rowHeader}
                  <th
                    scope="row"
                    id={hasActions ? rowHeaderId(keyOf(row, index)) : undefined}
                    class={cellClass('fabricate-data-table-cell', column)}
                  >
                    {#if onSelectRow && selectsByHeader(column)}<button
                        type="button"
                        class="fabricate-data-table-select"
                        data-data-table-select=""
                        data-keyboard-focus="true"
                        aria-current={selected ? 'true' : undefined}
                        >{row?.[column.key] ?? ''}</button
                      >{:else}{@render content(row, column, index)}{/if}
                  </th>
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
                  hint={empty?.hint ?? ''}
                  >{#if typeof empty?.action === 'function'}{@render empty.action()}{:else if emptyAction}<Button
                      onclick={pressEmpty}>{emptyAction}</Button
                    >{/if}</EmptyState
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
      onPageChange={turnPage}
      onPageSizeChange={changePerPage}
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

  /* A progress cell stacks its bars, each a label, a compact track and a figure on one line; every part may shrink, so the cell holds in a narrow column and wherever the row is laid out. */
  :global(.fabricate-data-table .fabricate-data-table-progress) {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  :global(.fabricate-data-table .fabricate-data-table-progress-bar) {
    display: grid;
    grid-template-columns: minmax(0, 9rem) minmax(3.75rem, 1fr) 3ch;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  :global(.fabricate-data-table .fabricate-data-table-progress-label) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--fab-text-secondary);
    font-size: 11px;
  }

  :global(.fabricate-data-table .fabricate-data-table-progress-figure) {
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  :global(.fabricate-data-table .fabricate-data-table-progress-more) {
    color: var(--fab-text-muted);
    font-size: 11px;
  }

  /* A row's actions sit together at the cell's end; each is a 28px rung, so the row grows to hold it. */
  :global(.fabricate-data-table .fabricate-data-table-actions) {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--fab-space-1);
    vertical-align: middle;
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
