<!-- Svelte 5 runes mode -->
<!--
  IoTable is the recipe detail's material region and the composition root for its sections, in
  reading order: "What you get", the requirement rail with its single open chooser (the group's
  alternatives as tiles, then its held-stack picker or the shared essence pool when it has either),
  the consumption plan, the legacy set-level essences and the tools. Each section is a card with
  its heading inside; inside a step's card (`nested`) the sections draw without a box.

  Legacy set-level `ingredientSet.essences` are threshold-only and never consumed, so they
  cannot enter an allocation pool and keep their own table (which also preserves the
  pinned `[data-io-group="essences"]` smoke selector).
-->
<script>
  import { formatList as localeFormatList, localize } from '../../../util/foundryBridge.js';
  import { normalizeEssenceIcon } from '../../../util/essenceIcons.js';
  import {
    SLOT_KIND,
    buildConsumptionPlan,
    buildRequirementSlots,
  } from '../../../util/requirementSlots.js';
  import { statusChipTone } from '../../../util/statusChipTone.js';
  import { countText } from '../../../util/craftingQuantityReading.js';
  import Chip from '../../../components/Chip.svelte';
  import IngredientOptionSelector from './IngredientOptionSelector.svelte';
  import RequirementRail from './RequirementRail.svelte';
  import EssencePoolPanel from './EssencePoolPanel.svelte';
  import ConsumptionPlanPanel from './ConsumptionPlanPanel.svelte';
  import { essenceOvershoots } from './essenceOvershoot.js';
  import DataTable from '../../../components/DataTable.svelte';
  import { withRowData } from '../../../util/dataTableCells.js';
  import IoOutputsSection from './IoOutputsSection.svelte';
  import IoToolsSection from './IoToolsSection.svelte';

  let {
    craftability = null,
    result = null,
    onChooseOption = null,
    // Group ids the player has explicitly chosen an option for, so an untouched
    // choice slot reads as a to-do rather than as an error.
    chosenGroupIds = [],
    // Which chooser is open. Resolved (and re-validated) by the store; a static
    // preview passes none and renders no chooser.
    openSlotId = null,
    // A later step's rail, or one whose time gate is armed, is inert preview.
    readOnly = false,
    // True when the read-only rail is the active step's own (a run is in progress).
    inProgress = false,
    announcement = '',
    onOpenSlot = null,
    onPickForMe = null,
    onAllocateEssence = null,
    // Locale-aware list join for the "still to choose" line. Defaults to the bridge's
    // own rather than to null: no ancestor supplies this, so a null default would
    // leave the composition root forwarding a dead wire.
    formatList = localeFormatList,
    // DOM id namespace, so several rails (a multi-step list) never collide.
    idPrefix = 'fabricate-req',
    // True inside a step's card, so its sections draw without a box of their own.
    nested = false,
    // The step this table belongs to when the recipe has several, which prefixes its details keys.
    stepId = '',
    // The ingredient set `craftability` evaluates, which the plan rows' details keys name.
    setId = '',
  } = $props();

  const slots = $derived(buildRequirementSlots(craftability, { chosenGroupIds }));
  const plan = $derived(buildConsumptionPlan(craftability, { chosenGroupIds }));
  const ingredientChoices = $derived(
    Array.isArray(craftability?.ingredientChoices) ? craftability.ingredientChoices : []
  );
  const essences = $derived(
    Array.isArray(craftability?.essenceStates) ? craftability.essenceStates : []
  );
  const tools = $derived(Array.isArray(craftability?.toolStates) ? craftability.toolStates : []);
  const outputs = $derived(Array.isArray(result?.items) ? result.items : []);

  const panelId = $derived(`${idPrefix}-panel`);
  const openSlot = $derived(
    slots.find((slot) => slot.interactive && slot.slotId === openSlotId) ?? null
  );
  // Any open essence slot shows the pool: the shared pool slot, or a group whose chosen
  // alternative is an essence (beneath that group's alternatives).
  const poolOpen = $derived(!readOnly && openSlot?.kind === SLOT_KIND.ESSENCE);
  const openStacks = $derived(
    readOnly || !openSlotId
      ? []
      : ingredientChoices.filter(
          (choice) => choice?.kind === 'stack' && choice.groupId === openSlotId
        )
  );
  const overshoots = $derived(essenceOvershoots(craftability?.essencePool ?? null));

  function essenceLabel(state) {
    return String(state?.name ?? state?.label ?? state?.type ?? state?.essenceType ?? '');
  }
  function essenceIcon(state) {
    return normalizeEssenceIcon(state?.icon);
  }

  const column = (key, label, extra = {}) => ({ key, label: localize(label), ...extra });
  const essenceColumns = [
    column('name', 'FABRICATE.App.Crafting.Io.Columns.Essence', { rowHeader: true }),
    column('have', 'FABRICATE.App.Crafting.Io.Have', { align: 'end' }),
    column('need', 'FABRICATE.App.Crafting.Io.Need', { align: 'end' }),
  ];
