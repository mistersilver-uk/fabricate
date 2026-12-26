<!-- Svelte 5 runes mode -->
<!--
  The gathering-task inspector column while the task editor is open: the selected drop's rate,
  count (a rolled amount as its expression, read-only) and shared modifier panel. Browsing draws `GatheringTaskBrowseInspector` instead.

  `task` being null draws nothing. Every writer arrives from the shell; the eight
  `*Drop*Modifier*` ones take the drop id first, because this unit owns the row and binds it into
  the panel's arity here.
-->
<script>
  import ChanceSlider from '../../../components/ChanceSlider.svelte';
  import Field from '../../../components/Field.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import GatheringModifierEditor from './GatheringModifierEditor.svelte';
  import Button from '../../../components/Button.svelte';
  import PickerRowAmount from '../../../components/PickerRowAmount.svelte';
  import { normalizeQuantityFormula } from '../../../../../utils/rollFormulaRollability.js';
  import { localize } from '../../../util/foundryBridge.js';

  let {
    task = null,
    // The system's mode from the route model, every task's; null until the world is upgraded.
    taskResolutionMode = null,
    selectedDrop = null,
    /* The drop card's readers. */
    gatheringDropCountValue = () => 1,
    gatheringDropImage = () => '',
    gatheringDropName = () => '',
    gatheringDropRateTierClass = () => '',
    gatheringDropRateTierColor = () => '',
    gatheringDropRateValue = () => 1,
    /* The drop's own writers. */
    onDuplicateDrop = () => {},
    onDeleteDrop = () => {},
    onUpdateDrop = () => {},
    onDropCountInput = () => {},
    onDropCountBlur = () => {},
    onDropCountKeydown = () => {},
    /* Forwarded to `GatheringModifierEditor`, which declares their defaults; the eight
       drop-scoped writers are bound to the row below rather than forwarded as they arrive. */
    suggestions,
    characterModifierLibrary,
    characterModifierSearchTerm = $bindable(),
    gatheringConditionAvailableOptions,
    gatheringConditionLabel,
    gatheringConditionModifierRows,
    gatheringModifierCardHint,
    gatheringModifierCardTitle,
    gatheringModifierDisplayValue,
    gatheringModifierKindIcon,
    gatheringModifierValueClass,
    signedToOperatorValue,
    rowCharacterModifiers,
    characterModifierIconForRef,
    characterModifierIsCustomized,
    characterModifierLabelForRef,
    characterModifierLibraryEntry,
    characterModifierOperatorClass,
    modifierPickerSelection,
    onSelectModifierPickerOption,
    onAddDropConditionModifier = () => {},
    onUpdateDropConditionModifier = () => {},
    onDropConditionModifierKeydown = () => {},
    onDeleteDropConditionModifier = () => {},
    onPickDropCharacterModifier = () => {},
    onUpdateDropCharacterModifier = () => {},
    onDeleteDropCharacterModifier = () => {},
    onSetDropCharacterModifierOverride = () => {},
  } = $props();

  const dropMode = $derived(taskResolutionMode);

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }
</script>

