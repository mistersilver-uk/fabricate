<!--
  A d100 gathering task's Drop Rules card: a searchable, paged `DataTable` of
  drop rules, with a rank column under ranked rewards. The search and Add drop rule sit in the
  table's footer, outside its sideways scroll, so a wide rolled amount never pushes them out of view. The search and page are bound from the view,
  so they survive a tab switch. `selectedRowId` is the row the rail edits; a component drop on a row
  assigns and selects it, and any other drop goes to `onImportDrop(rowId, data)`.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import DataTable from '../../../components/DataTable.svelte';
  import { withRowData } from '../../../util/dataTableCells.js';
  import SearchField from '../../../components/SearchField.svelte';
  import { dragDrop } from '../../../actions/dragDrop.js';
  import GatheringTaskDropCell from './GatheringTaskDropCell.svelte';
  import { managedItemFor } from './taskEditorLookups.js';
  import { isRankedSelection } from '../../../../../systems/gatheringRules.js';
  import { normalizeQuantityFormula } from '../../../../../utils/rollFormulaRollability.js';

  let {
    text,
    dropRows = [],
    selectedRowId = '',
    rewardRules = null,
    managedItemOptions = [],
    weatherOptions = [],
    timeOfDayOptions = [],
    biomeOptions = [],
    characterModifierLibrary = [],
    searchTerm = $bindable(''),
    pageIndex = $bindable(0),
    pageSize = $bindable(5),
    onAddDrop = () => {},
    onSelectDrop = () => {},
    onUpdateDrop = () => {},
    onMoveDrop = () => {},
    onImportDrop = () => {},
  } = $props();

  const normalizedSearchTerm = $derived(searchTerm.trim().toLowerCase());
  const filteredRows = $derived(
    dropRows.filter((row) => {
      const item = managedItemFor(managedItemOptions, row.componentId);
      const haystack = `${row.name || ''} ${item?.name || ''} ${row.itemUuid || ''}`.toLowerCase();
      return !normalizedSearchTerm || haystack.includes(normalizedSearchTerm);
    })
  );
  const paginatedRows = $derived(
    filteredRows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
  );
  const rolledAny = $derived(
    dropRows.some((row) => normalizeQuantityFormula(row?.quantityFormula))
  );
  const rankedMode = $derived(isRankedSelection(rewardRules?.rewardSelectionMode));
  const columns = $derived([
    ...(rankedMode
      ? [
          {
            key: 'rank',
            label: '#',
            ariaLabel: text('FABRICATE.Admin.Manager.Environment.Tasks.DropRank', 'Drop rank'),
            align: 'center',
            width: '44px',
          },
        ]
      : []),
    {
      key: 'component',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.DropComponent', 'Component'),
      rowHeader: true,
    },
    {
      key: 'chance',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.DropChance', 'Drop chance'),
      width: '200px',
    },
    {
      key: 'count',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.DropQuantityColumn', 'Count'),
      align: 'center',
      // A rolled amount's expression sets the column's width, so it reads whole on one line.
      ...(rolledAny ? {} : { width: '56px' }),
    },
    {
      key: 'modifiers',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.Modifiers', 'Modifiers'),
    },
  ]);
  const empty = $derived(
    dropRows.length === 0
      ? {
          icon: 'fas fa-gift',
          title: text(
            'FABRICATE.Admin.Manager.Environment.Tasks.NoDrops',
            'No drops have been added.'
          ),
          action,
        }
      : {
          icon: 'fas fa-search',
          title: text(
            'FABRICATE.Admin.Manager.Environment.Tasks.EmptyDropSearchTitle',
            'No drop rules match this search'
          ),
        }
  );

  $effect(() => {
    if (pageIndex > 0 && pageIndex * pageSize >= filteredRows.length) pageIndex = 0;
  });

  function handleDropZoneDrop(rowId, data) {
    if (data?.type === 'FabricateManagedComponent' && data.componentId) {
      onUpdateDrop(rowId, {
        componentId: data.componentId,
        itemUuid: '',
        systemItemId: '',
        name: '',
        enabled: true,
      });
      onSelectDrop(rowId);
      return;
    }
    onImportDrop(rowId, data);
  }

  // Each row is a drop zone. Its `<tr>` is keyed by the row's id, so the id it closes over never
  // goes stale and a replaced row object needs no `update`, which would hand `dragDrop` the row.
  function dropZone(node, row) {
    const rowId = row.id;
    const zone = dragDrop(node, {
      onDrop: (data) => handleDropZoneDrop(rowId, data),
      activeClass: 'is-drop-active',
    });
    return { destroy: () => zone.destroy() };
  }
</script>

{#snippet action()}
  <Button role="primary" onclick={onAddDrop} data-gathering-add-drop="empty"
    >{text('FABRICATE.Admin.Manager.Environment.Tasks.AddDrop', 'Add drop rule')}</Button
  >
{/snippet}

{#snippet toolbar()}
  <span class="manager-task-drop-controls">
    <SearchField
      density="compact"
      bind:value={searchTerm}
      placeholder={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.SearchDropsPlaceholder',
        'Search drop rules...'
      )}
      ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.SearchDrops', 'Search drop rules')}
    />
    <!-- Primary: the section's create action, the same verb as the empty state's, which is
         also primary. -->
    <Button role="primary" onclick={onAddDrop} data-gathering-add-drop="toolbar">
      <i class="fas fa-plus" aria-hidden="true"></i>
      <span>{text('FABRICATE.Admin.Manager.Environment.Tasks.AddDrop', 'Add drop rule')}</span>
    </Button>
  </span>
{/snippet}

{#snippet cell(row, column)}
  <GatheringTaskDropCell
    {text}
    {row}
    column={column.key}
    rankIndex={dropRows.findIndex((drop) => drop.id === row.id)}
    rowCount={dropRows.length}
    selected={selectedRowId === row.id}
    {managedItemOptions}
    {weatherOptions}
    {timeOfDayOptions}
    {biomeOptions}
    {characterModifierLibrary}
    {onSelectDrop}
    {onUpdateDrop}
    {onMoveDrop}
  />
{/snippet}

<DataTable
  class={`manager-task-drops-card manager-gathering-task-drops-table${rankedMode ? ' is-ranked-mode' : ''}`}
  data-gathering-task-drops-table=""
  heading={text('FABRICATE.Admin.Manager.Environment.Tasks.DropRules', 'Drop Rules')}
  count={filteredRows.length}
  {columns}
  rows={withRowData(paginatedRows, (row) => ({
    'data-gathering-task-drop-id': row.id,
    'data-gathering-task-drop-zone': row.id,
  }))}
  rowKey={(row) => row.id}
  footer={toolbar}
  {cell}
  {empty}
  selectedKey={selectedRowId}
  onSelectRow={(row) => onSelectDrop(row.id)}
  rowAction={dropZone}
  page={pageIndex}
  perPage={pageSize}
  onPageChange={(next) => (pageIndex = next)}
  onPerPageChange={(next) => {
    pageSize = next;
    pageIndex = 0;
  }}
/>
