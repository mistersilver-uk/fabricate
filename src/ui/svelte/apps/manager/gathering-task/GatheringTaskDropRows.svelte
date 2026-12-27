<!--
  A d100 task's drop rules: one `SortableList` row per rule, each a component `PickerRow` with its
  chance and rarity before its Fixed | Rolled amount. Rows are numbered and reordered under every
  Rewards rule but "All successful drops", where order decides nothing. Focus inside a row selects
  it, so the rail edits its modifiers. The search above the rows filters them, which then
  drop their numbers and grips, since a filtered list cannot show or change the whole order. The
  footer adds a rule, and takes a dropped Item or a dragged component as a new one.

  Focus: Add drop rule moves to the new row's search; a removed row hands focus to the next row's
  remove, or to Add drop rule when it was the last.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import ChanceSlider from '../../../components/ChanceSlider.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import ItemDropZone from '../../../components/ItemDropZone.svelte';
  import PickerRow from '../../../components/PickerRow.svelte';
  import SearchField from '../../../components/SearchField.svelte';
  import SortableList from '../../../components/SortableList.svelte';
  import { componentCatalogue, resultAmountInvalid } from '../../../components/resultRows.js';
  import { dragDrop } from '../../../actions/dragDrop.js';
  import { createPendingFocus } from '../../../util/pendingFocus.js';
  import {
    dropRateTierClass,
    dropRateTierColor,
    normalizeRateForTier,
  } from '../../../util/dropRateTier.js';
  import { d100NeverGranted } from '../../../../../systems/gatheringD100Odds.js';
  import { keepsEveryHit, normalizeGatheringRules } from '../../../../../systems/gatheringRules.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import { bandName, isLegacyDrop, managedItemFor } from './taskEditorLookups.js';
  import { dropRuleTarget } from './gatheringTaskReadiness.js';

  let {
    text,
    task = null,
    dropRows = [],
    selectedRowId = '',
    rewardRules = null,
    // The system's gathering check, whose failure rule decides which faces drop nothing.
    gatheringCheck = null,
    managedItemOptions = [],
    onUpdateTask = () => {},
    onAddDrop = () => {},
    onSelectDrop = () => {},
    onUpdateDrop = () => {},
    onDeleteDrop = () => {},
    onImportDrop = () => {},
  } = $props();

  const KINDS = ['component'];
  const ROW_HOOK = 'data-gathering-task-drop-id';
  const catalogue = $derived(componentCatalogue(managedItemOptions));
  let searchTerm = $state('');
  const needle = $derived(searchTerm.trim().toLowerCase());
  const shown = $derived(
    needle
      ? dropRows.filter((row) =>
          `${nameOf(row)} ${row.itemUuid || ''}`.toLowerCase().includes(needle)
        )
      : dropRows
  );
  const ordered = $derived(
    !needle && !keepsEveryHit(normalizeGatheringRules(rewardRules ?? {}).rewardSelectionMode)
  );
  const neverGranted = $derived(
    new Set(
      d100NeverGranted(task, {
        system: { gatheringCraftingCheck: gatheringCheck },
        rules: rewardRules,
      })
    )
  );
  const legacyLabels = $derived({
    missing: text('FABRICATE.Admin.Manager.Environment.Tasks.DropRows.LegacyItem', 'Legacy item'),
    missingHint: text(
      'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.LegacyItemHint',
      'This rule names a Foundry item from before components. Pick a component for it.'
    ),
  });
  const pending = createPendingFocus();
  let root = $state(null);

  // A legacy rule's uuid stands in its id, so the row draws the missing face rather than a search.
  const valueOf = (row) => ({
    kind: 'component',
    id: row?.componentId || (isLegacyDrop(row) ? row.itemUuid : ''),
    tags: [],
    tagMatch: 'any',
    quantity: row?.quantity,
    quantityFormula: row?.quantityFormula,
  });

  const nameOf = (row) =>
    managedItemFor(managedItemOptions, row?.componentId)?.name ||
    row?.name ||
    row?.itemUuid ||
    text('FABRICATE.Admin.Manager.Environment.Tasks.UnresolvedDrop', 'Unresolved drop');

  function modifierCount(row) {
    const conditions = row?.conditionModifiers ?? {};
    const lists = [conditions.biome, conditions.timeOfDay, conditions.weather];
    lists.push(row?.characterModifiers);
    return lists.reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
  }

  // Only what changed is written; an `undefined` formula is the Fixed amount, which stores none.
  function change(row, value) {
    const patch = {};
    const id = value?.id ?? '';
    if (id !== valueOf(row).id) {
      Object.assign(patch, { componentId: id, itemUuid: '', systemItemId: '', name: '' });
      if (id) patch.enabled = true;
    }
    if (value?.quantity !== row.quantity) patch.quantity = value?.quantity;
    if (value?.quantityFormula !== row.quantityFormula)
      patch.quantityFormula = value?.quantityFormula;
    if (Object.keys(patch).length > 0) onUpdateDrop(row.id, patch);
  }

  function reorder(from, to) {
    const next = dropRows.filter((_, index) => index !== from);
    next.splice(to, 0, dropRows[from]);
    onUpdateTask({ dropRows: next });
  }

  function add() {
    searchTerm = '';
    pending.arm({ count: dropRows.length });
    onAddDrop();
  }

  function remove(row) {
    const index = shown.findIndex((entry) => entry.id === row.id);
    pending.arm({ removed: row.id, next: shown[index + 1]?.id ?? '' });
    onDeleteDrop(row.id);
  }

  // A component dragged from the browser becomes a new rule; anything else is imported as one.
  function dropOnAdder(data) {
    if (data?.type === 'FabricateManagedComponent' && data.componentId) {
      onAddDrop({ componentId: data.componentId });
      return true;
    }
    onImportDrop(data);
    return true;
  }

  function selectFrom(event) {
    const id = event.target?.closest?.(`[${ROW_HOOK}]`)?.getAttribute(ROW_HOOK);
    if (id && id !== selectedRowId) onSelectDrop(id);
  }

  const rowSelector = (id) => `[${ROW_HOOK}="${id}"]`;
  function focusTarget(request) {
    if (request.removed === undefined) {
      return root?.querySelector(
        `${rowSelector(selectedRowId)} .manager-recipe-option-name-field input`
      );
    }
    if (request.next)
      return root?.querySelector(`${rowSelector(request.next)} [data-sortable-remove]`);
    return root?.querySelector('[data-gathering-add-drop="footer"]');
  }

  $effect(() => {
    const ids = dropRows.map((row) => row.id);
    const selected = selectedRowId;
    pending.settle(
      (request) =>
        request.removed === undefined
          ? ids.length > request.count && ids.includes(selected)
          : !ids.includes(request.removed),
      (request) => focusTarget(request)?.focus()
    );
  });
