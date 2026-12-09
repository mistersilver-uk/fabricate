<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Select, SegmentedControl, ActionExpressionField, Stepper, SelectionCheckbox and FaultLine for a list of Starting Counter Rules, shared by the component card and a recipe ingredient's override rather than offered as a vocabulary member -->
<!--
  The rows of a Starting Counter Rule list, each its own bordered row: counter, Add or Subtract, the
  amount, a "Floor at 0" ("Ceiling at 0" under Subtract) checkbox, Once or Per unit, and under Per unit No limit or Up to a cap in
  total, then the picker rows' subtle × fixed at the right end. Each edit hands the whole next list
  to `onChange(rules)`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `rules` | `StartRule[]` | `[]` | `{ id, counterId, op, amount, per, cap?, floorAtZero? }`; a floored rule holds a negative amount at 0 rather than letting it flip the sign |
  | `counters` | `{ id, label }[]` | `[]` | the library counters a rule may name |
  | `tracked` | `Set<string>` \| `null` | `null` | the recipe's counters; a rule on another reads "(not tracked here)" |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onChange(rules)` | function | no-op | answers `false` when the write is refused |
  | `focusFallback()` | function | no-op | takes focus when the last rule is removed |

  Invariants:
  - The cap control is drawn only under Per unit, and choosing Once drops the cap.
  - An amount shows what was typed until `rules` echoes it back, so a write in flight never rewinds it.
  - A rule kept as authored, or naming a counter the library lacks, states its fault under its row.
  - After a Remove, focus moves to the next row's Remove, else the previous one's, else the fallback.
-->
<script>
  import { tick } from 'svelte';

  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';
  import SelectionCheckbox from '../../../components/SelectionCheckbox.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import Well from '../../../components/Well.svelte';
  import { interpolate } from '../checks/checksCopy.js';
  import ActionExpressionField from '../iterative/ActionExpressionField.svelte';
  import IterativeWord from '../iterative/IterativeWord.svelte';
  import { startRuleFault } from '../../../../../systems/normalize/iterativeStartRules.js';
  import FaultLine from '../iterative/FaultLine.svelte';
  import { expressionFaults } from '../iterative/iterativeFieldFaults.js';
  import { iterativeIssueSentence } from '../iterative/iterativeFaultCopy.js';
  import { capSeed, patchedStartRule, withoutStartRule } from './startRuleEdits.js';

  let {
    rules = [],
    counters = [],
    tracked = null,
    text = (_key, fallback) => fallback,
    onChange = () => {},
    focusFallback = () => {},
  } = $props();

  const opOptions = $derived([
    { value: 'add', label: text('FABRICATE.Admin.Manager.Component.StartRules.OpAdd', 'Add') },
    {
      value: 'subtract',
      label: text('FABRICATE.Admin.Manager.Component.StartRules.OpSubtract', 'Subtract'),
    },
  ]);
  const perOptions = $derived([
    { value: 'once', label: text('FABRICATE.Admin.Manager.Component.StartRules.Once', 'Once') },
    {
      value: 'unit',
      label: text('FABRICATE.Admin.Manager.Component.StartRules.PerUnit', 'Per unit'),
    },
  ]);
  const limitOptions = $derived([
    {
      value: 'none',
      label: text('FABRICATE.Admin.Manager.Component.StartRules.NoLimit', 'No limit'),
    },
    { value: 'capped', label: text('FABRICATE.Admin.Manager.Component.StartRules.UpTo', 'Up to') },
  ]);
  const counterIds = $derived(new Set(counters.map((counter) => counter.id)));

  let typed = $state({});
  $effect(() => {
    for (const rule of rules) {
      if (typed[rule.id] !== undefined && typed[rule.id] === String(rule.amount ?? '')) {
        delete typed[rule.id];
      }
    }
  });

  const labelOf = (rule) =>
    counters.find((counter) => counter.id === rule.counterId)?.label || rule.counterId;
  const counterOptions = (rule) => {
    const options = counters.map((counter) => ({ value: counter.id, label: counter.label }));
    return counterIds.has(rule.counterId)
      ? options
      : [...options, { value: rule.counterId, label: rule.counterId }];
  };
  const named = (langKey, fallback, rule) =>
    interpolate(text(langKey, fallback), { counter: labelOf(rule) });

  const removeName = (rule, index) =>
    interpolate(
      text(
        'FABRICATE.Admin.Manager.Component.StartRules.RemoveNamed',
        'Remove rule {n}, {counter}'
      ),
      { n: index + 1, counter: labelOf(rule) }
    );

  const patch = (rule, change) => onChange(patchedStartRule(rules, rule.id, change));

  /** The row's own marks: a rule that cannot be read, else a counter the library lacks. */
  function rowFaults(rule) {
    if (startRuleFault(rule) !== null) return [{ code: 'iterativeInvalidStartRule' }];
    if (counterIds.has(rule.counterId)) return [];
    return [{ code: 'iterativeUnknownCounter', counterName: String(rule.counterId) }];
  }
  const issueSentence = (fault) => iterativeIssueSentence(fault, text) || undefined;

  let list = $state(null);

  async function remove(index) {
    const ids = rules.map((rule) => rule.id);
    if ((await onChange(withoutStartRule(rules, ids[index]))) === false) return;
    await tick();
    const next = ids[index + 1] ?? ids[index - 1];
    const control = next
      ? list?.querySelector(`[data-start-rule="${next}"] [data-start-rule-remove]`)
      : null;
    if (control) control.focus();
    else focusFallback();
  }

  async function writeAmount(rule, amount) {
    typed[rule.id] = amount;
    if ((await patch(rule, { amount })) === false) delete typed[rule.id];
  }
