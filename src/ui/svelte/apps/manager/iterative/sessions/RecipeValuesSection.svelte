<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, SortableList, Field, Stepper, Chip, EmptyState and Button for the Sessions screen's Recipe values card rather than offered as a vocabulary member -->
<!--
  The Recipe values card of the Sessions screen: the numbers each recipe step may set, each with its
  name, its default and the `@recipe.<id>` token amounts read it by. Edits apply as they are made
  through the route, so the card has no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | the Recipe Values, the library and recipes that use them, and the writes |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - A value's id is minted once and never changes, so a rename edits no `@recipe.<id>` read.
  - A name commits on change; an empty one, or one another value holds, is shown as an error and
    not written, and the typed text stays.
  - A delete confirms naming every amount that reads the value and every step that sets it, and
    hands focus to the next row's remove control, the previous one's, or the adder.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../../components/Button.svelte';
  import Chip from '../../../../components/Chip.svelte';
  import EmptyState from '../../../../components/EmptyState.svelte';
  import Field from '../../../../components/Field.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import SortableList from '../../../../components/SortableList.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../../components/stepperLabels.js';
  import { interpolate } from '../../checks/checksCopy.js';

  import FaultLine from '../FaultLine.svelte';
  import { iterativeIssueSentence } from '../iterativeIssueCopy.js';
  import { libraryNameFault } from '../iterativeLibraryModel.js';
  import { focusAfterLibraryDelete } from '../libraryRowFocus.js';
  import { libraryEntryFaults } from './libraryEntryFaults.js';

  let { route, text = (_key, fallback) => fallback } = $props();

  const values = $derived(route.recipeValues);
  const marks = $derived(libraryEntryFaults(route.system, 'recipeValue'));
  const nameOf = (value) => value.label || value.id;
  const defaults = $derived(
    stepperLabels(text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Default', 'Default'))
  );

  let card = $state(null);
  let announcement = $state('');
  let typed = $state({});

  const shownName = (value) => typed[value.id] ?? value.label ?? '';

  function nameFault(value) {
    const fault = libraryNameFault(values, value.id, shownName(value));
    if (!fault) return [];
    const message =
      fault === 'empty'
        ? text(
            'FABRICATE.Admin.Manager.Iterative.RecipeValues.NameEmpty',
            'Give this value a name.'
          )
        : text(
            'FABRICATE.Admin.Manager.Iterative.RecipeValues.NameDuplicate',
            'Another recipe value already has this name.'
          );
    return [{ message }];
  }

  async function commitName(value, label) {
    if (libraryNameFault(values, value.id, label)) return;
    const { [value.id]: _held, ...rest } = typed;
    typed = rest;
    if (label.trim() !== value.label) await route.updateRecipeValue(value.id, { label });
  }

  async function remove(value) {
    const index = values.indexOf(value);
    if (!(await route.deleteRecipeValue(value, route.componentOptions))) return;
    announcement = '';
    await tick();
    announcement = interpolate(
      text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Deleted', '{name} deleted.'),
      { name: nameOf(value) }
    );
    focusAfterLibraryDelete(
      card,
      {
        rowSelector: '[data-iterative-recipe-value]',
        adderSelector: '[data-iterative-add-recipe-value]',
        handle: '[data-sortable-remove]',
      },
      index
    );
  }
</script>

<InspectorCard class="manager-iterative-sessions-card" data-iterative-recipe-values-card="">
  {#snippet title()}{text(
      'FABRICATE.Admin.Manager.Iterative.RecipeValues.Title',
      'Recipe values'
    )}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.RecipeValues.Note',
      'Numbers each recipe step sets, read as @recipe.<name>.'
    )}{/snippet}
  <div class="manager-iterative-recipe-values" bind:this={card}>
    {#if values.length === 0}
      <EmptyState
        inline
        hint={text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Empty', 'No recipe values yet.')}
        data-iterative-recipe-values-empty
      />
    {/if}
    <SortableList
      items={values}
      itemLabel={nameOf}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Title', 'Recipe values')}
      removable
      onReorder={route.reorderRecipeValues}
      onRemove={remove}
      data-iterative-recipe-value-list
      rowData={(value) => ({ 'data-iterative-recipe-value': value.id })}
      removeData={(value) => ({ 'data-iterative-recipe-value-remove': value.id })}
    >
      {#snippet row(value)}
        {@const faults = [...nameFault(value), ...(marks.get(value.id) ?? [])]}
        <div class="manager-iterative-recipe-value">
          <div class="manager-iterative-recipe-value-line">
            <Field as="label" invalid={nameFault(value).length > 0}>
              <span>{text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Name', 'Name')}</span>
              <input
                type="text"
                data-iterative-recipe-value-name={value.id}
                value={shownName(value)}
                aria-invalid={nameFault(value).length > 0 ? 'true' : undefined}
                oninput={(event) => (typed = { ...typed, [value.id]: event.currentTarget.value })}
                onchange={(event) => commitName(value, event.currentTarget.value)}
              />
            </Field>
            <Field as="div">
              <span
                >{text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Default', 'Default')}</span
              >
              <div>
                <Stepper
                  value={value.defaultValue ?? null}
                  ariaLabel={defaults.ariaLabel}
                  decrementLabel={defaults.decrementLabel}
                  incrementLabel={defaults.incrementLabel}
                  inputProps={{ 'data-iterative-recipe-value-default': '' }}
                  onChange={(defaultValue) => route.updateRecipeValue(value.id, { defaultValue })}
                />
              </div>
            </Field>
            <Chip mono tone="neutral" data-iterative-recipe-value-token>@recipe.{value.id}</Chip>
          </div>
          <FaultLine
            {faults}
            sentence={(fault) => iterativeIssueSentence(fault, text) || undefined}
            {text}
          />
        </div>
      {/snippet}
      {#snippet footer()}
        <li>
          <Button
            role="dashed"
            fullWidth
            icon="fas fa-plus"
            data-iterative-add-recipe-value
            onclick={route.addRecipeValue}
          >
            {text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Add', 'Add recipe value')}
          </Button>
        </li>
      {/snippet}
    </SortableList>
    <p class="visually-hidden" aria-live="polite" data-iterative-recipe-values-status>
      {announcement}
    </p>
  </div>
</InspectorCard>

<style>
  .manager-iterative-recipe-values,
  .manager-iterative-recipe-value {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-recipe-values {
    gap: var(--fab-space-3);
  }

  .manager-iterative-recipe-value-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--fab-space-2) var(--fab-space-3);
  }
</style>
