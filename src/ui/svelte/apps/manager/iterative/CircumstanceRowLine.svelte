<!-- Svelte 5 runes mode -->
<!--
  The line of one Circumstance row, each control under its own label: its name, colour, range on the
  circumstance roll with its odds, and check bonus. Edits apply as they are made through `onUpdate(patch)`, so there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `circumstance` | a normalized circumstance | — | the persisted entry |
  | `list` | the library's circumstances | `[]` | read for the name rule |
  | `odds` | string | `''` | the range's odds on the circumstance roll, from `circumstanceOdds.js`, which describes both range ends |
  | `rangeFaultId` | string | `''` | the id of the row's fault line while its range overlaps or is inverted, which marks both ends invalid |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `label`, `tint`, `range` or `checkBonus` |

  Invariants:
  - A name commits on change; an empty one, or one another circumstance holds, is marked and not
    written, and the id never changes with it.
  - A blanked range end writes `null`, never `0`; both blank is no range.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import TintPickerButton from '../../../components/TintPickerButton.svelte';
  import { interpolate } from '../checks/checksCopy.js';

  import FaultLine from './FaultLine.svelte';
  import { libraryNameFaultSentence } from './iterativeFaultCopy.js';
  import IterativeWord from './IterativeWord.svelte';
  import LibraryNameField from './LibraryNameField.svelte';

  let {
    circumstance,
    list = [],
    odds = '',
    rangeFaultId = '',
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  let fault = $state(null);

  const label = $derived(circumstance.label || circumstance.id);
  const nameNoteId = $derived(`iterative-circumstance-name-note-${circumstance.id}`);
  const named = (key, fallback) => interpolate(text(key, fallback), { label });
  const low = $derived(
    stepperLabels(
      named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.RangeLow',
        '{label}: lowest circumstance roll'
      )
    )
  );
  const high = $derived(
    stepperLabels(
      named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.RangeHigh',
        '{label}: highest circumstance roll'
      )
    )
  );
  const bonus = $derived(
    stepperLabels(
      named('FABRICATE.Admin.Manager.Iterative.Circumstances.BonusLabel', '{label} check bonus')
    )
  );
  const faultText = $derived(libraryNameFaultSentence('circumstance', fault, {}, text));

  const range = $derived(circumstance.range ?? { min: null, max: null });
  const oddsId = $derived(`iterative-circumstance-odds-${circumstance.id}`);
  const rollCaptionId = $derived(`iterative-circumstance-roll-${circumstance.id}`);
  const rangeEnd = (hook) => ({
    [hook]: '',
    'aria-describedby': [oddsId, rangeFaultId].filter(Boolean).join(' '),
    'aria-invalid': rangeFaultId ? 'true' : undefined,
  });
  const writeRange = (patch) => onUpdate({ range: { ...range, ...patch } });
</script>

<span class="manager-iterative-circumstance-line">
  <span class="manager-iterative-circumstance-name">
    <LibraryNameField
      entry={circumstance}
      entries={list}
      kind="circumstance"
      hook="data-iterative-circumstance-name"
      label={text('FABRICATE.Admin.Manager.Iterative.Circumstances.NameField', 'Circumstance')}
      ariaLabel={named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.NameLabel',
        'Circumstance name: {label}'
      )}
      size={30}
      faultId={nameNoteId}
      inlineFault={false}
      bind:fault
      {text}
      onCommit={(next) => onUpdate({ label: next })}
    />
  </span>
  <Field as="div" data-iterative-circumstance-field="colour">
    <span>{text('FABRICATE.Admin.Manager.Iterative.Circumstances.Colour', 'Colour')}</span>
    <div>
      <TintPickerButton
        colorToken={circumstance.tint ?? 'sage'}
        unset={circumstance.tint === null || circumstance.tint === undefined}
        ariaLabel={named(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.TintLabel',
          'Colour for {label}'
        )}
        onChange={({ colorToken }) => onUpdate({ tint: colorToken })}
      />
    </div>
  </Field>
  <Field
    as="div"
    role="group"
    aria-labelledby={rollCaptionId}
    data-iterative-circumstance-field="roll"
  >
    <span id={rollCaptionId}
      >{text('FABRICATE.Admin.Manager.Iterative.Circumstances.Roll', 'Circumstance roll')}</span
    >
    <div class="manager-iterative-circumstance-range">
      <Stepper
        value={range.min}
        allowUnset
        placeholder="–"
        size="26"
        ariaLabel={low.ariaLabel}
        decrementLabel={low.decrementLabel}
        incrementLabel={low.incrementLabel}
        inputProps={rangeEnd('data-iterative-circumstance-min')}
        onChange={(min) => writeRange({ min })}
      />
      <IterativeWord
        >{text('FABRICATE.Admin.Manager.Iterative.Circumstances.To', 'to')}</IterativeWord
      >
      <Stepper
        value={range.max}
        allowUnset
        placeholder="–"
        size="26"
        ariaLabel={high.ariaLabel}
        decrementLabel={high.decrementLabel}
        incrementLabel={high.incrementLabel}
        inputProps={rangeEnd('data-iterative-circumstance-max')}
        onChange={(max) => writeRange({ max })}
      />
      <span class="manager-iterative-circumstance-odds" id={oddsId} data-iterative-circumstance-odds
        >{odds}</span
      >
    </div>
  </Field>
  <Field as="div" data-iterative-circumstance-field="bonus">
    <span>{text('FABRICATE.Admin.Manager.Iterative.Circumstances.Bonus', 'Check bonus')}</span>
    <div>
      <Stepper
        value={circumstance.checkBonus ?? 0}
        format="signed"
        size="26"
        ariaLabel={bonus.ariaLabel}
        decrementLabel={bonus.decrementLabel}
        incrementLabel={bonus.incrementLabel}
        inputProps={{ 'data-iterative-circumstance-bonus': '' }}
        onChange={(checkBonus) => onUpdate({ checkBonus })}
      />
    </div>
  </Field>
  {#if fault}
    <span class="manager-iterative-circumstance-fault" data-iterative-name-error={fault}>
      <FaultLine faults={[{ message: faultText }]} id={nameNoteId} {text} />
    </span>
  {/if}
</span>

<style>
  .manager-iterative-circumstance-line {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-circumstance-range {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .manager-iterative-circumstance-name {
    flex: 1 1 9rem;
    min-width: 7rem;
  }

  .manager-iterative-circumstance-odds {
    min-width: 3.5rem;
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .manager-iterative-circumstance-fault {
    flex-basis: 100%;
  }
</style>
