<!-- Svelte 5 runes mode -->
<!--
  The line of one Circumstance row: its name, colour, range on the circumstance roll with its odds,
  and check bonus. Edits apply as they are made through `onUpdate(patch)`, so there is no Save.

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
  import IterativeWord from './IterativeWord.svelte';
  import { libraryNameFault } from './iterativeLibraryModel.js';

  let {
    circumstance,
    list = [],
    odds = '',
    rangeFaultId = '',
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  let typed = $state(null);

  const label = $derived(circumstance.label || circumstance.id);
  const shownName = $derived(typed ?? circumstance.label ?? '');
  const fault = $derived(libraryNameFault(list, circumstance.id, shownName));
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
  const faultText = $derived(
    fault === 'empty'
      ? text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.NameEmpty',
          'Give this circumstance a name.'
        )
      : text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.NameDuplicate',
          'Another circumstance already has this name.'
        )
  );

  const range = $derived(circumstance.range ?? { min: null, max: null });
  const oddsId = $derived(`iterative-circumstance-odds-${circumstance.id}`);
  const rangeEnd = (hook) => ({
    [hook]: '',
    'aria-describedby': [oddsId, rangeFaultId].filter(Boolean).join(' '),
    'aria-invalid': rangeFaultId ? 'true' : undefined,
  });
  const writeRange = (patch) => onUpdate({ range: { ...range, ...patch } });

  function commitName(event) {
    const value = event.currentTarget.value;
    if (libraryNameFault(list, circumstance.id, value)) return;
    typed = null;
    if (value.trim() !== circumstance.label) onUpdate({ label: value });
  }
</script>

<span class="manager-iterative-circumstance-line">
  <span class="manager-iterative-circumstance-name">
    <Field as="div" size={30} invalid={Boolean(fault)}>
      <input
        type="text"
        data-iterative-circumstance-name={circumstance.id}
        aria-label={named(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.NameLabel',
          'Name of {label}'
        )}
        value={shownName}
        aria-invalid={fault ? 'true' : undefined}
        aria-describedby={fault ? nameNoteId : undefined}
        oninput={(event) => (typed = event.currentTarget.value)}
        onchange={commitName}
      />
    </Field>
  </span>
  <TintPickerButton
    colorToken={circumstance.tint ?? 'sage'}
    unset={circumstance.tint === null || circumstance.tint === undefined}
    ariaLabel={named(
      'FABRICATE.Admin.Manager.Iterative.Circumstances.TintLabel',
      'Colour for {label}'
    )}
    onChange={({ colorToken }) => onUpdate({ tint: colorToken })}
  />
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
  <IterativeWord>{text('FABRICATE.Admin.Manager.Iterative.Circumstances.To', 'to')}</IterativeWord>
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
  <IterativeWord
    >{text('FABRICATE.Admin.Manager.Iterative.Circumstances.Bonus', 'Check bonus')}</IterativeWord
  >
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
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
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
