<!-- Svelte 5 runes mode -->
<!--
  The open body of one effect in the Crafting Action editor: its description, when it applies, its
  workpiece rules and the counter or status change it makes.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `effect` | the staged effect | — | read, and written only through `change` |
  | `rolls` | boolean | `false` | whether the action rolls the check; without it tiers, success and the value compare are hidden and the workpiece rules stay |
  | `counters` / `actions` / `statuses` | `{ id, label }[]` | `[]` | the counters it may change and rules may read, the actions a rule may name, and the statuses it may apply or remove and a rule may name |
  | `circumstances` / `circumstancesOn` | `{ id, label }[]` / boolean | `null` / `false` | every circumstance a rule may name, and whether they are on; the amount offers them as tokens only while on |
  | `tiers` | `{ id, name }[]` | `[]` | the routed check's outcomes, worst first |
  | `faults` | `{ code, reason? }[]` | `[]` | this effect's marks, drawn only while `open` |
  | `open` | boolean | `false` | marks live in the row while the effect is collapsed, so each shows once |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `change(update)` | function | no-op | runs `update(effect)` against the staged copy |

  Invariants:
  - One All/Any choice combines the check conditions and the workpiece rules.
  - A status effect writes `target.statusId`, never a `counterId`, and Remove clears its amount.
  - An emptied key is dropped, so a saved effect carries only the conditions it has.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Field from '../../../components/Field.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';
  import SelectionCheckbox from '../../../components/SelectionCheckbox.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { BAND_CHIP_TONES, bandToneFor } from '../checks/checkBandModel.js';
  import { interpolate } from '../checks/checksCopy.js';

  import CounterRuleList from './CounterRuleList.svelte';
  import EffectLine from './EffectLine.svelte';
  import FaultLine from './FaultLine.svelte';
  import IterativeWord from './IterativeWord.svelte';
  import {
    counterOpOptions,
    effectOpOptions,
    statusOpOptions,
    whenFootnote,
  } from './iterativeEffectCopy.js';
  import { isAmountFault } from './iterativeFieldFaults.js';

  let {
    effect,
    rolls = false,
    counters = [],
    actions = [],
    statuses = [],
    circumstances = null,
    circumstancesOn = false,
    tiers = [],
    faults = [],
    open = false,
    text = (_key, fallback) => fallback,
    change = () => {},
  } = $props();

  const uid = $props.id();
  const lineFaultId = `${uid}-line-fault`;

  const when = $derived(effect.when ?? {});
  const combine = $derived(when.combine ?? 'all');
  const ticked = $derived(arrayOrEmpty(when.checkOutcomeIds));
  const success = $derived(
    typeof when.success === 'boolean' ? (when.success ? 'yes' : 'no') : 'any'
  );
  const compare = $derived(when.value ?? null);
  const counterIds = $derived(new Set(counters.map((counter) => counter.id)));
  const lineFaults = $derived(
    open ? faults.filter((fault) => !isAmountFault(fault) && fault.field !== 'rule') : []
  );
  const statusIds = $derived(new Set(statuses.map((status) => status.id)));
  const isStatus = $derived(effect.target?.kind === 'status');
  const targetMissing = $derived(
    isStatus
      ? !statusIds.has(effect.target.statusId)
      : typeof effect.target?.counterId === 'string' && !counterIds.has(effect.target.counterId)
  );
  const targetValue = $derived(
    isStatus ? `status:${effect.target.statusId}` : `counter:${effect.target?.counterId ?? ''}`
  );

  const combineOptions = $derived([
    { value: 'all', label: text('FABRICATE.Admin.Manager.Iterative.CombineAll', 'All must hold') },
    { value: 'any', label: text('FABRICATE.Admin.Manager.Iterative.CombineAny', 'Any one') },
  ]);
  const successOptions = $derived([
    { value: 'any', label: text('FABRICATE.Admin.Manager.Iterative.SuccessEither', 'Either') },
    { value: 'yes', label: text('FABRICATE.Admin.Manager.Iterative.SuccessYes', 'Succeeded') },
    { value: 'no', label: text('FABRICATE.Admin.Manager.Iterative.SuccessNo', 'Failed') },
  ]);
  const targetOptions = $derived.by(() => {
    const hinted = (kind, hint, list) =>
      list.map((entry) => ({ value: `${kind}:${entry.id}`, label: entry.label, hint }));
    const options = [
      ...hinted(
        'counter',
        text('FABRICATE.Admin.Manager.Iterative.TargetCounterHint', 'counter'),
        counters
      ),
      ...hinted(
        'status',
        text('FABRICATE.Admin.Manager.Iterative.TargetStatusHint', 'status'),
        statuses
      ),
    ];
    return options.some((option) => option.value === targetValue) ||
      targetValue === 'counter:' ||
      targetValue === 'status:'
      ? options
      : [
          ...options,
          { value: targetValue, label: targetValue.slice(targetValue.indexOf(':') + 1) },
        ];
  });
  const statusLabel = $derived(
    statuses.find((status) => status.id === effect.target?.statusId)?.label ??
      effect.target?.statusId ??
      ''
  );

  /** Switching kind restarts op and amount at the prototype's defaults for it (`gm:4507`). */
  function setTarget(value) {
    const at = value.indexOf(':');
    const id = value.slice(at + 1);
    change((entry) => {
      if (value.startsWith('status:')) {
        if (entry.target?.kind !== 'status') Object.assign(entry, { op: 'apply', amount: '3' });
        entry.target = { kind: 'status', statusId: id };
      } else {
        if (entry.target?.kind === 'status') Object.assign(entry, { op: 'add', amount: '1' });
        entry.target = { kind: 'counter', counterId: id };
      }
    });
  }

  function setOp(next) {
    change((entry) => {
      entry.op = next;
      if (entry.target?.kind === 'status' && next === 'remove') entry.amount = '';
    });
  }

  /** Writes `key` of `when`, creating it, and drops the key when `value` is empty. */
  function setWhen(key, value) {
    change((entry) => {
      entry.when = { combine: 'all', ...entry.when };
      if (value === undefined || (Array.isArray(value) && value.length === 0))
        delete entry.when[key];
      else entry.when[key] = value;
    });
  }

  const toggleTier = (id, on) =>
    setWhen('checkOutcomeIds', on ? [...ticked, id] : ticked.filter((held) => held !== id));

  const setSuccess = (next) => setWhen('success', next === 'any' ? undefined : next === 'yes');

  function setDescription(value) {
    change((entry) => {
      if (value.trim() === '') delete entry.description;
      else entry.description = value;
    });
  }