</script>

{#snippet essenceCell(state, column)}
  {#if column.key === 'name'}
    <span class="crafting-io-label">
      <i class={`crafting-io-essence-icon ${essenceIcon(state)}`} aria-hidden="true"></i>
      <span class="crafting-io-name">{essenceLabel(state)}</span>
    </span>
  {:else if column.key === 'have'}
    <!-- A word and a count as two children, so the chip's own gap separates them. -->
    <Chip
      density="list"
      emphasis="solid"
      tone={statusChipTone(state.satisfied ? 'success' : 'neutral')}
      ><span>{localize('FABRICATE.App.Crafting.Io.Have')}</span><span>{countText(state.have)}</span
      ></Chip
    >
  {:else}
    <Chip density="list" emphasis="solid" tone={statusChipTone('neutral')}
      ><span>{localize('FABRICATE.App.Crafting.Io.Need')}</span><span>{countText(state.need)}</span
      ></Chip
    >
  {/if}
{/snippet}

<section class="crafting-io" data-recipe-section="io">
  <IoOutputsSection {outputs} {nested} />

  {#if slots.length > 0}
    <div class="crafting-io-group" data-io-group="ingredients">
      {#snippet chooser()}
        <IngredientOptionSelector
          choices={openStacks}
          need={openSlot?.need ?? 0}
          onChoose={onChooseOption}
        />
        {#if poolOpen}
          <EssencePoolPanel
            pool={craftability?.essencePool ?? null}
            {readOnly}
            onAllocate={(itemKey, units) => onAllocateEssence?.(itemKey, units)}
          />
        {/if}
      {/snippet}
      <!-- The rail's chooser owns the one panel region, so a slot with nothing to show opens none. -->
      <RequirementRail
        {slots}
        {openSlotId}
        {readOnly}
        {inProgress}
        {announcement}
        {panelId}
        {nested}
        choices={ingredientChoices}
        {onOpenSlot}
        {onChooseOption}
        {onPickForMe}
        chooser={openStacks.length > 0 || poolOpen ? chooser : null}
      />
      <ConsumptionPlanPanel {plan} {overshoots} {formatList} {nested} {stepId} {setId} />
    </div>
  {/if}

  {#if essences.length > 0}
    <!-- DataTable has no frameless form, so inside a nested step card this table keeps its own frame. -->
    <DataTable
      data-io-group="essences"
      heading={localize('FABRICATE.App.Crafting.Io.Essences')}
      columns={essenceColumns}
      rows={withRowData(essences, (state) => ({
        'data-io-satisfied': state.satisfied ? 'true' : 'false',
      }))}
      rowKey={(state, index) => state.type ?? state.essenceType ?? index}
      cell={essenceCell}
    />
  {/if}

  <IoToolsSection {tools} {stepId} {nested} />
</section>

<style>
  .crafting-io {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .crafting-io-group {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .crafting-io-label {
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-io-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
  }

  .crafting-io-essence-icon {
    flex: 0 0 auto;
    font-size: 14px;
    color: var(--fab-text-muted);
  }
</style>
