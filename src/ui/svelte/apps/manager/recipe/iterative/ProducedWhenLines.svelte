<!-- Svelte 5 runes mode -->
<!--
  One iterative result set's Produced when lines: each a Success or Failure end and, optionally, ONE
  counter comparison that must hold with it, "Any value" until a counter is chosen. Any one line
  produces the set; a set with no line is never produced, and a line that does not parse draws its
  own mark. Only counters decide what a step produces.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `lines` | `ResultGroup.producedWhen` | `[]` | the lines as drafted: `{ end, rules }`, `rules` holding at most one counter rule |
  | `sources` / `counterNames` | `{ id, label }[]` | `[]` | the Counter Instances a line may name, and the library names of any other |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(lines)` — the whole next list; the last line removed hands `[]`.

  Invariants:
  - Removing a line hands focus to the next line's remove, else the When adder.
  - Choosing "Any value" drops the comparison; choosing a counter writes `>=` and 0 unless the line
    already held a comparison.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../../components/Button.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import SegmentedControl from '../../../../components/SegmentedControl.svelte';
  import Select from '../../../../components/Select.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../../components/stepperLabels.js';
  import Well from '../../../../components/Well.svelte';
  import { producedWhenLineFault } from '../../../../../../models/iterativeStepConfig.js';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import { arrayOrEmpty, isPlainObject } from '../../../../../../utils/scalars.js';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import { counterOpOptions } from '../../iterative/iterativeEffectCopy.js';
  import { ruleCounterLabel } from '../../iterative/counterRuleSources.js';

  let {
    lines = [],
    sources = [],
    counterNames = [],
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const uid = $props.id();
  let root = $state(null);

  const held = $derived(arrayOrEmpty(lines));
  const ends = $derived([
    {
      value: 'success',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.EndSuccess', 'Success'),
      icon: 'fas fa-check',
      variant: 'success',
    },
    {
      value: 'failure',
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.EndFailure', 'Failure'),
      icon: 'fas fa-xmark',
      variant: 'danger',
    },
  ]);
  const ANY = '';
  const opOptions = $derived(counterOpOptions(text));
  const valueNames = $derived(
    stepperLabels(text('FABRICATE.Admin.Manager.Iterative.RuleValueLabel', 'Rule value'))
  );
  const counterIds = $derived(new Set(sources.map((source) => source.id)));
  /**
   * The line's counter rule, or `null` for any value. A stored rule of another source is not one, so
   * choosing a counter over it writes a fresh comparison rather than carrying its `in`.
   */
  const ruleOf = (view) =>
    arrayOrEmpty(view.rules).find((rule) => isPlainObject(rule) && rule.source === 'counter') ??
    null;
  /** Any value, each tracked counter, then a counter the sources lack so its line still reads. */
  const counterChoices = (rule) => [
    {
      value: ANY,
      label: text('FABRICATE.Admin.Manager.Recipe.Iterative.AnyValue', 'Any value'),
    },
    ...sources.map((source) => ({ value: source.id, label: source.label })),
    ...(rule && !counterIds.has(rule.counterId)
      ? [
          {
            value: rule.counterId,
            label: fill(
              text(
                'FABRICATE.Admin.Manager.Iterative.RuleCounterUntrackedOption',
                '{counter} (not tracked)'
              ),
              { counter: ruleCounterLabel(rule.counterId, sources, counterNames) }
            ),
          },
        ]
      : []),
  ];
  const withCounter = (view, counterId) =>
    counterId === ANY
      ? { ...view, rules: [] }
      : {
          ...view,
          rules: [
            {
              source: 'counter',
              counterId,
              op: ruleOf(view)?.op ?? '>=',
              value: Number(ruleOf(view)?.value ?? 0),
            },
          ],
        };
  const withRule = (view, patch) => ({ ...view, rules: [{ ...ruleOf(view), ...patch }] });
  const removeName = (index) =>
    fill(
      text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.RemoveProducedWhen',
        'Remove Produced when line {n}'
      ),
      { n: index + 1 }
    );
  const faultId = (index) => `${uid}-line-${index}-fault`;
  const viewOf = (line) => (isPlainObject(line) ? line : {});

  const replaceAt = (index, line) =>
    onChange(held.map((entry, at) => (at === index ? line : entry)));

  async function removeAt(index) {
    onChange(held.filter((_, at) => at !== index));
    await tick();
    const removes = root?.querySelectorAll('[data-produced-when-remove]') ?? [];
    (removes[index] ?? root?.querySelector('[data-produced-when-add]'))?.focus();
  }
</script>

<div class="manager-produced-when" bind:this={root} data-produced-when>
  <Kicker as="span"
    >{text('FABRICATE.Admin.Manager.Recipe.Iterative.ProducedWhen', 'Produced when')}</Kicker
  >
  {#each held as line, index (index)}
    {@const view = viewOf(line)}
    {@const fault = producedWhenLineFault(line)}
    {@const rule = ruleOf(view)}
    <Well class="manager-produced-when-line" data-produced-when-line={index}>
      <SegmentedControl
        options={ends}
        value={view.end ?? ''}
        density="inline"
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.ProducedWhenEnd',
          'Success or failure'
        )}
        optionDataAttr="data-produced-when-end"
        aria-invalid={fault ? 'true' : undefined}
        aria-describedby={fault ? faultId(index) : undefined}
        onChange={(end) => replaceAt(index, { ...view, end, rules: arrayOrEmpty(view.rules) })}
      />
      <span class="manager-produced-when-and"
        >{text('FABRICATE.Admin.Manager.Iterative.JoinerAnd', 'and')}</span
      >
      <Select
        size="inline"
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.ProducedWhenCounter',
          'Counter for this result'
        )}
        value={rule ? (rule.counterId ?? ANY) : ANY}
        options={counterChoices(rule)}
        triggerProps={{ 'data-produced-when-counter': '' }}
        onChange={(counterId) => replaceAt(index, withCounter(view, counterId))}
      />
      {#if rule}
        <Select
          size="inline"
          ariaLabel={text('FABRICATE.Admin.Manager.Iterative.RuleOpLabel', 'Comparison')}
          value={rule.op ?? null}
          options={opOptions}
          minWidth={140}
          triggerProps={{ 'data-produced-when-op': '' }}
          onChange={(op) => replaceAt(index, withRule(view, { op }))}
        />
        <Stepper
          value={rule.value ?? null}
          ariaLabel={valueNames.ariaLabel}
          decrementLabel={valueNames.decrementLabel}
          incrementLabel={valueNames.incrementLabel}
          inputProps={{ 'data-produced-when-value': '' }}
          onChange={(value) => replaceAt(index, withRule(view, { value }))}
        />
      {/if}
      <!-- The picker rows' own subtle cross, fixed at the row's right end. -->
      <button
        type="button"
        class="manager-recipe-option-remove manager-produced-when-remove"
        data-keyboard-focus="true"
        data-produced-when-remove={index}
        aria-label={removeName(index)}
        title={removeName(index)}
        onclick={() => removeAt(index)}><i class="fas fa-xmark" aria-hidden="true"></i></button
      >
      {#if fault}
        <div class="manager-produced-when-fault">
          <FaultLine
            id={faultId(index)}
            faults={fault ? [{ code: 'iterativeInvalidEntry', reason: fault }] : []}
            {text}
          />
        </div>
      {/if}
    </Well>
  {/each}
  <FaultLine
    faults={held.length === 0
      ? [
          {
            tone: 'warning',
            message: text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.NeverProduced',
              'Never produced. Add when it should be.'
            ),
          },
        ]
      : []}
    {text}
  />
  <div class="manager-produced-when-add">
    <Button
      role="dashed"
      size="26"
      icon="fas fa-plus"
      data-produced-when-add
      onclick={() => onChange([...held, { end: 'success', rules: [] }])}
      >{text('FABRICATE.Admin.Manager.Recipe.Iterative.AddProducedWhen', 'When')}</Button
    >
  </div>
</div>

<style>
  .manager-produced-when {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* Each line is its own bordered row: the controls read left to right, the remove fixed at the end. */
  .manager-produced-when > :global(.manager-produced-when-line) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    box-sizing: border-box;
    min-width: 0;
  }

  .manager-produced-when-remove {
    margin-left: auto;
  }

  .manager-produced-when-and {
    display: inline-flex;
    align-items: center;
    color: var(--fab-text-muted);
    font-size: 0.6875rem;
    font-weight: 500;
  }

  .manager-produced-when-fault {
    flex: 1 0 100%;
  }

  .manager-produced-when-add {
    justify-self: start;
  }
</style>