</script>

<ul class="manager-start-rule-rows" bind:this={list}>
  {#each rules as rule, index (rule.id)}
    {@const subtracts = rule.op === 'subtract'}
    <li class="manager-start-rule-row" data-start-rule={rule.id}>
      <Well class="manager-start-rule-well">
        <div class="manager-start-rule-line">
          <Select
            size="inline"
            ariaLabel={named(
              'FABRICATE.Admin.Manager.Component.StartRules.CounterNamed',
              'Counter: {counter}',
              rule
            )}
            value={rule.counterId ?? null}
            options={counterOptions(rule)}
            triggerProps={{ 'data-start-rule-counter': '' }}
            onChange={(counterId) => patch(rule, { counterId })}
          />
          {#if tracked && !tracked.has(rule.counterId)}
            <IterativeWord
              ><span data-start-rule-untracked
                >{text(
                  'FABRICATE.Admin.Manager.Component.StartRules.Untracked',
                  '(not tracked here)'
                )}</span
              ></IterativeWord
            >
          {/if}
          <SegmentedControl
            options={opOptions}
            value={rule.op}
            density="inline"
            ariaLabel={named(
              'FABRICATE.Admin.Manager.Component.StartRules.OpNamed',
              '{counter} change',
              rule
            )}
            optionDataAttr="data-start-rule-op"
            onChange={(op) => patch(rule, { op })}
          />
          <ActionExpressionField
            value={typed[rule.id] ?? String(rule.amount ?? '')}
            profile="start"
            {counters}
            faults={expressionFaults(typed[rule.id] ?? String(rule.amount ?? ''), 'start', {
              counterIds,
            })}
            kind="start-rule"
            ariaLabel={named(
              'FABRICATE.Admin.Manager.Component.StartRules.AmountNamed',
              '{counter} amount',
              rule
            )}
            {text}
            onChange={(amount) => writeAmount(rule, amount)}
          />
          <SelectionCheckbox
            density="compact"
            checked={rule.floorAtZero === true}
            ariaLabel={named(
              subtracts
                ? 'FABRICATE.Admin.Manager.Component.StartRules.CeilingNamed'
                : 'FABRICATE.Admin.Manager.Component.StartRules.FloorNamed',
              subtracts ? '{counter}: ceiling at 0' : '{counter}: floor at 0',
              rule
            )}
            title={text(
              'FABRICATE.Admin.Manager.Component.StartRules.FloorHint',
              'A negative amount counts as 0, so a subtract of -2 subtracts nothing rather than adding 2.'
            )}
            data-start-rule-floor={rule.id}
            onChange={(floorAtZero) => patch(rule, { floorAtZero })}
          >
            {#snippet label()}<span class="manager-start-rule-floor-label"
                >{subtracts
                  ? text('FABRICATE.Admin.Manager.Component.StartRules.Ceiling', 'Ceiling at 0')
                  : text('FABRICATE.Admin.Manager.Component.StartRules.Floor', 'Floor at 0')}</span
              >{/snippet}
          </SelectionCheckbox>
          <SegmentedControl
            options={perOptions}
            value={rule.per === 'once' ? 'once' : 'unit'}
            density="inline"
            ariaLabel={named(
              'FABRICATE.Admin.Manager.Component.StartRules.PerNamed',
              'How often {counter} changes',
              rule
            )}
            optionDataAttr="data-start-rule-per"
            onChange={(per) => patch(rule, { per })}
          />
          {#if rule.per !== 'once'}
            <span class="manager-start-rule-limit-group">
              <SegmentedControl
                options={limitOptions}
                value={rule.cap ? 'capped' : 'none'}
                density="inline"
                ariaLabel={named(
                  'FABRICATE.Admin.Manager.Component.StartRules.LimitNamed',
                  '{counter} limit',
                  rule
                )}
                optionDataAttr="data-start-rule-limit"
                onChange={(limit) =>
                  patch(rule, { cap: limit === 'capped' ? capSeed(rule) : null })}
              />
              {#if rule.cap}
                <Stepper
                  value={rule.cap}
                  min={1}
                  ariaLabel={named(
                    'FABRICATE.Admin.Manager.Component.StartRules.CapNamed',
                    '{counter} cap in total',
                    rule
                  )}
                  decrementLabel={text(
                    'FABRICATE.Admin.Manager.Component.StartRules.CapDecrement',
                    'Lower the cap'
                  )}
                  incrementLabel={text(
                    'FABRICATE.Admin.Manager.Component.StartRules.CapIncrement',
                    'Raise the cap'
                  )}
                  inputProps={{ 'data-start-rule-cap': '' }}
                  onChange={(cap) => Number.isFinite(cap) && cap >= 1 && patch(rule, { cap })}
                />
                <IterativeWord
                  >{text(
                    'FABRICATE.Admin.Manager.Component.StartRules.InTotal',
                    'in total'
                  )}</IterativeWord
                >
              {/if}
            </span>
          {/if}
          <!-- The picker rows' own subtle cross, fixed at the row's right end. -->
          <button
            type="button"
            class="manager-recipe-option-remove manager-start-rule-remove"
            data-keyboard-focus="true"
            data-start-rule-remove={rule.id}
            aria-label={removeName(rule, index)}
            title={removeName(rule, index)}
            onclick={() => remove(index)}><i class="fas fa-xmark" aria-hidden="true"></i></button
          >
        </div>
        <FaultLine faults={rowFaults(rule)} sentence={issueSentence} {text} />
      </Well>
    </li>
  {/each}
</ul>

<style>
  .manager-start-rule-rows {
    display: grid;
    gap: var(--fab-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .manager-start-rule-row {
    min-width: 0;
  }

  /* Each rule's box is a well; `:global()` because `Well` writes it. */
  .manager-start-rule-row > :global(.manager-start-rule-well) {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  .manager-start-rule-remove {
    margin-left: auto;
  }

  .manager-start-rule-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* The checkbox's words stay on one line, and the amount takes the line's slack. */
  .manager-start-rule-floor-label {
    white-space: nowrap;
  }

  .manager-start-rule-line > :global(.manager-iterative-amount) {
    flex: 1 1 8rem;
    max-width: 18rem;
  }

  /* The limit, its cap and "in total" wrap as one group rather than one by one. */
  .manager-start-rule-limit-group {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--fab-space-2);
  }
</style>