{#if task}
  {#if dropMode === 'd100' && selectedDrop}
    <div class="manager-drop-inspector-stack" data-gathering-task-drop-inspector>
      <InspectorCard class="manager-drop-editor-header-card">
        <h3 class="manager-card-title">
          {text('FABRICATE.Admin.Manager.Environment.Tasks.SelectedDrop', 'Selected drop rule')}
        </h3>
        <div class="manager-inspector-title-row">
          <img class="manager-recipe-preview" src={gatheringDropImage(selectedDrop)} alt="" />
          <div class="manager-inspector-copy">
            <h2 class="manager-inspector-name">
              {gatheringDropName(selectedDrop)}
            </h2>
            <p class="manager-muted">
              {text(
                'FABRICATE.Admin.Manager.Environment.Tasks.ModifiersApplyOnlyThisDrop',
                'Modifiers below apply only to this drop.'
              )}
            </p>
          </div>
        </div>
        <div class="manager-drop-editor-actions">
          <Button
            ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.DuplicateDrop', 'Duplicate')}
            onclick={() => onDuplicateDrop(selectedDrop.id)}
          >
            <i class="fas fa-copy" aria-hidden="true"></i>
            <span
              >{text('FABRICATE.Admin.Manager.Environment.Tasks.DuplicateDrop', 'Duplicate')}</span
            >
          </Button>
          <Button
            role="danger"
            ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.DeleteDrop', 'Delete')}
            onclick={() => onDeleteDrop(selectedDrop.id)}
          >
            <i class="fas fa-trash" aria-hidden="true"></i>
            <span>{text('FABRICATE.Admin.Manager.Environment.Tasks.DeleteDrop', 'Delete')}</span>
          </Button>
        </div>
      </InspectorCard>

      <div class="manager-drop-inspector-divider" aria-hidden="true"></div>

      <div class="manager-drop-inspector-scroll">
        <InspectorCard class="manager-drop-editor-card">
          <div class="manager-drop-editor-values">
            <Field
              as="label"
              class="manager-drop-rate-editor"
              data-gathering-drop-inspector-rate=""
            >
              <span
                >{text('FABRICATE.Admin.Manager.Environment.Tasks.DropChance', 'Drop chance')}</span
              >
              <!--
        The shared control.
      -->
              <ChanceSlider
                value={gatheringDropRateValue(selectedDrop)}
                numberLabel={text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.DropChancePercent',
                  'Drop chance percent'
                )}
                rangeLabel={text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.DropChance',
                  'Drop chance'
                )}
                resolveColor={gatheringDropRateTierColor}
                controlClass={gatheringDropRateTierClass(selectedDrop.dropRate)}
                stopPropagation={true}
                onChange={(dropRate) => onUpdateDrop(selectedDrop.id, { dropRate })}
              />
            </Field>

            <Field
              as="label"
              class="manager-drop-count-editor"
              data-gathering-drop-inspector-count=""
            >
              <span
                >{text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.DropQuantityColumn',
                  'Count'
                )}</span
              >
              {#if normalizeQuantityFormula(selectedDrop.quantityFormula)}
                <PickerRowAmount value={{ ...selectedDrop, kind: 'component' }} readonly />
              {:else}
                <input
                  type="text"
                  inputmode="numeric"
                  pattern={'[1-9][0-9]{0,2}'}
                  value={gatheringDropCountValue(selectedDrop)}
                  aria-label={text(
                    'FABRICATE.Admin.Manager.Environment.Tasks.DropQuantityColumn',
                    'Count'
                  )}
                  oninput={(event) => onDropCountInput(selectedDrop.id, event)}
                  onblur={(event) => onDropCountBlur(selectedDrop, event)}
                  onkeydown={(event) => onDropCountKeydown(selectedDrop, event)}
                />
              {/if}
            </Field>
          </div>
        </InspectorCard>

        <GatheringModifierEditor
          subject="drop"
          row={selectedDrop}
          idPrefix={`drop-${selectedDrop.id}`}
          {suggestions}
          {characterModifierLibrary}
          bind:characterModifierSearchTerm
          {gatheringConditionAvailableOptions}
          {gatheringConditionLabel}
          {gatheringConditionModifierRows}
          {gatheringModifierCardHint}
          {gatheringModifierCardTitle}
          {gatheringModifierDisplayValue}
          {gatheringModifierKindIcon}
          {gatheringModifierValueClass}
          {signedToOperatorValue}
          {rowCharacterModifiers}
          {characterModifierIconForRef}
          {characterModifierIsCustomized}
          {characterModifierLabelForRef}
          {characterModifierLibraryEntry}
          {characterModifierOperatorClass}
          {modifierPickerSelection}
          {onSelectModifierPickerOption}
          onAddConditionModifier={(kind, conditionId) =>
            onAddDropConditionModifier(selectedDrop.id, kind, conditionId)}
          onUpdateConditionModifier={(kind, modifierId, value) =>
            onUpdateDropConditionModifier(selectedDrop.id, kind, modifierId, value)}
          onConditionModifierKeydown={(kind, modifier, event) =>
            onDropConditionModifierKeydown(selectedDrop.id, kind, modifier, event)}
          onDeleteConditionModifier={(kind, modifierId) =>
            onDeleteDropConditionModifier(selectedDrop.id, kind, modifierId)}
          onPickCharacterModifier={(modifierId) =>
            onPickDropCharacterModifier(selectedDrop.id, modifierId)}
          onUpdateCharacterModifier={(refId, patch) =>
            onUpdateDropCharacterModifier(selectedDrop.id, refId, patch)}
          onDeleteCharacterModifier={(refId) =>
            onDeleteDropCharacterModifier(selectedDrop.id, refId)}
          onSetCharacterModifierOverride={(ref, enabled, libraryEntry) =>
            onSetDropCharacterModifierOverride(selectedDrop.id, ref, enabled, libraryEntry)}
        />
      </div>
    </div>
  {:else if dropMode === 'd100'}
    <InspectorCard data-gathering-task-drop-inspector="">
      <h3 class="manager-card-title">
        {text('FABRICATE.Admin.Manager.Environment.Tasks.SelectedDrop', 'Selected drop rule')}
      </h3>
      <p class="manager-muted">
        {text('FABRICATE.Admin.Manager.Environment.Tasks.NoDrops', 'No drops have been added.')}
      </p>
    </InspectorCard>
  {/if}
{/if}
