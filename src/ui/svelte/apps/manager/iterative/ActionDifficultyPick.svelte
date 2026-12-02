<!-- Svelte 5 runes mode -->
<!--
  The one Action Difficulty picker: a Select over Default, each difficulty tier and Custom, and the
  Stepper that edits the Custom value. The Action editor's difficulty field and each recipe override
  row draw it. It persists a pick, so it holds no Custom state of its own.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `routed` | the system's `craftingCheck.routed` | `null` | the tiers, the unit and the Stepper's bounds |
  | `difficulty` | `{ tierId?, dc?, adjustment?, successes? }` | `null` | the pick as authored |
  | `resolved` | `resolveActionDifficulty`'s answer | — | the number shown and the `source` hooks |
  | `ariaLabel` | string | the unit | names the Select and the Stepper |
  | `defaultHint` | string | `''` | the Default option's second line |
  | `size` | `'form'` \| `'inline'` | `'form'` | the Select's rung; `inline` also takes the dense Stepper |
  | `disabled` | boolean | `false` | both controls |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(next)` | function | no-op | `null` for Default, else one of `{ tierId }` or `{ [field]: n }` |

  Invariants:
  - The Stepper is enabled only on Custom; elsewhere it shows the number the pick resolves to.
  - Under a multiply adjustment the Stepper's minimum is above 0.
  - A kept custom value for another evaluation is named in a Callout, never edited here.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Select from '../../../components/Select.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { dormantDifficulty } from '../../../../../systems/iterative/actionDifficulty.js';
  import { fill } from '../../../../../utils/fillPlaceholders.js';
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
  const dormant = $derived(dormantDifficulty(difficulty, routed));
  const dormantName = (field) =>
    text(
      field === 'dc'
        ? 'FABRICATE.Admin.Manager.Iterative.Difficulty.UnitDc'
        : field === 'adjustment'
          ? 'FABRICATE.Admin.Manager.Iterative.Difficulty.UnitAdjustment'
          : 'FABRICATE.Admin.Manager.Iterative.Difficulty.UnitSuccesses',
      field
    );

  const choose = (choice) => onChange(difficultyForChoice(choice, { routed, difficulty, shown }));
  const edit = (value) => {
    if (Number.isFinite(value)) onChange(customDifficulty(routed, value));
  };
</script>

<div
  class="manager-iterative-difficulty-pick"
  data-iterative-difficulty-pick
  data-iterative-difficulty={resolved?.source}
  data-iterative-difficulty-tier={resolved?.tierId ?? undefined}
  data-iterative-difficulty-field={unit.unit}
>
  <div class="manager-iterative-difficulty-controls">
    <Select
      {size}
      value={selection}
      {options}
      ariaLabel={name}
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
        {...stepper}
        {...stepperLabels(name)}
        inputProps={{ 'data-iterative-difficulty-custom': '' }}
        onChange={edit}
      />
    {/key}
  </div>
  {#each dormant as kept (kept.field)}
    <Callout
      text={fill(
        text(
          'FABRICATE.Admin.Manager.Iterative.Difficulty.Dormant',
          'A custom {unit} of {value} is kept here. This check does not read it, so it is not shown for editing.'
        ),
        { unit: dormantName(kept.field), value: kept.value }
      )}
      data-iterative-difficulty-dormant
    />
  {/each}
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
</style>
