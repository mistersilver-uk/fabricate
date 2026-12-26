<!--
  The gathering task's Stamina cost card, rendered only where the system has stamina
  on: the cost per attempt and its per-actor modifiers over the d100 character modifier library,
  each one increasing or decreasing the cost between its own minimum and maximum, and a caption
  saying what a character pays. Writes `staminaCost` and the whole `staminaCostModifiers` list
  through `onUpdateTask`. Adding a modifier focuses its row's modifier select; removing one focuses
  the next row's Remove, else Add modifier.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Field from '../../../components/Field.svelte';
  import Caption from '../../../components/Caption.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import {
    staminaModifierOptions,
    STAMINA_MODIFIER_OPERATORS,
  } from '../gatheringTaskSelectOptions.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';

  let { text, task, characterModifierLibrary = [], onUpdateTask = () => {} } = $props();

  const modifierSelectOptions = $derived(staminaModifierOptions(characterModifierLibrary || []));
  const staminaCostValue = $derived(Number(task?.staminaCost ?? 0));
  const staminaCostModifiers = $derived(
    Array.isArray(task?.staminaCostModifiers) ? task.staminaCostModifiers : []
  );

  const operatorOptions = $derived(
    STAMINA_MODIFIER_OPERATORS.map((operator) => ({
      value: operator.value,
      label: text(operator.labelKey, operator.label),
    }))
  );
  const summary = $derived(
    staminaCostModifiers.length === 0
      ? fill(
          text(
            'FABRICATE.Admin.Manager.Economy.TaskStaminaSummaryNone',
            'No modifiers, so every character pays {count}.'
          ),
          { count: staminaCostValue }
        )
      : text(
          'FABRICATE.Admin.Manager.Economy.TaskStaminaSummary',
          'Each modifier raises or lowers the cost by the character’s value, kept between its minimum and maximum. The total never goes below 0.'
        )
  );
  const libraryEmpty = $derived((characterModifierLibrary || []).length === 0);
  // Each row's controls are named for the modifier it picks, so two rows read apart.
  const modifierName = (ref) =>
    (characterModifierLibrary || []).find((entry) => entry.id === ref.modifierId)?.label ||
    ref.modifierId ||
    '';
  const named = (key, fallback, ref) => fill(text(key, fallback), { name: modifierName(ref) });

  /** `scm-<modifier>-<n>`, at the first `n` no row already holds. */
  function freshModifierId(modifierId) {
    const taken = new Set(staminaCostModifiers.map((ref) => ref.id));
    let count = staminaCostModifiers.length + 1;
    while (taken.has(`scm-${modifierId}-${count}`)) count += 1;
    return `scm-${modifierId}-${count}`;
  }
  const uid = $props.id();
  let list = $state(null);
  const addButton = () => list?.querySelector('[data-gathering-add-stamina-modifier]');

  function updateStaminaCost(value) {
    const next = Number(value);
    onUpdateTask({ staminaCost: Number.isFinite(next) && next > 0 ? Math.floor(next) : 0 });
  }
  async function addStaminaCostModifier() {
    const first = (characterModifierLibrary || [])[0];
    if (!first) return;
    onUpdateTask({
      staminaCostModifiers: [
        ...staminaCostModifiers,
        {
          id: freshModifierId(first.id),
          modifierId: first.id,
          operator: '-',
          min: null,
          max: null,
          expressionOverride: '',
        },
      ],
    });
    await tick();
    const selects = list?.querySelectorAll('[data-gathering-stamina-modifier-select]') ?? [];
    selects[selects.length - 1]?.focus();
  }
  function updateStaminaCostModifier(index, patch) {
    onUpdateTask({
      staminaCostModifiers: staminaCostModifiers.map((ref, i) =>
        i === index ? { ...ref, ...patch } : ref
      ),
    });
  }
  async function removeStaminaCostModifier(index) {
    onUpdateTask({ staminaCostModifiers: staminaCostModifiers.filter((_, i) => i !== index) });
    await tick();
    const removes = list?.querySelectorAll('[data-gathering-stamina-modifier-remove]') ?? [];
    (removes[index] ?? addButton())?.focus();
  }
</script>

<GatheringTaskCard
  class="manager-task-stamina-card"
  title={text('FABRICATE.Admin.Manager.Economy.TaskStaminaTitle', 'Stamina cost')}
  hint={text(
    'FABRICATE.Admin.Manager.Economy.TaskStaminaHint',
    'Stamina spent per attempt when this system has stamina enabled. A character with no stamina pool pays nothing.'
  )}
  data-gathering-task-stamina
