<!-- ratchet-exempt(design-system): a composition of the Select and Stepper members, shared by the action's difficulty field and the recipe's override rows as the editor's one difficulty picker rather than offered as a vocabulary member -->
<!-- Svelte 5 runes mode -->
<!--
  The one Action Difficulty picker: a Select over Default, each tier and Custom, and the Stepper for
  the Custom value. The Action editor and each recipe override row draw it; it holds no state.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `routed` | the system's `craftingCheck.routed` | `null` | the tiers, the unit and the Stepper's bounds |
  | `difficulty` | `{ tierId?, dc?, adjustment?, successes? }` | `null` | the pick as authored |
  | `resolved` | `resolveActionDifficulty`'s answer | — | the number shown and the `source` hooks |
  | `ariaLabel` | string | the unit | names the Select and the Stepper |
  | `defaultHint` | string | `''` | the Default option's second line |
  | `size` | `'form'` \| `'inline'` | `'form'` | the Select's rung; `inline` also takes the dense Stepper |
  | `fill` | boolean | `false` | the Select fills its slot, so a choice never moves the controls |
  | `id` / `describedBy` / `invalid` | string / id list / boolean | `''` / `''` / `false` | the Select's id, description and invalid mark |
  | `disabled` | boolean | `false` | both controls |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(next)` | function | no-op | `null` for Default, else one of `{ tierId }` or `{ [field]: n }` |

  Invariants:
  - The Stepper is enabled only on Custom; elsewhere it shows the number the pick resolves to.
  - Under a multiply adjustment the Stepper's minimum is above 0.
  - A write carries the values the check ignores (`dormantDifficulty`); the caller names them.
-->
<script>
  import Select from '../../../components/Select.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { formatCheckAdjustment } from '../../../../../utils/checkAdjustmentFormat.js';
  import { MULTIPLIER_STOPS, parseCheckAdjustment } from '../checks/checkAdjustmentLabel.js';

  import {
    CUSTOM_PICK,
    customDifficulty,
    difficultyForChoice,
    difficultyUnit,
    pickOptions,
    resolvedValue,
    selectionOf,
    stepperProps,
    unitLabel,
  } from './iterativeDifficultyModel.js';

  let {
    routed = null,
    difficulty = null,
    resolved,
    ariaLabel = '',
    defaultHint = '',
    size = 'form',
    fill = false,
    id = '',
    describedBy = '',
    invalid = false,
    disabled = false,
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const unit = $derived(difficultyUnit(routed));
  const name = $derived(ariaLabel || unitLabel(routed, text));
  const selection = $derived(selectionOf(difficulty, routed));
  const custom = $derived(selection === CUSTOM_PICK);
  const shown = $derived(resolvedValue(routed, resolved));
  const options = $derived(pickOptions({ routed, shown, text, defaultHint }));
  const stepper = $derived(
    stepperProps(routed, {
      formatValue: formatCheckAdjustment,
      parseValue: parseCheckAdjustment,
      stops: MULTIPLIER_STOPS,
    })
  );
  const labels = $derived(stepperLabels(name));
  const choose = (choice) => onChange(difficultyForChoice(choice, { routed, difficulty, shown }));
  const edit = (value) => {
    if (Number.isFinite(value)) onChange(customDifficulty(routed, value, difficulty));
  };
</script>

<div
  class="manager-iterative-difficulty-pick"
  data-iterative-difficulty-pick
  data-iterative-difficulty={resolved?.source}
  data-iterative-difficulty-tier={resolved?.tierId ?? undefined}
  data-iterative-difficulty-field={unit.unit}
>
  <div class="manager-iterative-difficulty-controls" class:is-fill={fill}>
    <Select
      {size}
      {fill}
      {id}
      {invalid}
      ariaDescribedBy={describedBy}
      value={selection}
      {options}
      ariaLabel={name}
      class="manager-iterative-difficulty-select"
      placeholder={text('FABRICATE.Admin.Manager.Iterative.Difficulty.Unknown', 'Unknown tier')}
      {disabled}
      triggerProps={{ 'data-iterative-difficulty-select': '' }}
      onChange={choose}
    />
    {#key `${unit.unit}:${unit.kind}`}
      <Stepper
        value={shown}
        size={size === 'inline' ? '26' : ''}
        disabled={disabled || !custom}
        min={stepper.min}
        max={stepper.max}
        step={stepper.step}
        formatValue={stepper.formatValue}
        parseValue={stepper.parseValue}
        stops={stepper.stops}
        ariaLabel={labels.ariaLabel}
        decrementLabel={labels.decrementLabel}
        incrementLabel={labels.incrementLabel}
        inputProps={{ 'data-iterative-difficulty-custom': '' }}
        onChange={edit}
      />
    {/key}
  </div>
</div>

<style>
  .manager-iterative-difficulty-pick {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-difficulty-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-difficulty-controls.is-fill {
    flex-wrap: nowrap;
  }

  .manager-iterative-difficulty-controls.is-fill :global(.manager-iterative-difficulty-select) {
    flex: 1 1 0;
    min-width: 0;
  }
</style>
