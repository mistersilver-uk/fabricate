<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of EffectLine, CounterRuleList, Kicker and Field for one every-session effect rather than offered as a vocabulary member -->
<!--
  The always-open body of one every-session effect on the Sessions screen: the counter change it
  makes, the Only when rules that gate it and the description players see. Edits apply as they are
  made, so every control writes through `onUpdate(patch)` and there is no Save.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `entry` | the stored every-session effect | — | `{ id, target, op, amount, when?, description? }` |
  | `counters` / `actions` / `statuses` | `{ id, label }[]` | `[]` | the counters it may change and read, and what its rules may name |
  | `circumstances` / `circumstancesOn` | `{ id, label }[]` / boolean | `null` / `false` | every circumstance a rule may name, and whether they are on; the amount offers them as tokens only while on |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `onUpdate(patch)` | function | no-op | writes `op`, `target`, `amount`, `when` or `description` |

  Invariants:
  - An empty Only when applies the effect after every session.
  - The amount shows what was typed until the library echoes it back, so a write in flight never
    rewinds the field; a write that is refused or fails gives the field back to the library.
-->
<script>
  import Field from '../../../components/Field.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';

  import CounterRuleList from './CounterRuleList.svelte';
  import EffectLine from './EffectLine.svelte';
  import FaultLine from './FaultLine.svelte';
  import { effectOpOptions } from './iterativeEffectCopy.js';
  import { everySessionFaults, isAmountFault } from './iterativeFieldFaults.js';

  let {
    entry,
    counters = [],
    actions = [],
    statuses = [],
    circumstances = null,
    circumstancesOn = false,
    text = (_key, fallback) => fallback,
    onUpdate = () => {},
  } = $props();

  const uid = $props.id();
  const faultId = `${uid}-line-fault`;
  let typed = $state(null);

  $effect(() => {
    if (typed !== null && typed === String(entry.amount ?? '')) typed = null;
  });

  const counterIds = $derived(new Set(counters.map((counter) => counter.id)));
  const faults = $derived(
    everySessionFaults(entry, {
      counterIds,
      actionIds: new Set(actions.map((action) => action.id)),
      statusIds: new Set(statuses.map((status) => status.id)),
      circumstanceIds: circumstances ? new Set(circumstances.map((entry) => entry.id)) : undefined,
      circumstancesOn,
    })
  );
  const lineFaults = $derived(
    faults.filter((fault) => !isAmountFault(fault) && fault.field !== 'rule')
  );
  const target = $derived(entry.target?.counterId ?? null);
  const targetMissing = $derived(typeof target === 'string' && !counterIds.has(target));
  const counterOptions = $derived.by(() => {
    const options = counters.map((counter) => ({ value: counter.id, label: counter.label }));
    return targetMissing ? [...options, { value: target, label: target }] : options;
  });
  const when = $derived(entry.when ?? {});

  function writeWhen({ rules, combine }) {
    onUpdate({ when: { combine, ...(rules.length > 0 && { rules }) } });
  }
</script>

<div class="manager-iterative-every-session-body" data-iterative-every-session-body={entry.id}>
  <div class="manager-iterative-every-session-line">
    <EffectLine
      op={entry.op}
      opOptions={effectOpOptions(text)}
      opLabel={text('FABRICATE.Admin.Manager.Iterative.EffectOpLabel', 'Operation')}
      scope="everySession"
      {target}
      targetOptions={counterOptions}
      targetLabel={text(
        'FABRICATE.Admin.Manager.Iterative.EffectCounterLabel',
        'Counter to change'
      )}
      targetProps={{ 'data-iterative-every-session-counter': '' }}
      targetInvalid={targetMissing}
      targetDescribedBy={targetMissing ? faultId : ''}
      amount={typed ?? String(entry.amount ?? '')}
      profile="everySession"
      {counters}
      circumstances={circumstancesOn ? (circumstances ?? []) : []}
      {text}
      amountFaults={faults.filter(isAmountFault)}
      amountLabel={text('FABRICATE.Admin.Manager.Iterative.EffectAmountLabel', 'Effect value')}
      onOp={(op) => onUpdate({ op })}
      onTarget={(counterId) => onUpdate({ target: { kind: 'counter', counterId } })}
      onAmount={async (amount) => {
        typed = amount;
        if ((await onUpdate({ amount })) === false) typed = null;
      }}
    />
  </div>
  <FaultLine faults={lineFaults} id={faultId} {text} />

  <div class="manager-iterative-every-session-when">
    <div class="manager-iterative-every-session-head">
      <Kicker>{text('FABRICATE.Admin.Manager.Iterative.OnlyWhen', 'Only when')}</Kicker>
      <span class="manager-iterative-every-session-note"
        >{text(
          'FABRICATE.Admin.Manager.Iterative.OnlyWhenHint',
          '· leave empty to apply after every session'
        )}</span
      >
    </div>
    <CounterRuleList
      rules={arrayOrEmpty(when.rules)}
      combine={when.combine ?? 'all'}
      counterSources={counters}
      {actions}
      {statuses}
      {circumstances}
      {circumstancesOn}
      {text}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.OnlyWhen', 'Only when')}
      data-iterative-every-session-rules
      onChange={writeWhen}
    />
  </div>

  <Field as="label">
    <span
      >{text(
        'FABRICATE.Admin.Manager.Iterative.EverySession.Description',
        'Description · shown to players'
      )}</span
    >
    <input
      type="text"
      data-iterative-every-session-description={entry.id}
      placeholder={text(
        'FABRICATE.Admin.Manager.Iterative.EverySession.DescriptionPlaceholder',
        'What players see, such as “The piece cools between sessions.”'
      )}
      value={entry.description ?? ''}
      onchange={(event) => onUpdate({ description: event.currentTarget.value })}
    />
  </Field>
</div>

<style>
  .manager-iterative-every-session-body,
  .manager-iterative-every-session-when {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-every-session-body {
    gap: var(--fab-space-3);
  }

  .manager-iterative-every-session-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-2);
  }

  .manager-iterative-every-session-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--fab-space-2);
  }

  .manager-iterative-every-session-note {
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
  }
</style>
