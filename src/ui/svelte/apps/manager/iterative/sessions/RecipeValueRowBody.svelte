<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of LibraryNameField, Field, Stepper, Chip and FaultLine for one Recipe value row on the Sessions screen rather than offered as a vocabulary member -->
<!--
  One Recipe value row: its name, its default and the `@recipe.<id>` token amounts read it by.
  Edits apply as they are made, so every control writes through `onUpdate(patch)` and there is no
  Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | a Recipe Value | — | the persisted entry |
  | `values` | the library's Recipe Values | `[]` | the name rule |
  | `marks` | readiness marks | `[]` | drawn when no name or default fault holds |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `label` or `defaultValue` |

  Invariants:
  - One mark shows at a time, in this order: the name error, else an unset default, else readiness.
  - The id is never rewritten, and the `@recipe.<id>` token is shown.
-->
<script>
  import Chip from '../../../../components/Chip.svelte';
  import Field from '../../../../components/Field.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../../components/stepperLabels.js';
  import { interpolate } from '../../checks/checksCopy.js';

  import FaultLine from '../FaultLine.svelte';
  import { iterativeIssueSentence, libraryNameFaultSentence } from '../iterativeFaultCopy.js';
  import LibraryNameField from '../LibraryNameField.svelte';

  let {
    value,
    values = [],
    marks = [],
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  const uid = $props.id();
  const faultId = $derived(`${uid}-${value.id}-fault`);
  const nameOf = $derived(value.label || value.id);
  const labels = $derived(
    stepperLabels(
      interpolate(
        text('FABRICATE.Admin.Manager.Iterative.RecipeValues.DefaultLabel', '{name} default'),
        { name: nameOf }
      )
    )
  );

  let nameFault = $state(null);

  const nameInvalid = $derived(Boolean(nameFault));
  const defaultInvalid = $derived(!nameInvalid && !Number.isFinite(value.defaultValue));
  const faults = $derived.by(() => {
    if (nameInvalid) {
      return [{ message: libraryNameFaultSentence('recipeValue', nameFault, {}, text) }];
    }
    if (defaultInvalid) {
      const message = text(
        'FABRICATE.Admin.Manager.Iterative.RecipeValues.DefaultUnset',
        'Set a number for the default.'
      );
      return [{ message }];
    }
    return marks;
  });
</script>

<div class="manager-iterative-recipe-value">
  <div class="manager-iterative-recipe-value-line">
    <LibraryNameField
      entry={value}
      entries={values}
      kind="recipeValue"
      hook="data-iterative-recipe-value-name"
      label={text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Name', 'Name')}
      ariaLabel={interpolate(
        text('FABRICATE.Admin.Manager.Iterative.RecipeValues.NameLabel', 'Name of {label}'),
        { label: nameOf }
      )}
      {faultId}
      inlineFault={false}
      bind:fault={nameFault}
      {text}
      onCommit={(label) => onUpdate({ label })}
    />
    <Field as="div">
      <span>{text('FABRICATE.Admin.Manager.Iterative.RecipeValues.Default', 'Default')}</span>
      <div>
        <Stepper
          value={value.defaultValue ?? null}
          ariaLabel={labels.ariaLabel}
          decrementLabel={labels.decrementLabel}
          incrementLabel={labels.incrementLabel}
          inputProps={{
            'data-iterative-recipe-value-default': '',
            'aria-invalid': defaultInvalid ? 'true' : undefined,
            'aria-describedby': defaultInvalid ? faultId : undefined,
          }}
          onChange={(defaultValue) => onUpdate({ defaultValue })}
        />
      </div>
    </Field>
    <Chip mono tone="neutral" data-iterative-recipe-value-token>@recipe.{value.id}</Chip>
  </div>
  <FaultLine
    {faults}
    id={faultId}
    sentence={(fault) => iterativeIssueSentence(fault, text) || undefined}
    {text}
  />
</div>

<style>
  .manager-iterative-recipe-value {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-recipe-value-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--fab-space-2) var(--fab-space-3);
  }
</style>
