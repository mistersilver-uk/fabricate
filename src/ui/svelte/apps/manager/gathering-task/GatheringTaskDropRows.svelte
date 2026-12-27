<!--
  A d100 task's drop rules: one `SortableList` row per rule, each a component `PickerRow` on two
  lines: its subject, band and marks, then its chance and Fixed | Rolled amount. Rows are numbered
  and reordered under every Rewards rule but "All successful drops", where order decides nothing.
  A row opens in place to its chance modifiers, and opening one selects it, which the modifier
  pickers and search read; its body's foot duplicates the rule. The footer adds a rule, and takes a
  dropped Item.

  Focus: Add drop rule moves to the new row's search with its list shut, and Duplicate rule to the copy's disclosure; a
  removed row hands focus to the next row's remove, or to Add drop rule when it was the last.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ChanceSlider from '../../../components/ChanceSlider.svelte';
  import Chip from '../../../components/Chip.svelte';
  import ItemDropZone from '../../../components/ItemDropZone.svelte';
  import PickerRow from '../../../components/PickerRow.svelte';
  import PickerRowAmount from '../../../components/PickerRowAmount.svelte';
  import SortableList from '../../../components/SortableList.svelte';
  import { componentCatalogue, resultAmountInvalid } from '../../../components/resultRows.js';
  import { dragDrop } from '../../../actions/dragDrop.js';
  import { createPendingFocus } from '../../../util/pendingFocus.js';
  import { focusQuietly } from '../../../util/typeaheadCombobox.svelte.js';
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
  import GatheringModifierEditor from '../environment/GatheringModifierEditor.svelte';

  let {
    text,
    task = null,
    dropRows = [],
    selectedRowId = '',
    rewardRules = null,
    // The system's gathering check, whose failure rule decides which faces drop nothing.
    gatheringCheck = null,
    managedItemOptions = [],
    // Records of `{ id, tags }`, so a rule's search finds a component by one of its tags.
    componentTags = [],
    // `createDropModifierEditor`'s readers and writers; null draws no row body.
    modifierEditor = null,
    onUpdateTask = () => {},
    onAddDrop = () => {},
    onSelectDrop = () => {},
    onUpdateDrop = () => {},
    onDeleteDrop = () => {},
    onDuplicateDrop = () => {},
    onImportDrop = () => {},
  } = $props();

  const KINDS = ['component'];
  const ROW_HOOK = 'data-gathering-task-drop-id';
  const catalogue = $derived(componentCatalogue(managedItemOptions, componentTags));
  const ordered = $derived(
    !keepsEveryHit(normalizeGatheringRules(rewardRules ?? {}).rewardSelectionMode)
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
  // The opened row, shown only while it is the selected one, and forgotten once the selection
  // leaves it, so a rule the selection returns to stays closed.
  let openId = $state('');
  const expandedId = $derived(openId && openId === selectedRowId ? openId : '');
  $effect(() => {
    if (openId && openId !== selectedRowId) openId = '';
  });

  function toggle(id) {
    openId = id;
    if (id && id !== selectedRowId) onSelectDrop(id);
  }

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

  // The list's name for a rule, its position first, so two rules for one component differ.
  const ruleName = (row) =>
    text('FABRICATE.Admin.Manager.Environment.Tasks.DropRows.RuleName', 'Rule {index}: {name}')
      .replace('{index}', () => String(dropRows.findIndex((entry) => entry.id === row?.id) + 1))
      .replace('{name}', () => nameOf(row));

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
    if (id !== valueOf(row).id)
      Object.assign(patch, { componentId: id, itemUuid: '', systemItemId: '', name: '' });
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
    pending.arm({ count: dropRows.length });
    onAddDrop();
  }

  function duplicate(row) {
    pending.arm({ count: dropRows.length, duplicated: true });
    onDuplicateDrop(row.id);
  }

  function remove(row) {
    const index = dropRows.findIndex((entry) => entry.id === row.id);
    pending.arm({ removed: row.id, next: dropRows[index + 1]?.id ?? '' });
    onDeleteDrop(row.id);
  }

  // An Item dropped on the adder is imported as a new rule.
  function dropOnAdder(data) {
    onImportDrop(data);
    return true;
  }

  const rowSelector = (id) => `[${ROW_HOOK}="${id}"]`;
  function focusTarget(request) {
    if (request.duplicated)
      return root?.querySelector(`[data-sortable-disclosure="${selectedRowId}"]`);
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
      (request) => focusQuietly(focusTarget(request))
    );
  });
</script>

