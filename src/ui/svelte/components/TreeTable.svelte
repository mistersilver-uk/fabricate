<!--
  The library's `<TreeTable>`: parent and child rows compared down columns, a `role="treegrid"`
  table two levels deep, or three, whose parents open and close, whose rows may carry a check, and whose
  locked rows say so in words. It reports every change and applies only the open state.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rows` | `{ id, parentId?, label, icon?, iconOpen?, img?, locked?, checkLocked?, leaf?, muted?, sub?, [column key] }[]` | `[]` | Flat, in drawn order; `util/treeTableRows.js` builds the tree. `iconOpen` replaces `icon` while a parent is open. `img` draws a 30px picture in place of the glyph and the chevron's track, with `sub` on a line under the label, and a ticked row with one takes the selected ground and edge. `checkLocked: true` draws the row's box checked and disabled, and neither its press nor Space checks it. `leaf: true` is never a parent: no drop or Alt+Right files a row under it, and it takes no children. |
  | `columns` | `{ key, label, cell?, cellLabel?, width?, align?, rowHeader? }[]` | `[]` | `DataTable`'s shape, `cell` `text`, `chip` (one chip or a run, as `DataTable`'s) or `figure` (a `progress` or `identity` cell draws nothing, and `minWidth` is ignored); `hideBelow` hides a column and its track as `DataTable`'s does, never the tree column, whose track is never under 152px; the `rowHeader` column, else the first, draws the tree cell from `label`. A figure's `cellLabel`, a `{count}` string or `{ one, other }`, is how it reads: `{count}` is the drawn figure and the words around it are hidden, so `'{count} activities'` reads "2 activities"; a function `(value, row)` gives the whole reading, and the drawn figure is hidden. An `actions` cell draws nothing. |
  | `ariaLabel` | string | — | Required: the treegrid's name. |
  | `expandedIds` | id[] | every parent | The open parents; a toggle holds until `expandedIds` is passed again. Left out, every parent opens but the ones the viewer closed, across `rows` updates. |
  | `selectedKey` | id | `''` | The selected row, `aria-selected` while `onSelectRow` is passed. |
  | `checkable` / `checkedIds` / `mixedIds` / `checkLabel` | boolean / id[] / id[] / string | `false` / `[]` / `[]` / localized | A check column whose boxes are named by `checkLabel` and the row's label; a `mixedIds` box draws part-ticked and a press asks for checked. Without `onSelectRow`, a press anywhere on a row but its chevron checks it, as Enter does, and the row lights on hover. |
  | `childCountTemplate` | `{count}` string, or `{ one, other }` | localized | A parent's child count chip. |
  | `lockedLabel` | string | localized | A locked row's text, beside its lock glyph. |
  | `guides` / `density` / `depth` | boolean / `'default'` \| `'compact'` / `2` \| `3` | `true` / `'default'` / `2` | Child guide lines; 38px or 30px rows, and a compact table's check track is 28px and its tree column's floor 96px, for a narrow column; how deep rows nest, a three-level table drawing no guides and taking no `reorderable`, and any other depth being `2`. |
  | `frame` | `'default'` \| `'plain'` | `'default'` | `plain` draws no border, ground or row rules, hides the header row but for assistive technology, draws no child count chip and puts each label's full name in its tooltip; any other value is the default. |
  | `heading` / `count` / `empty` / `idStem` | strings / `{ icon, title, hint, action }` / string | `''` / `null` / instance id | As `DataTable`'s; each row's id is `idStem` and its encoded id. |
  | `reorderable` / `reparent` / `pinLocked` | booleans | `false` | Unlocked rows move by grip or Alt+arrow; `reparent` lets a move change level; `pinLocked` keeps every move after a level's locked rows. Rules: `util/treeTableMoves.js`. |
  | `announcementTemplate` / `gripLabel` | `{name}`, `{position}`, `{total}`, `{parent}` string / string | localized | The move's live sentence; the grip's tooltip. |
  | `topDropHeadLabel` / `topDropLabel` / `topRefusedLabel` | `{name}` strings | localized | The header zone's and the tail zone's words, and the header zone's while the row may not end the top level. |
  | `filtered` / `parentTemplate` | string / `{parent}` string | `''` / localized | A non-blank search draws the rows whose label holds it as one flat list with no grip, each child's `sub` naming its parent. |

  Snippets:
  - `search` — drawn after the heading, filling the heading line, before the count.
  - `actions` — drawn after the count at the end of the heading line, for the table's own verbs.

  Callbacks receive ids as text, trimmed, whatever their type in `rows`:
  - `onToggle(id, expanded)` — a parent opened or closed, by chevron or by Left and Right.
  - `onSelectRow(id)` — a row's press, or Enter on it; the caller passes `selectedKey`.
  - `onCheck(id, checked)` — a box's press, or Space on its row, or Enter without `onSelectRow`; the caller passes `checkedIds`.
  - `onEmptyAction()` — the empty panel's `{ label }` action.
  - `onReorder(id, parentId, index)` — a move, never applied: `index` counts the level's other rows.

  Rest spread and height: `{...rest}` lands on the root `<div>`, written after `class={…}`; the
  table is as tall as its rows, and in a set-height column flex parent its rows scroll under its head.

  Invariants:
  - One row holds the tab stop and carries `data-keyboard-focus="true"`; keys reach the row only
    when it is the target — pinned by `tests/components/tree-table-mounted.test.js`.
-->
<script>
  import { getContext, untrack } from 'svelte';

  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import DataTableChips from './DataTableChips.svelte';
  import EmptyState from './EmptyState.svelte';
  import IconButton from './IconButton.svelte';
  import Medallion from './Medallion.svelte';
  import SelectionCheckbox from './SelectionCheckbox.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { cellKind, chipsCell, figureCell } from '../util/dataTableCells.js';
  import { formatOrWith } from '../util/localizeOrWith.js';
  import {
    filteredNodesOf,
    idSetOf,
    idText,
    isParent,
    openIdsOf,
    queryText,
    shownNodesOf,
    toggledIds,
    treeKeyMove,
    treeNodesOf,
  } from '../util/treeTableRows.js';
  import { endClassOf, gridStyleOf, guideClassOf, tabStopOf } from '../util/treeTableIds.js';
  import { headShown, rowClassOf, rungClassesOf, treeTableIds } from '../util/treeTableIds.js';
  import { createTreeTableMover } from '../util/treeTableMover.svelte.js';
  import { figureWords, ownText as own, treeTableWords } from '../util/treeTableWords.js';
  import { isMovable, moveSentence, moveShortcuts } from '../util/treeTableMoves.js';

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
    mixedIds = [],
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
    frame = 'default',
    depth = 2,
    reorderable = false,
    onReorder = () => {},
    reparent = false,
    pinLocked = false,
    announcementTemplate = '',
    gripLabel = '',
    topDropHeadLabel = '',
    topDropLabel = '',
    topRefusedLabel = '',
    filtered = '',
    parentTemplate = '',
    class: extraClass = '',
    ...rest
  } = $props();

  const localize = getContext(APP_LOCALIZER);
  const localizeOr = formatOrWith(localize);
  const { word, childCount, chevronName } = treeTableWords(localizeOr);

  const id = $props.id();
  const stem = $derived(own(idStem) || id);
  const tree = $derived(treeNodesOf(rows, depth));
  const flat = $derived(queryText(filtered) !== '');
  const inParent = (parent) => word('InParent', parentTemplate, { parent });
  const nodes = $derived(flat ? filteredNodesOf(tree, filtered, inParent) : tree);
  const moving = $derived(Boolean(reorderable) && !flat && depth !== 3);
  const moveRules = $derived({ reparent: Boolean(reparent), pinLocked: Boolean(pinLocked) });
  // Controlled: the caller's open ids, which a toggle overrides until `expandedIds` is passed again.
  let controlledIds = $derived(Array.isArray(expandedIds) ? idSetOf(expandedIds) : null);
  // Uncontrolled: the parents the viewer closed, so a parent the rows newly carry draws open.
  let closedIds = $state(idSetOf([]));
  const openIds = $derived(controlledIds ?? openIdsOf(nodes, closedIds));
  const shown = $derived(shownNodesOf(nodes, openIds));
  const checked = $derived(idSetOf(checkedIds));
  const mixed = $derived(idSetOf(mixedIds));
  const selected = $derived(idText(selectedKey));
  let focusedId = $state('');
  let focusedParent = '';
  let focusWasInside = false;
  let body = $state(null);

  const isRowHeader = (column) => Boolean(column?.rowHeader);
  const treeColumn = $derived(Math.max(0, columns.findIndex(isRowHeader)));
  const drawn = $derived(columns.length > 0 ? columns : [{ key: '', label: '' }]);
  const tabStop = $derived(tabStopOf(shown, [focusedId, selected]));
  const plain = $derived(frame === 'plain');

  const checkName = $derived(word('Check', checkLabel));
  const lockedName = $derived(word('Locked', lockedLabel));
  const ids = $derived(treeTableIds(stem, drawn, treeColumn, !plain));
  const glyphOf = (node) =>
    (!flat && openIds.has(node.id) && own(node.row.iconOpen)) || own(node.row.icon);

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

  const drag = createTreeTableMover(() => ({ nodes: tree, openIds, rules: moveRules, moving }));

  // A drag that leaves the table marks no drop. A listener, as the treegrid takes no handler.
  $effect(() => drag.watchLeave(body));

  // A drag begun on a grip selects its row.
  function lift(event, node) {
    drag.start(event, node);
    select(node);
  }

  // The zones' words: the header's and the tail's, or the header's while it takes no drop.
  function zoneWords(where) {
    const data = { name: drag.dragLabel };
    if (!drag.topMove) return word('DropTopRefused', topRefusedLabel, data);
    if (where === 'top') return word('DropTopHead', topDropHeadLabel, data);
    return word('DropTop', topDropLabel, data);
  }

  // The move's words and rows are read before the caller hears it, as its update may land at once.
  function report(move, byKey) {
    if (!move) return;
    const from = tree;
    const sentence = moveSentence(localize, from, move, announcementTemplate);
    const parent = from.find((node) => node.id === move.parentId);
    if (parent && !openIds.has(parent.id)) toggle(parent, true);
    onReorder(move.id, move.parentId, move.index);
    drag.heard(move, byKey, sentence, from);
    const landed = drag.redrawn(tree);
    if (landed && shown.some((node) => node.id === landed)) focusRow(landed);
  }

  // A key's move refocuses its row and speaks once the caller's rows put it where the move did.
  // Otherwise an update that removes or hides the focused row hands focus to its parent, else the
  // tab stop.
  $effect.pre(() => {
    void shown;
    focusWasInside = Boolean(body?.contains(body.ownerDocument.activeElement));
  });

  $effect(() => {
    const shownIds = shown.map((node) => node.id);
    const moved = untrack(() => drag.redrawn(tree));
    if (moved) {
      if (shownIds.includes(moved)) untrack(() => focusRow(moved));
      return;
    }
    if (!focusWasInside || !body || body.contains(body.ownerDocument.activeElement)) return;
    untrack(() => {
      const next = shownIds.includes(focusedParent) ? focusedParent : tabStop;
      if (next) focusRow(next);
    });
  });

  function check(node) {
    if (checkable && node.row.checkLocked !== true) onCheck(node.id, !checked.has(node.id));
  }

  function select(node) {
    if (onSelectRow) onSelectRow(node.id);
  }

  // The row hears every press in it: on a chevron it opens or closes, on the box's input it
  // checks, elsewhere in the check cell nothing, and anywhere else it selects, else checks.
  function press(event, node) {
    const target = event.target;
    if (target?.closest?.('[data-tree-table-chevron]')) {
      toggle(node, !openIds.has(node.id));
      focusRow(node.id);
    } else if (target?.matches?.('[data-tree-table-control] input')) {
      check(node);
      focusRow(node.id);
    } else if (!target?.closest?.('[data-tree-table-control]')) {
      if (onSelectRow) select(node);
      else check(node);
    }
  }

  function keydown(event, index) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey) return;
    const node = shown[index];
    if (event.altKey) {
      report(drag.key(event, node), true);
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (event.key === ' ' || !onSelectRow) check(node);
      else select(node);
      return;
    }
    const move = treeKeyMove(shown, index, event.key, openIds);
    if (!move && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (move?.toggle) toggle(node, move.expanded);
    else if (move?.focus) focusRow(move.focus);
  }

  const pressEmpty = () => onEmptyAction();
  const emptyAction = $derived((onEmptyAction && own(empty?.action?.label)) || '');
  const rungs = $derived(rungClassesOf(drawn));
  const gridStyle = $derived(gridStyleOf(drawn, treeColumn, checkable, density === 'compact'));
  const showsHead = $derived(headShown(heading, count) || Boolean(search) || Boolean(actions));
</script>

{#snippet grip(node)}
  {#if moving}
    {@const movable = isMovable(node, true)}
    <span
      class={['fabricate-tree-table-grip', !movable && 'is-fixed']}
      draggable={movable}
      aria-hidden="true"
      data-tree-table-grip={movable ? '' : undefined}
      data-tooltip-text={movable ? word('Grip', gripLabel) : undefined}
      ondragstart={(event) => lift(event, node)}
      ondragend={() => drag.end()}
      >{#if movable}<i class="fas fa-grip-vertical"></i>{/if}</span
    >
  {/if}
{/snippet}

{#snippet treeCell(node)}
  {@const open = openIds.has(node.id)}
  <span class="fabricate-tree-table-name">
    {#if node.level === 2 && guides && depth !== 3}
      <span class={guideClassOf(node)} aria-hidden="true"></span>
    {/if}
    {@render grip(node)}
    {#if node.level > 1 && (isParent(node) || own(node.row.img))}
      <span class="fabricate-tree-table-step" aria-hidden="true"></span>
    {/if}
    {#if isParent(node)}
      <IconButton
        icon={open ? 'fas fa-chevron-down' : 'fas fa-chevron-right'}
        ariaLabel={chevronName(node.row.label, open)}
        role="ghost"
        size="22"
        tabindex="-1"
        data-keyboard-focus="true"
        aria-expanded={open}
        class="fabricate-tree-table-chevron"
        data-tree-table-chevron=""
      />
    {:else if !flat && !own(node.row.img)}
      <span class="fabricate-tree-table-gutter" aria-hidden="true"></span>
    {/if}
    {#if own(node.row.img)}
      <Medallion art={node.row.img} alt="" size={30} />
      <span class="fabricate-tree-table-stack">{@render words(node)}</span>
    {:else}
      {#if glyphOf(node)}
        <Medallion
          icon={glyphOf(node)}
          size={22}
          variant="glyph-chip"
          ink={node.row.muted === true ? 'neutral' : ''}
        />
      {/if}
      {@render words(node)}
    {/if}
  </span>
{/snippet}

{#snippet words(node)}
  <span
    class="fabricate-tree-table-label"
    id={ids.label(node.id)}
    data-tooltip-text={plain ? own(node.row.label) || undefined : undefined}
    >{node.row.label ?? ''}</span
  >
  {#if node.row.locked === true}
    <span class="fabricate-tree-table-lock" data-tooltip-text={lockedName}
      ><i class="fas fa-lock" aria-hidden="true"></i><span
        class="visually-hidden"
        id={ids.lock(node.id)}>{lockedName}</span
      ></span
    >
  {/if}
  {#if isParent(node) && !plain}<Chip density="row" mono id={ids.count(node.id)}
      >{childCount(node.childIds.length, childCountTemplate)}</Chip
    >{/if}
  {#if own(node.row.sub)}<span class="fabricate-tree-table-sub" id={ids.sub(node.id)}
      >{node.row.sub}</span
    >{/if}
{/snippet}

{#snippet dropZone(where, place)}
  {#if drag.topMove || (where === 'top' && drag.dragTop)}
    <div
      class={[
        'fabricate-tree-table-drop',
        place,
        !drag.topMove && 'is-refused',
        drag.zoneLit(where) && 'is-drop-end',
      ]}
      aria-hidden="true"
      data-tree-table-drop={where}
      ondragover={(event) => drag.over(event, null, where)}
      ondrop={(event) => report(drag.drop(event), false)}
    >
      {#if where === 'top'}<i class="fas fa-layer-group"></i>{/if}{zoneWords(where)}
    </div>
  {/if}
{/snippet}

{#snippet cellContent(node, column)}
  {@const kind = cellKind(column)}
  {@const value = node.row[column.key]}
  {#if kind === 'chip'}<DataTableChips chips={chipsCell(value)} />
  {:else if kind === 'figure'}
    {@const words = figureWords(column.cellLabel, value, node.row)}
    {#if words.before}<span class="visually-hidden">{words.before}</span>{/if}<span
      aria-hidden={words.spoken || undefined}>{figureCell(value)}</span
    >{#if words.after}<span class="visually-hidden">{words.after}</span>{/if}
  {:else if kind === 'text'}{value ?? ''}{/if}
{/snippet}

<div
  class={[
    'fabricate-tree-table',
    density === 'compact' && 'is-compact',
    moving && 'is-reorderable',
    onSelectRow && 'is-selectable',
    checkable && !onSelectRow && 'is-check-rows',
    plain && 'is-plain',
    rungs.some(Boolean) && 'has-hide-below',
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
        style={gridStyle}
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
              class={['fabricate-tree-table-column', endClassOf(column), rungs[index]]}
              role="columnheader">{column.label ?? ''}</span
            >
          {/each}
          {@render dropZone('top', 'is-top')}
        </div>
        {#each shown as node, index (node.id)}
          {@const isSelected = node.id === selected}
          <div
            class={rowClassOf(node, isSelected, drag.dragId, drag.markOf(node), checked)}
            data-keyboard-focus="true"
            role="row"
            id={ids.row(node.id)}
            data-tree-table-row={node.id}
            data-level={node.level}
            tabindex={node.id === tabStop ? 0 : -1}
            aria-level={node.level}
            aria-posinset={node.posinset}
            aria-setsize={node.setsize}
            aria-expanded={isParent(node) ? openIds.has(node.id) : undefined}
            aria-selected={onSelectRow ? isSelected : undefined}
            aria-labelledby={ids.name(node)}
            aria-describedby={ids.description(node)}
            aria-keyshortcuts={(moving && moveShortcuts(tree, node.id, moveRules)) || undefined}
            ondragover={(event) => drag.over(event, node)}
            ondrop={(event) => report(drag.drop(event, node), false)}
            onclick={(event) => press(event, node)}
            onfocusin={() => ([focusedId, focusedParent] = [node.id, node.parentId])}
            onkeydown={(event) => keydown(event, index)}
          >
            {#if checkable}
              <span
                class="fabricate-tree-table-cell is-check"
                role="gridcell"
                data-tree-table-control=""
              >
                <SelectionCheckbox
                  checked={checked.has(node.id) || node.row.checkLocked === true}
                  indeterminate={mixed.has(node.id)}
                  disabled={node.row.checkLocked === true}
                  tabindex="-1"
                  data-keyboard-focus="true"
                  aria-labelledby={`${stem}-check ${ids.label(node.id)}`}
                  aria-describedby={own(node.row.sub) ? ids.sub(node.id) : undefined}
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
                    endClassOf(column),
                    cellKind(column) === 'figure' && 'is-mono',
                    rungs[columnIndex],
                  ]}
                  id={ids.cell(node.id, columnIndex)}
                  role="gridcell">{@render cellContent(node, column)}</span
                >
              {/if}
            {/each}
          </div>
        {/each}
        {@render dropZone('tail', 'is-tail')}
      </div>
    </div>
  {:else}
    <div class="fabricate-tree-table-empty">
      <EmptyState icon={empty?.icon ?? ''} title={empty?.title ?? ''} hint={empty?.hint ?? ''}
        >{#if emptyAction}<Button onclick={pressEmpty}>{emptyAction}</Button>{/if}</EmptyState
      >
    </div>
  {/if}
  <p class="visually-hidden" aria-live="polite" data-tree-table-status>{drag.spoken}</p>
</div>