</script>

{#snippet line(row)}
  {@const rate = normalizeRateForTier(row?.dropRate ?? 1)}
  {@const modifiers = modifierCount(row)}
  <PickerRow
    value={valueOf(row)}
    kinds={KINDS}
    {catalogue}
    rollable
    removable={false}
    invalid={resultAmountInvalid(row, text)}
    labels={isLegacyDrop(row) ? legacyLabels : {}}
    class="is-result"
    onChange={(value) => change(row, value)}
  >
    {#snippet leading()}
      <span class="manager-gathering-drop-chance">
        <ChanceSlider
          value={rate}
          numberLabel={text(
            'FABRICATE.Admin.Manager.Environment.Tasks.DropChancePercent',
            'Drop chance percent'
          )}
          rangeLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.DropChance', 'Drop chance')}
          resolveColor={dropRateTierColor}
          controlClass={dropRateTierClass(rate)}
          stopPropagation={true}
          numberInputProps={{ 'data-validation-target': dropRuleTarget(row.id) }}
          onChange={(dropRate) => onUpdateDrop(row.id, { dropRate })}
        />
      </span>
      <Chip density="row" data-gathering-drop-rarity={dropRateTierClass(rate)}
        >{bandName(rate, text)}</Chip
      >
    {/snippet}
    {#snippet trailing()}
      {#if neverGranted.has(row.id)}
        <Chip
          density="row"
          tone="warning"
          icon="fas fa-triangle-exclamation"
          title={text(
            'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.NeverGrantedHint',
            'Whenever this rule hits, the Rewards rule keeps another rule.'
          )}
          data-gathering-drop-never-granted=""
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.NeverGranted',
            'Never granted'
          )}</Chip
        >
      {/if}
      {#if modifiers > 0}
        <Chip density="row" tone="neutral" data-gathering-drop-modifiers={modifiers}
          >{modifiers === 1
            ? text('FABRICATE.Admin.Manager.Environment.Tasks.DropRows.ModifierOne', '1 modifier')
            : text(
                'FABRICATE.Admin.Manager.Environment.Tasks.DropModifierCount',
                '{count} modifiers'
              ).replace('{count}', String(modifiers))}</Chip
        >
      {/if}
    {/snippet}
  </PickerRow>
{/snippet}

{#snippet search()}
  <SearchField
    bind:value={searchTerm}
    placeholder={text(
      'FABRICATE.Admin.Manager.Environment.Tasks.SearchDropsPlaceholder',
      'Search drop rules...'
    )}
    ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.SearchDrops', 'Search drop rules')}
    data-gathering-drop-search=""
  />
{/snippet}

{#snippet adder()}
  <li
    class="manager-gathering-drop-adder"
    use:dragDrop={{ onDrop: dropOnAdder, activeClass: 'is-drop-active' }}
  >
    <Button role="dashed" fullWidth data-gathering-add-drop="footer" onclick={add}>
      <i class="fas fa-plus" aria-hidden="true"></i>
      <span>{text('FABRICATE.Admin.Manager.Environment.Tasks.AddDrop', 'Add drop rule')}</span>
    </Button>
    <ItemDropZone
      compact
      kind="gathering-drop-rule"
      emptyIcon="fas fa-file-import"
      title={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.DropItem',
        'Drop an Item to add it as a rule'
      )}
      onDrop={(data) => onImportDrop(data)}
    />
  </li>
{/snippet}

<GatheringTaskCard
  class="manager-task-drop-rules-card"
  title={text('FABRICATE.Admin.Manager.Environment.Tasks.DropRules', 'Drop rules')}
  hint={dropRows.length === 0
    ? text('FABRICATE.Admin.Manager.Environment.Tasks.NoDrops', 'No drops have been added.')
    : ''}
  data-gathering-task-drop-rules=""
>
  <div class="manager-gathering-drop-rows" bind:this={root} onfocusin={selectFrom}>
    {#if dropRows.length > 0}{@render search()}{/if}
    {#if shown.length === 0 && needle}
      <EmptyState
        inline
        filtered
        icon="fas fa-search"
        title={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.EmptyDropSearchTitle',
          'No drop rules match this search'
        )}
        data-gathering-drop-search-empty=""
      />
    {/if}
    <SortableList
      items={shown}
      itemLabel={nameOf}
      numbered={ordered}
      reorderable={ordered}
      removable
      removeIcon="fas fa-trash"
      ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.DropRules', 'Drop rules')}
      rowClass={(row) => (row.id === selectedRowId ? 'is-selected' : '')}
      rowData={(row) => ({ [ROW_HOOK]: row.id })}
      onReorder={reorder}
      onRemove={remove}
      row={line}
      footer={adder}
    />
  </div>
</GatheringTaskCard>

<style>
  .manager-gathering-drop-rows {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* Room for a three-digit chance beside its unit, as the rail's rate field has. */
  .manager-gathering-drop-chance :global(.manager-drop-rate-value) {
    grid-template-columns: 64px minmax(0, 1fr);
  }

  /* The slider keeps a readable track wherever the row's controls wrap. */
  .manager-gathering-drop-chance {
    display: inline-flex;
    flex: 0 1 200px;
    min-width: 150px;
  }

  .manager-gathering-drop-adder {
    display: grid;
    gap: var(--fab-space-2);
    list-style: none;
  }

  /* `dragDrop` writes the class, so the compiler cannot see it; a dragged component lights the adder. */
  .manager-gathering-drop-adder:global(.is-drop-active) {
    outline: 1px dashed var(--fab-success);
    background: var(--fab-success-soft);
  }
</style>
