<!-- Svelte 5 runes mode -->
<!--
  The open body of one effect in the Crafting Action editor: its description, when it applies, its
  workpiece rules and the counter or status change it makes.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `effect` | the staged effect | — | read, and written only through `change` |
  | `rolls` | boolean | `false` | whether the action rolls the check; without it outcomes, success and the value compare are hidden and the workpiece rules stay |
  | `counters` / `actions` / `statuses` | `{ id, label }[]` | `[]` | the counters it may change and rules may read, the actions a rule may name, and the statuses it may apply or remove and a rule may name |
  | `circumstances` / `circumstancesOn` | `{ id, label }[]` / boolean | `null` / `false` | every circumstance a rule may name, and whether they are on; the amount offers them as tokens only while on |
  | `outcomes` | `{ id, name }[]` | `[]` | the routed check's outcomes, worst first |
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
  import Field from '../../../components/Field.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Select from '../../../components/Select.svelte';
  import SelectionCheckbox from '../../../components/SelectionCheckbox.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { bandToneFor } from '../checks/checkBandModel.js';
  import { interpolate } from '../checks/checksCopy.js';

  import CounterRuleList from './CounterRuleList.svelte';
  import EffectLine from './EffectLine.svelte';
  import FaultLine from './FaultLine.svelte';
  import IterativeWord from './IterativeWord.svelte';
  import {
    combineOptions,
    counterOpOptions,
    effectOpOptions,
    statusOpOptions,
    whenFootnote,
  } from './iterativeEffectCopy.js';
  import { isAmountFault } from './iterativeFieldFaults.js';
  import {
    effectTarget,
    effectTargetOptions,
    retargetEffect,
    setEffectAmount,
    setEffectDescription,
    setEffectOp,
    setEffectWhen,
    successWhen,
    toggledOutcomes,
  } from './effectDraftEdits.js';

  let {
    effect,
    rolls = false,
    counters = [],
    actions = [],
    statuses = [],
    circumstances = null,
    circumstancesOn = false,
    outcomes = [],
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
  const lineFaults = $derived(
    open ? faults.filter((fault) => !isAmountFault(fault) && fault.field !== 'rule') : []
  );
  const target = $derived(effectTarget(effect, { counters, statuses }));
  const isStatus = $derived(target.isStatus);
  const combineChoices = $derived(combineOptions(text));
  const successOptions = $derived([
    { value: 'any', label: text('FABRICATE.Admin.Manager.Iterative.SuccessEither', 'Either') },
    { value: 'yes', label: text('FABRICATE.Admin.Manager.Iterative.SuccessYes', 'Succeeded') },
    { value: 'no', label: text('FABRICATE.Admin.Manager.Iterative.SuccessNo', 'Failed') },
  ]);
  const targetOptions = $derived(
    effectTargetOptions({ counters, statuses, value: target.value }, text)
  );
  const setWhen = (key, value) => change(setEffectWhen(key, value));
  const toggleOutcome = (id, on) => setWhen('checkOutcomeIds', toggledOutcomes(ticked, id, on));
  const setSuccess = (next) => setWhen('success', successWhen(next));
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
      oninput={(event) => change(setEffectDescription(event.currentTarget.value))}></textarea>
  </Field>

  <div class="manager-iterative-when" data-iterative-effect-when>
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.AppliesWhen', 'Applies when')}</Kicker>
    <SegmentedControl
      class="manager-iterative-start"
      options={combineChoices}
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
        {#each outcomes as outcome, position (outcome.id)}
          <label class="manager-iterative-outcome">
            <SelectionCheckbox
              wrapper="contents"
              density="comfortable"
              checked={ticked.includes(outcome.id)}
              ariaLabel={outcome.name}
              data-iterative-effect-outcome={outcome.id}
              onChange={(on) => toggleOutcome(outcome.id, on)}
            />
            <span class="manager-iterative-outcome-name">
              <span
                class="manager-iterative-outcome-dot"
                data-iterative-outcome-dot={outcome.id}
                style={`--manager-outcome-dot: var(--fab-${bandToneFor(position, outcomes.length)});`}
                aria-hidden="true"
              ></span>
              {outcome.name}
            </span>
          </label>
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
            class="manager-iterative-compare-op"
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
      boxed
      columns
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
        tokens={false}
        op={effect.op}
        opOptions={isStatus ? statusOpOptions(text) : effectOpOptions(text)}
        opLabel={text('FABRICATE.Admin.Manager.Iterative.EffectOpLabel', 'Operation')}
        scope={isStatus ? 'status' : 'effect'}
        target={target.value}
        {targetOptions}
        targetLabel={text(
          'FABRICATE.Admin.Manager.Iterative.EffectTargetLabel',
          'Counter or status to change'
        )}
        targetProps={isStatus
          ? { 'data-iterative-effect-status': '' }
          : { 'data-iterative-effect-counter': '' }}
        targetInvalid={target.missing}
        targetDescribedBy={target.missing && lineFaults.length > 0 ? lineFaultId : ''}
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
              { status: target.statusLabel }
            )
          : text('FABRICATE.Admin.Manager.Iterative.EffectAmountLabel', 'Effect value')}
        onOp={(next) => change(setEffectOp(next))}
        onTarget={(value) => change(retargetEffect(value))}
        onAmount={(next) => change(setEffectAmount(next, isStatus))}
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

  /* The comparison keeps room for its longest phrase, "is at least", with air around it. */
  .manager-iterative-when-line :global(.manager-iterative-compare-op),
  .manager-iterative-when-line :global(.manager-iterative-compare-op button) {
    min-width: 8rem;
  }

  .manager-iterative-when-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  /* The tick and its outcome, centred on one line: the library's label form is built for a line of
     text and pads its label down, which would leave the name below the box. */
  .manager-iterative-outcome {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
    cursor: pointer;
  }

  /* The prototype's key: a 9px dot in the outcome's band tone, then its name as plain text. */
  .manager-iterative-outcome-name {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    color: var(--fab-text);
    font-size: 11.5px;
    font-weight: 500;
  }

  .manager-iterative-outcome-dot {
    flex: 0 0 auto;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--manager-outcome-dot);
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