>
  <div class="manager-task-stamina-row">
    <!-- `<div>`, not `<label>`: see the NAMING contract in `Stepper.svelte`. -->
    <Field as="div" class="manager-task-stamina-cost-field">
      <span>{text('FABRICATE.Admin.Manager.Economy.TaskStaminaCost', 'Cost per attempt')}</span>
      <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskEditView -->
      <Stepper
        value={staminaCostValue}
        min={0}
        step={1}
        size={34}
        {...stepperLabels(
          text('FABRICATE.Admin.Manager.Economy.TaskStaminaCost', 'Cost per attempt')
        )}
        inputProps={{ 'data-gathering-task-stamina-cost': '' }}
        onChange={(next) => updateStaminaCost(next)}
      />
    </Field>

    <Field as="div" class="manager-task-stamina-modifiers">
      <span
        title={text(
          'FABRICATE.Admin.Manager.Economy.TaskStaminaModifiersHint',
          'Adjust the cost for an actor (e.g. a strong character mines for less).'
        )}
        >{text(
          'FABRICATE.Admin.Manager.Economy.TaskStaminaModifiers',
          'Per-actor cost modifiers'
        )}</span
      >
      <div class="manager-task-stamina-modifier-list" bind:this={list}>
        {#each staminaCostModifiers as ref, index (ref.id)}
          <div class="manager-task-stamina-modifier-row" data-gathering-stamina-modifier={ref.id}>
            <!-- Every control of the row is 34px, and each is named for the row's modifier. -->
            <div class="manager-task-stamina-modifier-pick">
              <Select
                size="toolbar"
                minWidth={200}
                value={ref.modifierId}
                options={modifierSelectOptions}
                ariaLabel={named(
                  'FABRICATE.Admin.Manager.Economy.TaskStaminaModifierNamed',
                  'Cost modifier: {name}',
                  ref
                )}
                triggerProps={{ 'data-gathering-stamina-modifier-select': '' }}
                onChange={(next) => updateStaminaCostModifier(index, { modifierId: next })}
              />
            </div>
            <SegmentedControl
              density="field"
              options={operatorOptions}
              value={ref.operator}
              ariaLabel={named(
                'FABRICATE.Admin.Manager.Economy.TaskStaminaModifierDirection',
                'Increase or decrease by {name}',
                ref
              )}
              optionDataAttr="data-gathering-stamina-modifier-operator"
              onChange={(next) => updateStaminaCostModifier(index, { operator: next })}
            />
            <div class="manager-task-stamina-modifier-limits">
              <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskEditView -->
              <Stepper
                value={ref.min}
                allowUnset
                step={1}
                size={34}
                placeholder={text(
                  'FABRICATE.Admin.Manager.Economy.TaskStaminaModifierMinPlaceholder',
                  'min'
                )}
                {...stepperLabels(
                  text('FABRICATE.Admin.Manager.Economy.TaskStaminaModifierMin', 'Minimum')
                )}
                onChange={(next) => updateStaminaCostModifier(index, { min: next })}
              />
              <!-- ratchet-exempt(design-system): the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from GatheringTaskEditView -->
              <Stepper
                value={ref.max}
                allowUnset
                step={1}
                size={34}
                placeholder={text(
                  'FABRICATE.Admin.Manager.Economy.TaskStaminaModifierMaxPlaceholder',
                  'max'
                )}
                {...stepperLabels(
                  text('FABRICATE.Admin.Manager.Economy.TaskStaminaModifierMax', 'Maximum')
                )}
                onChange={(next) => updateStaminaCostModifier(index, { max: next })}
              />
              <IconButton
                role="danger"
                ariaLabel={named(
                  'FABRICATE.Admin.Manager.Economy.RemoveModifierNamed',
                  'Remove {name}',
                  ref
                )}
                onclick={() => removeStaminaCostModifier(index)}
                icon="fas fa-times"
                data-gathering-stamina-modifier-remove={ref.id}
              />
            </div>
          </div>
        {/each}
        <!-- Dashed and not `fullWidth`: a full-width dashed control under the grid rows
             would read as a fourth row rather than as the slot that adds one. -->
        <Button
          role="dashed"
          disabled={libraryEmpty}
          aria-describedby={libraryEmpty ? `${uid}-empty` : undefined}
          onclick={addStaminaCostModifier}
          data-gathering-add-stamina-modifier
        >
          <i class="fas fa-plus" aria-hidden="true"></i>
          <span>{text('FABRICATE.Admin.Manager.Economy.AddModifier', 'Add modifier')}</span>
        </Button>
        {#if libraryEmpty}
          <Caption
            id={`${uid}-empty`}
            text={text(
              'FABRICATE.Admin.Manager.Economy.TaskStaminaNoModifiers',
              'This world has no character modifiers yet. Add them under World > Rules & Resources > Modifiers.'
            )}
            data-gathering-task-stamina-no-modifiers
          />
        {/if}
      </div>
      <Caption text={summary} data-gathering-task-stamina-summary />
    </Field>
  </div>
</GatheringTaskCard>

<style>
  /* Cost beside the per-actor modifiers, captions top-aligned so the cost input and the first
     modifier row share a line. The modifiers drop below the cost when the window is narrow. */
  .manager-task-stamina-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-3);
    align-items: flex-start;
  }

  /* `:global(...)` chained with `.fabricate-field`: the class sits on a `<Field>`, and the compound
     restores the (0,2,0) the scoped form had. */
  :global(.fabricate-field.manager-task-stamina-cost-field) {
    flex: 0 0 112px;
  }

  /* The WHOLE selector is global: Svelte scopes the last compound of a rule opening on `:global()`
     with a bare hash, which would lift it from (0,2,1) to (0,3,1). */
  :global(.fabricate-field.manager-task-stamina-cost-field > span) {
    white-space: nowrap;
  }

  :global(.fabricate-field.manager-task-stamina-modifiers) {
    flex: 1 1 340px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .manager-task-stamina-modifier-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .manager-task-stamina-modifier-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    align-items: center;
  }

  /* The select takes what the row has left, and the limits wrap below it before it is squeezed. */
  .manager-task-stamina-modifier-pick {
    display: grid;
    flex: 1 1 120px;
    min-width: 0;
  }

  .manager-task-stamina-modifier-limits {
    display: grid;
    grid-template-columns: 102px 102px auto;
    gap: var(--fab-space-2);
    align-items: center;
  }
</style>
