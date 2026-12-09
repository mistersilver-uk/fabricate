<!-- Svelte 5 runes mode -->
<!--
  The body of one open Circumstance row: the description players see, and what follows it — Roll
  again, or another circumstance always or only on its own roll. Edits apply as they are made
  through `onUpdate(patch)`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `circumstance` | a normalized circumstance | — | the persisted entry |
  | `list` | the library's circumstances | `[]` | every other one is offered as its follower |
  | `counters` | `{ id, label }[]` | `[]` | offered as tokens in the follower's roll |
  | `odds` | `(roll, range) => string` | `() => ''` | a follower range's odds on its roll |
  | `faults` | `{ code, severity?, message? }[]` | `[]` | this circumstance's readiness rows |
  | `sentence` | `(fault) => string \| undefined` | none | the wording of a readiness row |
  | `faultsId` | string | `''` | the id of the first fault line, which the row's range ends name |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `description` or `next` |

  Invariants:
  - Switching between Always and Only on a roll keeps the follower's roll and range.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { interpolate } from '../checks/checksCopy.js';

  import ActionExpressionField from './ActionExpressionField.svelte';
  import FaultLine from './FaultLine.svelte';
  import IterativeWord from './IterativeWord.svelte';

  let {
    circumstance,
    list = [],
    counters = [],
    odds = () => '',
    faults = [],
    sentence = () => undefined,
    faultsId = '',
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  // Never a circumstance id, which starts with a letter.
  const ROLL_AGAIN = ':roll';
  const FOLLOW_DEFAULT = Object.freeze({
    always: true,
    roll: '1d100',
    range: { min: 1, max: 100 },
  });

  const label = $derived(circumstance.label || circumstance.id);
  const next = $derived(circumstance.next ?? null);
  const follow = $derived(next === null ? 'none' : next.always ? 'always' : 'rolled');
  const nextLabel = $derived(
    list.find((entry) => entry.id === next?.circumstanceId)?.label || next?.circumstanceId || ''
  );
  const named = (key, fallback) => interpolate(text(key, fallback), { label, next: nextLabel });
  const followRange = $derived(next?.range ?? { min: null, max: null });
  const low = $derived(
    stepperLabels(
      named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.FollowLow',
        '{label}: lowest roll for {next}'
      )
    )
  );
  const high = $derived(
    stepperLabels(
      named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.FollowHigh',
        '{label}: highest roll for {next}'
      )
    )
  );

  const NEXT_OPTIONS = $derived([
    {
      value: ROLL_AGAIN,
      label: text('FABRICATE.Admin.Manager.Iterative.Circumstances.RollAgain', 'Roll again'),
      hint: text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.RollAgainHint',
        'circumstance roll'
      ),
    },
    ...list
      .filter((entry) => entry.id !== circumstance.id)
      .map((entry) => ({ value: entry.id, label: entry.label || entry.id })),
  ]);
  const FOLLOW_OPTIONS = $derived([
    {
      value: 'always',
      label: text('FABRICATE.Admin.Manager.Iterative.Circumstances.FollowAlways', 'Always'),
    },
    {
      value: 'rolled',
      label: text('FABRICATE.Admin.Manager.Iterative.Circumstances.FollowRolled', 'Only on a roll'),
    },
  ]);

  const writeNext = (patch) => onUpdate({ next: { ...FOLLOW_DEFAULT, ...next, ...patch } });

  function chooseNext(value) {
    if (value === ROLL_AGAIN) onUpdate({ next: null });
    else writeNext({ circumstanceId: value });
  }
</script>

<div class="manager-iterative-circumstance-body" data-iterative-circumstance-follow={follow}>
  <Field as="div">
    <input
      type="text"
      data-iterative-circumstance-description={circumstance.id}
      aria-label={named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.DescriptionLabel',
        'Description of {label}, shown to players'
      )}
      placeholder={text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.DescriptionPlaceholder',
        'What players see, such as “A hot spot glows.”'
      )}
      value={circumstance.description ?? ''}
      onchange={(event) => onUpdate({ description: event.currentTarget.value })}
    />
  </Field>
  <div class="manager-iterative-circumstance-follow">
    <IterativeWord
      >{text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.NextSession',
        'Next session'
      )}</IterativeWord
    >
    <Select
      size="inline"
      class="manager-iterative-circumstance-next"
      minWidth={200}
      options={NEXT_OPTIONS}
      value={next?.circumstanceId ?? ROLL_AGAIN}
      ariaLabel={named(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.NextLabel',
        'Next session after {label}'
      )}
      triggerProps={{ 'data-iterative-circumstance-next': '' }}
      onChange={chooseNext}
    />
    {#if next}
      <SegmentedControl
        options={FOLLOW_OPTIONS}
        value={follow}
        ariaLabel={named(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.FollowLabel',
          'When {next} follows {label}'
        )}
        optionDataAttr="data-iterative-circumstance-follow-mode"
        onChange={(mode) => writeNext({ always: mode === 'always' })}
      />
    {:else}
      <IterativeWord
        >{text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.RollAgainTail',
          'on the circumstance roll.'
        )}</IterativeWord
      >
    {/if}
  </div>
  {#if follow === 'rolled'}
    <div class="manager-iterative-circumstance-follow">
      <ActionExpressionField
        value={next.roll ?? ''}
        profile="circumstanceRoll"
        kind="circumstanceFollowRoll"
        {counters}
        tokens={false}
        ariaLabel={named(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.FollowRoll',
          'Roll for {next} after {label}'
        )}
        {text}
        onChange={(roll) => writeNext({ roll })}
      />
      <Stepper
        value={followRange.min}
        allowUnset
        placeholder="–"
        size="26"
        ariaLabel={low.ariaLabel}
        decrementLabel={low.decrementLabel}
        incrementLabel={low.incrementLabel}
        inputProps={{ 'data-iterative-circumstance-follow-min': '' }}
        onChange={(min) => writeNext({ range: { ...followRange, min } })}
      />
      <IterativeWord
        >{text('FABRICATE.Admin.Manager.Iterative.Circumstances.To', 'to')}</IterativeWord
      >
      <Stepper
        value={followRange.max}
        allowUnset
        placeholder="–"
        size="26"
        ariaLabel={high.ariaLabel}
        decrementLabel={high.decrementLabel}
        incrementLabel={high.incrementLabel}
        inputProps={{ 'data-iterative-circumstance-follow-max': '' }}
        onChange={(max) => writeNext({ range: { ...followRange, max } })}
      />
      <span class="manager-iterative-circumstance-odds" data-iterative-circumstance-follow-odds
        >{odds(next.roll, followRange)}</span
      >
    </div>
    <p class="manager-iterative-circumstance-note">
      {text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.Otherwise',
        'Otherwise the circumstance roll decides.'
      )}
    </p>
  {/if}
  <FaultLine {faults} {sentence} id={faultsId} {text} />
</div>

<style>
  .manager-iterative-circumstance-body {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .manager-iterative-circumstance-follow {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-2) var(--fab-space-3);
    min-width: 0;
  }

  /* Room for "Roll again" and its sub-line, in the control and in the list it opens. */
  .manager-iterative-circumstance-follow :global(.manager-iterative-circumstance-next),
  .manager-iterative-circumstance-follow :global(.manager-iterative-circumstance-next button) {
    min-width: 9rem;
  }

  .manager-iterative-circumstance-odds {
    align-self: center;
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .manager-iterative-circumstance-note {
    margin: 0;
    color: var(--fab-text-subtle);
    font-size: 0.68rem;
    line-height: 1.45;
  }
</style>