</script>

<div class="manager-iterative-effect-body" data-iterative-effect-body={effect.id}>
  <Field as="label">
    <span
      >{text('FABRICATE.Admin.Manager.Iterative.EffectDescription', 'Description')}
      <span class="manager-iterative-optional"
        >{text(
          'FABRICATE.Admin.Manager.Iterative.EffectDescriptionHint',
          '· optional, shown to players'
        )}</span
      ></span
    >
    <textarea
      rows="2"
      data-iterative-effect-description
      value={effect.description ?? ''}
      oninput={(event) => setDescription(event.currentTarget.value)}></textarea>
  </Field>

  <div class="manager-iterative-when" data-iterative-effect-when>
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.AppliesWhen', 'Applies when')}</Kicker>
    <SegmentedControl
      class="manager-iterative-start"
      options={combineOptions}
      value={combine}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.AppliesWhen', 'Applies when')}
      optionDataAttr="data-iterative-effect-combine"
      onChange={(next) => setWhen('combine', next)}
    />
    {#if rolls}
      <div class="manager-iterative-when-line">
        <IterativeWord
          >{text(
            'FABRICATE.Admin.Manager.Iterative.OutcomeAnyOf',
            'Outcome is any of'
          )}</IterativeWord
        >
        {#each tiers as tier, position (tier.id)}
          <SelectionCheckbox
            checked={ticked.includes(tier.id)}
            ariaLabel={tier.name}
            data-iterative-effect-tier={tier.id}
            onChange={(on) => toggleTier(tier.id, on)}
          >
            {#snippet label()}
              <Chip tone={BAND_CHIP_TONES[bandToneFor(position, tiers.length)] ?? 'neutral'}
                >{tier.name}</Chip
              >
            {/snippet}
          </SelectionCheckbox>
        {/each}
        {#if ticked.length === 0}
          <span class="manager-iterative-note"
            >{text(
              'FABRICATE.Admin.Manager.Iterative.OutcomeNone',
              'None ticked: any outcome'
            )}</span
          >
        {/if}
      </div>
      <div class="manager-iterative-when-line">
        <IterativeWord
          >{text('FABRICATE.Admin.Manager.Iterative.CheckResult', 'Check')}</IterativeWord
        >
        <SegmentedControl
          options={successOptions}
          value={success}
          ariaLabel={text('FABRICATE.Admin.Manager.Iterative.CheckResult', 'Check')}
          optionDataAttr="data-iterative-effect-success"
          onChange={setSuccess}
        />
      </div>
      <div class="manager-iterative-when-line">
        <IterativeWord
          >{text('FABRICATE.Admin.Manager.Iterative.CheckTotal', 'Check total')}</IterativeWord
        >
        {#if compare}
          <Select
            size="inline"
            ariaLabel={text('FABRICATE.Admin.Manager.Iterative.CompareOpLabel', 'Total comparison')}
            value={compare.op ?? null}
            options={counterOpOptions(text)}
            triggerProps={{ 'data-iterative-effect-compare-op': '' }}
            onChange={(op) => setWhen('value', { ...compare, op })}
          />
          {@const names = stepperLabels(
            text('FABRICATE.Admin.Manager.Iterative.CompareValueLabel', 'Compared value')
          )}
          <Stepper
            value={compare.value ?? null}
            ariaLabel={names.ariaLabel}
            decrementLabel={names.decrementLabel}
            incrementLabel={names.incrementLabel}
            inputProps={{ 'data-iterative-effect-compare-value': '' }}
            onChange={(value) => setWhen('value', { ...compare, value })}
          />
          <IconButton
            role="ghost"
            size="24"
            icon="fas fa-xmark"
            data-iterative-effect-compare-clear=""
            ariaLabel={text(
              'FABRICATE.Admin.Manager.Iterative.CompareClear',
              'Remove value compare'
            )}
            onclick={() => setWhen('value', undefined)}
          />
        {:else}
          <Button
            role="dashed"
            icon="fas fa-plus"
            data-iterative-effect-compare-add
            onclick={() => setWhen('value', { op: '>=', value: 0 })}
          >
            {text('FABRICATE.Admin.Manager.Iterative.CompareValue', 'Compare value')}
          </Button>
        {/if}
      </div>
    {:else}
      <p class="manager-iterative-note" data-iterative-effect-no-check>
        {text(
          'FABRICATE.Admin.Manager.Iterative.EffectNoCheck',
          'This action rolls no check, so its effects always apply.'
        )}
      </p>
    {/if}
    <p class="manager-iterative-note" data-iterative-effect-footnote>
      {whenFootnote(combine, text)}
    </p>
    <div class="manager-iterative-subheading">
      {text('FABRICATE.Admin.Manager.Iterative.WorkpieceRules', 'Workpiece rules')}
    </div>
    <CounterRuleList
      rules={arrayOrEmpty(when.rules)}
      {combine}
      counterSources={counters}
      {actions}
      {statuses}
      {circumstances}
      {circumstancesOn}
      {text}
      combineControl={false}
      showFaults={open}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.WorkpieceRules', 'Workpiece rules')}
      data-iterative-effect-rules
      onChange={({ rules }) => setWhen('rules', rules)}
    />
  </div>

  <div class="manager-iterative-effect-line" data-iterative-effect-line>
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.EffectHeading', 'Effect')}</Kicker>
    <div class="manager-iterative-when-line">
      <EffectLine
        op={effect.op}
        opOptions={isStatus ? statusOpOptions(text) : effectOpOptions(text)}
        opLabel={text('FABRICATE.Admin.Manager.Iterative.EffectOpLabel', 'Operation')}
        scope={isStatus ? 'status' : 'effect'}
        target={targetValue}
        {targetOptions}
        targetLabel={text(
          'FABRICATE.Admin.Manager.Iterative.EffectTargetLabel',
          'Counter or status to change'
        )}
        targetProps={isStatus
          ? { 'data-iterative-effect-status': '' }
          : { 'data-iterative-effect-counter': '' }}
        targetInvalid={targetMissing}
        targetDescribedBy={targetMissing && lineFaults.length > 0 ? lineFaultId : ''}
        amount={String(effect.amount ?? '')}
        profile={isStatus ? 'duration' : 'effect'}
        {counters}
        circumstances={circumstancesOn ? (circumstances ?? []) : []}
        {text}
        amountFaults={open ? faults.filter(isAmountFault) : []}
        amountHidden={isStatus && effect.op === 'remove'}
        amountLabel={isStatus
          ? interpolate(
              text(
                'FABRICATE.Admin.Manager.Iterative.EffectDurationLabel',
                'Sessions {status} lasts. Leave empty to last until removed.'
              ),
              { status: statusLabel }
            )
          : text('FABRICATE.Admin.Manager.Iterative.EffectAmountLabel', 'Effect value')}
        onOp={setOp}
        onTarget={setTarget}
        onAmount={(next) =>
          change((entry) => {
            entry.amount = isStatus && next.trim() === '' ? '' : next;
          })}
      />
    </div>
    <FaultLine faults={lineFaults} id={lineFaultId} {text} />
  </div>
</div>

<style>
  .manager-iterative-effect-body,
  .manager-iterative-when,
  .manager-iterative-effect-line {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-effect-body {
    padding: var(--fab-space-3);
    gap: var(--fab-space-3);
  }

  .manager-iterative-when-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-2);
  }

  .manager-iterative-subheading {
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    font-weight: 600;
  }

  .manager-iterative-optional {
    color: var(--fab-text-subtle);
  }
</style>
