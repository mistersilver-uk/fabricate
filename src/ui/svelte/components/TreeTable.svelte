<!--
  The library's `<TreeTable>`: parent and child rows compared down columns, a `role="treegrid"`
  table two levels deep whose parents open and close, whose rows may carry a check, and whose
  locked rows say so in words. It reports every change and applies only the open state.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rows` | `{ id, parentId?, label, icon?, iconOpen?, locked?, muted?, sub?, [column key] }[]` | `[]` | Flat, in drawn order; `util/treeTableRows.js` builds the tree. `iconOpen` replaces `icon` while a parent is open. |
  | `columns` | `{ key, label, cell?, cellLabel?, width?, align?, rowHeader? }[]` | `[]` | `DataTable`'s shape, `cell` `text`, `chip` or `figure`; the `rowHeader` column, else the first, draws the tree cell from `label`. A figure's `cellLabel`, a `{count}` string or `{ one, other }`, is how it reads: `{count}` is the drawn figure and the words around it are hidden, so `'{count} activities'` reads "2 activities". An `actions` cell draws nothing. |
  | `ariaLabel` | string | — | Required: the treegrid's name. |
  | `expandedIds` | id[] | every parent | The open parents; a toggle holds until `expandedIds` is passed again. Left out, every parent opens but the ones the viewer closed, across `rows` updates. |
  | `selectedKey` | id | `''` | The selected row, `aria-selected` while `onSelectRow` is passed. |
  | `checkable` / `checkedIds` / `checkLabel` | boolean / id[] / string | `false` / `[]` / localized | A check column whose boxes are named by `checkLabel` and the row's label. |
  | `childCountTemplate` | `{count}` string, or `{ one, other }` | localized | A parent's child count chip. |
  | `lockedLabel` | string | localized | A locked row's text, beside its lock glyph. |
  | `guides` / `density` | boolean / `'default'` \| `'compact'` | `true` / `'default'` | Child guide lines; 38px or 30px rows. |
  | `heading` / `count` / `empty` / `idStem` | strings / `{ icon, title, hint, action }` / string | `''` / `null` / instance id | As `DataTable`'s; each row's id is `idStem` and its encoded id. |

  Snippets:
  - `search` — drawn after the heading, filling the heading line, before the count.
  - `actions` — drawn after the count at the end of the heading line, for the table's own verbs.

  Callbacks receive ids as text, trimmed, whatever their type in `rows`:
  - `onToggle(id, expanded)` — a parent opened or closed, by chevron or by Left and Right.
  - `onSelectRow(id)` — a row's press, or Enter on it; the caller passes `selectedKey`.
  - `onCheck(id, checked)` — a box's press, or Space on its row; the caller passes `checkedIds`.
  - `onEmptyAction()` — the empty panel's `{ label }` action.

  Rest spread:
  - `{...rest}` lands on the root `<div>`, written after `class={…}`.

  Height:
  - As tall as its rows; in a column flex parent of a set height it shrinks to it, and its rows
    scroll under the heading line and the column header, which hold.

  Invariants:
  - One row holds the tab stop and carries `data-keyboard-focus="true"`; keys reach the row only
    when it is the target — pinned by `tests/components/tree-table-mounted.test.js`.
-->
<script>
  import { getContext, untrack } from 'svelte';

  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import EmptyState from './EmptyState.svelte';
  import IconButton from './IconButton.svelte';
  import Medallion from './Medallion.svelte';
  import SelectionCheckbox from './SelectionCheckbox.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { cellKind, chipCell, encodeIdPart, figureCell } from '../util/dataTableCells.js';
  import { formatOrWith } from '../util/localizeOrWith.js';
  import {
    countTemplateFor,
    idSetOf,
    idText,
    isParent,
    openIdsOf,
    shownNodesOf,
    toggledIds,
    treeKeyMove,
    treeNodesOf,
  } from '../util/treeTableRows.js';
  import { fill } from '../../../utils/fillPlaceholders.js';

  let {
    rows = [],
    columns = [],
    ariaLabel,
    expandedIds = undefined,
    onToggle = () => {},
    selectedKey = '',
    onSelectRow = null,
    checkable = false,
    checkedIds = [],
    onCheck = () => {},
    checkLabel = '',
    childCountTemplate = '',
    lockedLabel = '',
    guides = true,
    heading = '',
    count = '',
    search = undefined,
    actions = undefined,
    empty = null,
    onEmptyAction = null,
    idStem = '',
    density = 'default',
    class: extraClass = '',
    ...rest
  } = $props();

  const localizeOr = formatOrWith(getContext(APP_LOCALIZER));
  const own = (value) => (typeof value === 'string' && value.trim() !== '' ? value : '');
  const labelOr = (key, fallback, value) => own(value) || localizeOr(key, fallback);

  const id = $props.id();
  const stem = $derived(own(idStem) || id);
  const nodes = $derived(treeNodesOf(rows));
  // Controlled: the caller's open ids, which a toggle overrides until `expandedIds` is passed again.
  let controlledIds = $derived(Array.isArray(expandedIds) ? idSetOf(expandedIds) : null);
  // Uncontrolled: the parents the viewer closed, so a parent the rows newly carry draws open.
  let closedIds = $state(idSetOf([]));
  const openIds = $derived(controlledIds ?? openIdsOf(nodes, closedIds));
  const shown = $derived(shownNodesOf(nodes, openIds));
  const checked = $derived(idSetOf(checkedIds));
  const selected = $derived(idText(selectedKey));
  let focusedId = $state('');
  let focusedParent = '';
  let focusWasInside = false;
  let body = $state(null);

  const treeColumn = $derived(
    Math.max(
      0,
      columns.findIndex((column) => column?.rowHeader)
    )
  );
  const drawn = $derived(columns.length > 0 ? columns : [{ key: '', label: '' }]);
  const tabStop = $derived(
    [focusedId, selected].find((key) => shown.some((node) => node.id === key)) ?? shown[0]?.id ?? ''
  );

  const checkName = $derived(labelOr('FABRICATE.Common.TreeTable.Check', 'Included', checkLabel));
  const lockedName = $derived(labelOr('FABRICATE.Common.TreeTable.Locked', 'Locked', lockedLabel));
  const rowId = (key) => `${stem}-${encodeIdPart(key)}`;
  const labelId = (key) => `${rowId(key)}-_`;
  const lockId = (key) => `${rowId(key)}-lock`;
  const countId = (key) => `${rowId(key)}-count`;
  const subId = (key) => `${rowId(key)}-sub`;
  const rowNameIds = (node) =>
    [
      labelId(node.id),
      node.row.locked === true && lockId(node.id),
      isParent(node) && countId(node.id),
      own(node.row.sub) && subId(node.id),
    ]
      .filter(Boolean)
      .join(' ');
  const glyphOf = (node) => (openIds.has(node.id) && own(node.row.iconOpen)) || own(node.row.icon);
  // A data cell's id, so the row's description reads its compared columns after its name.
  const cellId = (key, index) => `${rowId(key)}-c${index}`;
  const rowDescriptionIds = (node) =>
    drawn
      .map(
        (column, index) =>
          index !== treeColumn && kindOf(column) !== 'actions' && cellId(node.id, index)
      )
      .filter(Boolean)
      .join(' ') || undefined;
  // A figure's reading: `cellLabel` by the figure's count, `{count}` the drawn figure and the words around it hidden, or a bare template read after it.
  function figureWords(column, value) {
    if (value === undefined || value === null || String(value).trim() === '')
      return { before: '', after: '' };
    const template = own(countTemplateFor(column.cellLabel, Number(value)));
    if (!template) return { before: '', after: '' };
    const at = template.indexOf('{count}');
    if (at < 0) return { before: '', after: ` ${template}` };
    return { before: template.slice(0, at), after: template.slice(at + '{count}'.length) };
  }

  function childCount(node) {
    const total = node.childIds.length;
    const template =
      countTemplateFor(childCountTemplate, total) ||
      (total === 1
        ? localizeOr('FABRICATE.Common.TreeTable.ChildCountOne', '{count} child')
        : localizeOr('FABRICATE.Common.TreeTable.ChildCount', '{count} children'));
    return fill(template, { count: total });
  }

  function chevronName(node, open) {
    const data = { name: node.row.label };
    return open
      ? localizeOr('FABRICATE.Common.TreeTable.Collapse', 'Hide the children of {name}', data)
      : localizeOr('FABRICATE.Common.TreeTable.Expand', 'Show the children of {name}', data);
  }

  function noteFocus(node) {
    focusedId = node.id;
    focusedParent = node.parentId;
  }

  function focusRow(key) {
    focusedId = key;
    const row = [...(body?.querySelectorAll('[data-tree-table-row]') ?? [])].find(
      (element) => element.dataset.treeTableRow === key
    );
    row?.focus();
  }

  function toggle(node, expanded) {
    if (controlledIds) controlledIds = toggledIds(controlledIds, node.id, expanded);
    else closedIds = toggledIds(closedIds, node.id, !expanded);
    onToggle(node.id, expanded);
  }

  // An update that removes or hides the focused row hands focus to its parent, else the tab stop.
  $effect.pre(() => {
    void shown;
    focusWasInside = Boolean(body?.contains(body.ownerDocument.activeElement));
  });

  $effect(() => {
    const shownIds = shown.map((node) => node.id);
    if (!focusWasInside || !body || body.contains(body.ownerDocument.activeElement)) return;
    untrack(() => {
      const next = shownIds.includes(focusedParent) ? focusedParent : tabStop;
      if (next) focusRow(next);
    });
  });

  function check(node) {
    if (checkable) onCheck(node.id, !checked.has(node.id));
  }

  function select(node) {
    if (onSelectRow) onSelectRow(node.id);
  }

  // The row hears every press in it: on a chevron it opens or closes, on the box's input it
  // checks, elsewhere in the check cell it does nothing, and anywhere else it selects.
  function press(event, node) {
    const target = event.target;
    if (target?.closest?.('[data-tree-table-chevron]')) {
      toggle(node, !openIds.has(node.id));
      focusRow(node.id);
    } else if (target?.matches?.('[data-tree-table-control] input')) {
      check(node);
      focusRow(node.id);
    } else if (!target?.closest?.('[data-tree-table-control]')) {
      select(node);
    }
  }

  function pressEmpty() {
    onEmptyAction();
  }

  function keydown(event, index) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey)
      return;
    const node = shown[index];
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (event.key === ' ') check(node);
      else select(node);
      return;
    }
    const move = treeKeyMove(shown, index, event.key, openIds);
    if (!move && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (move?.toggle) toggle(node, move.expanded);
    else if (move?.focus) focusRow(move.focus);
  }

  const kindOf = (column) => cellKind(column);
  const alignOf = (column) => column.align ?? (kindOf(column) === 'figure' ? 'end' : '');
  const emptyAction = $derived(
    onEmptyAction && own(empty?.action?.label) ? empty.action.label : ''
  );
  const gridColumns = $derived(
    [
      checkable ? '36px' : '',
      ...drawn.map((column, index) =>
        index === treeColumn ? 'minmax(0, 1fr)' : own(column.width) || '84px'
      ),
    ]
      .filter(Boolean)
      .join(' ')
  );
  const showsHead = $derived(
    Boolean(own(heading) || own(String(count ?? '')) || search || actions)
  );
</script>

{#snippet treeCell(node)}
  {@const open = openIds.has(node.id)}
  <span class="fabricate-tree-table-name">
    {#if node.level === 2 && guides}
      <span
        class={[
          'fabricate-tree-table-guide',
          node.posinset === 1 && 'is-first',
          node.last && 'is-last',
        ]}
        aria-hidden="true"
      ></span>
    {/if}
    {#if isParent(node)}
      <IconButton
        icon={open ? 'fas fa-chevron-down' : 'fas fa-chevron-right'}
        ariaLabel={chevronName(node, open)}
        role="ghost"
        size="22"
        tabindex="-1"
        data-keyboard-focus="true"
        aria-expanded={open}
        data-tree-table-chevron=""
      />
    {:else}
      <span class="fabricate-tree-table-gutter" aria-hidden="true"></span>
    {/if}
    {#if glyphOf(node)}
      <Medallion
        icon={glyphOf(node)}
        size={22}
        variant="glyph-chip"
        ink={node.row.muted === true ? 'neutral' : ''}
      />
    {/if}
    <span class="fabricate-tree-table-label" id={labelId(node.id)}>{node.row.label ?? ''}</span>
    {#if node.row.locked === true}
      <span class="fabricate-tree-table-lock" data-tooltip-text={lockedName}
        ><i class="fas fa-lock" aria-hidden="true"></i><span
          class="visually-hidden"
          id={lockId(node.id)}>{lockedName}</span
        ></span
      >
    {/if}
    {#if isParent(node)}<Chip density="row" mono id={countId(node.id)}>{childCount(node)}</Chip
      >{/if}
    {#if own(node.row.sub)}<span class="fabricate-tree-table-sub" id={subId(node.id)}
        >{node.row.sub}</span
      >{/if}
  </span>
{/snippet}

{#snippet cellContent(node, column)}
  {@const kind = kindOf(column)}
  {@const value = node.row[column.key]}
  {#if kind === 'chip'}
    {@const chip = chipCell(value)}
    {#if chip}<Chip density="row" tone={chip.tone} icon={chip.icon}>{chip.text}</Chip>{/if}
  {:else if kind === 'figure'}
    {@const words = figureWords(column, value)}
    {#if words.before}<span class="visually-hidden">{words.before}</span>{/if}{figureCell(
      value
    )}{#if words.after}<span class="visually-hidden">{words.after}</span>{/if}
  {:else if kind === 'text'}{value ?? ''}{/if}
{/snippet}

<div
  class={[
    'fabricate-tree-table',
    density === 'compact' && 'is-compact',
    onSelectRow && 'is-selectable',
    extraClass,
  ]}
  {...rest}
>
  {#if showsHead}
    <div class="fabricate-tree-table-head-line">
      {#if own(heading)}<span class="fabricate-tree-table-heading">{heading}</span>{/if}
      {#if search}<span class="fabricate-tree-table-search">{@render search()}</span>{/if}
      {#if own(String(count ?? ''))}<span class="fabricate-tree-table-count">{count}</span>{/if}
      {#if actions}<span class="fabricate-tree-table-actions">{@render actions()}</span>{/if}
    </div>
  {/if}
  {#if shown.length > 0}
    <div class="fabricate-tree-table-scroll">
      <div
        class="fabricate-tree-table-grid"
        role="treegrid"
        aria-label={ariaLabel}
        style:--fab-tree-table-columns={gridColumns}
        bind:this={body}
      >
        <div class="fabricate-tree-table-header" role="row">
          {#if checkable}
            <span class="fabricate-tree-table-column" role="columnheader"
              ><span class="visually-hidden" id={`${stem}-check`}>{checkName}</span></span
            >
          {/if}
          {#each drawn as column, index (index)}
            <span
              class={['fabricate-tree-table-column', alignOf(column) === 'end' && 'is-align-end']}
              role="columnheader">{column.label ?? ''}</span
            >
          {/each}
        </div>
        {#each shown as node, index (node.id)}
          {@const isSelected = node.id === selected}
          <div
            class={[
              'fabricate-tree-table-row',
              node.level === 2 && 'is-child',
              isSelected && 'is-selected',
              node.row.muted === true && 'is-muted',
            ]}
            data-keyboard-focus="true"
            role="row"
            id={rowId(node.id)}
            data-tree-table-row={node.id}
            data-level={node.level}
            tabindex={node.id === tabStop ? 0 : -1}
            aria-level={node.level}
            aria-posinset={node.posinset}
            aria-setsize={node.setsize}
            aria-expanded={isParent(node) ? openIds.has(node.id) : undefined}
            aria-selected={onSelectRow ? isSelected : undefined}
            aria-labelledby={rowNameIds(node)}
            aria-describedby={rowDescriptionIds(node)}
            onclick={(event) => press(event, node)}
            onfocusin={() => noteFocus(node)}
            onkeydown={(event) => keydown(event, index)}
          >
            {#if checkable}
              <span
                class="fabricate-tree-table-cell is-check"
                role="gridcell"
                data-tree-table-control=""
              >
                <SelectionCheckbox
                  checked={checked.has(node.id)}
                  tabindex="-1"
                  data-keyboard-focus="true"
                  aria-labelledby={`${stem}-check ${labelId(node.id)}`}
                  aria-describedby={own(node.row.sub) ? subId(node.id) : undefined}
                />
              </span>
            {/if}
            {#each drawn as column, columnIndex (columnIndex)}
              {#if columnIndex === treeColumn}
                <span class="fabricate-tree-table-cell is-tree" role="rowheader"
                  >{@render treeCell(node)}</span
                >
              {:else}
                <span
                  class={[
                    'fabricate-tree-table-cell',
                    alignOf(column) === 'end' && 'is-align-end',
                    kindOf(column) === 'figure' && 'is-mono',
                  ]}
                  id={cellId(node.id, columnIndex)}
                  role="gridcell">{@render cellContent(node, column)}</span
                >
              {/if}
            {/each}
          </div>
        {/each}
      </div>
    </div>
  {:else}
    <div class="fabricate-tree-table-empty">
      <EmptyState icon={empty?.icon ?? ''} title={empty?.title ?? ''} hint={empty?.hint ?? ''}
        >{#if emptyAction}<Button onclick={pressEmpty}>{emptyAction}</Button>{/if}</EmptyState
      >
    </div>
  {/if}
</div>