{#snippet line(row)}
  {@const rate = normalizeRateForTier(row?.dropRate ?? 1)}
  {@const modifiers = modifierCount(row)}
  {@const invalid = resultAmountInvalid(row, text)}
  <PickerRow
    value={valueOf(row)}
    kinds={KINDS}
    {catalogue}
    openOnEmpty
    amount={false}
    removable={false}
    {invalid}
    labels={isLegacyDrop(row) ? legacyLabels : {}}
    class="is-result"
    onChange={(value) => change(row, value)}
  >
    {#snippet subjectControls()}
      <span class="manager-recipe-subject-controls">
        <Chip density="row" data-gathering-drop-rarity={dropRateTierClass(rate)}
          >{bandName(rate, text)}</Chip
        >
      </span>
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
    {#snippet detail()}
      <div class="manager-gathering-drop-odds">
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
        <PickerRowAmount
          value={valueOf(row)}
          amount={{ fill: true }}
          name={nameOf(row)}
          rollable
          invalid={invalid.amount || ''}
          onChange={(patch) => change(row, { ...valueOf(row), ...patch })}
        />
      </div>
    {/snippet}
  </PickerRow>
{/snippet}

{#snippet modifierBody(row)}
  {@const heading = `manager-gathering-drop-modifiers-${row.id}`}
  <div
    class="manager-gathering-drop-modifiers"
    role="group"
    aria-labelledby={heading}
    data-gathering-drop-modifier-body={row.id}
  >
    <span class="manager-gathering-drop-modifiers-head" id={heading}
      ><Kicker as="span"
        >{text(
          'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.ChanceModifiers',
          'Chance modifiers'
        )}</Kicker
      ></span
    >
    <GatheringModifierEditor
      subject="drop"
      {row}
      idPrefix={`drop-${row.id}`}
      suggestions={modifierEditor.suggestions}
      characterModifierLibrary={modifierEditor.characterModifierLibrary}
      bind:characterModifierSearchTerm={
        () => modifierEditor.searchTerm, (term) => (modifierEditor.searchTerm = term)
      }
      {...modifierEditor.readers}
      {...modifierEditor.forRow(row.id)}
    />
    <span class="manager-gathering-drop-modifiers-foot">
      <Button
        role="ghost"
        size="28"
        data-gathering-duplicate-drop={row.id}
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.DuplicateNamed',
          'Duplicate {name}'
        ).replace('{name}', () => ruleName(row))}
        onclick={() => duplicate(row)}
      >
        <i class="fas fa-copy" aria-hidden="true"></i>
        <span
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Duplicate',
            'Duplicate rule'
          )}</span
        >
      </Button>
    </span>
  </div>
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
  <div class="manager-gathering-drop-rows" bind:this={root}>
    <SortableList
      items={dropRows}
      itemLabel={ruleName}
      announcedLabel={nameOf}
      numbered={ordered}
      reorderable={ordered}
      removable
      removeIcon="fas fa-trash"
      ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.DropRules', 'Drop rules')}
      expandable={Boolean(modifierEditor)}
      {expandedId}
      onToggle={toggle}
      rowClass={() => 'manager-gathering-drop-row'}
      rowData={(row) => ({ [ROW_HOOK]: row.id })}
      onReorder={reorder}
      onRemove={remove}
      row={line}
      body={modifierEditor ? modifierBody : undefined}
      footer={adder}
    />
  </div>
</GatheringTaskCard>

<style>
  .manager-gathering-drop-rows {
    container: fabricate-drop-rows / inline-size;
    min-width: 0;
  }

  /* Under the width a subject and its band need, the band starts a line of its own on every row, so
     a longer band word never wraps alone. */
  @container fabricate-drop-rows (max-width: 640px) {
    .manager-gathering-drop-rows :global(.fabricate-picker-row > .manager-recipe-subject-controls) {
      flex: 1 0 40%;
    }
  }

  /* The second line, from the row's own left edge: the chance grows, the amount keeps its size. */
  .manager-gathering-drop-odds {
    display: flex;
    flex: 0 0 100%;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }

  .manager-gathering-drop-chance {
    display: flex;
    flex: 1 1 200px;
    min-width: 0;
  }

  .manager-gathering-drop-chance > :global(*) {
    flex: 1 1 auto;
  }

  /* Room for a three-digit chance beside its unit, as the rail's rate field has. */
  .manager-gathering-drop-chance :global(.manager-drop-rate-value) {
    grid-template-columns: 64px minmax(0, 1fr);
  }

  .manager-gathering-drop-odds > :global(.fab-picker-row-amount-formula) {
    flex: 1 1 200px;
  }

  /* The opened body sets the three condition cards side by side, the character card below them. */
  .manager-gathering-drop-modifiers {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-gathering-drop-modifiers > :global(*) {
    flex: 1 1 220px;
    min-width: 0;
  }

  .manager-gathering-drop-modifiers > :global(.manager-character-modifier-row-card),
  .manager-gathering-drop-modifiers > .manager-gathering-drop-modifiers-head,
  .manager-gathering-drop-modifiers > .manager-gathering-drop-modifiers-foot {
    flex-basis: 100%;
  }

  /* A bound's stepper keeps its own width on the full-width character group. */
  .manager-gathering-drop-modifiers :global(.manager-character-modifier-row-bounds > *) {
    flex: 0 1 12rem;
  }

  /* A narrow window gives the rows the list's tighter rhythm, and a Rolled expression a whole line. */
  @container fabricate-manager (max-width: 680px) {
    .manager-gathering-drop-rows
      :global(.manager-gathering-drop-row > .fabricate-sortable-list-line) {
      gap: var(--fab-space-2);
      padding: var(--fab-space-2);
    }

    .manager-gathering-drop-odds
      :global(.fab-picker-row-amount-formula.is-fill > .fab-picker-row-amount-field) {
      flex-basis: 100%;
    }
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
