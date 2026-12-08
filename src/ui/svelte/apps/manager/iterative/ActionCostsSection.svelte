<!-- Svelte 5 runes mode -->
<!--
  The Crafting Action editor's Costs card: what the action pays from the workpiece's counters every
  session, before the check. Each cost is a bordered row: an amount expression, the counter it is
  paid from and whether the action needs enough of that counter to be taken, with the quiet cross
  at the end. A callout above the counters opens the documentation of what a formula can read.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `costs` |
  | `counters` | `{ id, label }[]` | `[]` | the counters a cost can be paid from |
  | `circumstances` | `{ id, label }[]` | `[]` | offered to an amount as `@circumstance` tokens; passed only while circumstances are on |
  | `context` | `{ counterIds, libraryOutcomeIds }` | — | what a cost's marks are judged against |
  | `faults` | `{ code, reason?, field }[]` | `[]` | the action-level marks; this card draws its `costs` one |
  | `materials` | `{ componentOptions, currencyUnits, currencyEnabled, basis }` | — | `ActionMaterialsSection`'s catalogues and basis |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` | function | no-op | runs `change(draft)`, the only way this card writes |

  Invariants:
  - Removing a cost hands focus to the adder, because the removed row's controls are gone, and
    adding one focuses its amount.
  - A cost's amount offers no token buttons; the callout names what it can read.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Select from '../../../components/Select.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';
  import { interpolate } from '../checks/checksCopy.js';

  import ActionExpressionField from './ActionExpressionField.svelte';
  import ActionMaterialsSection from './ActionMaterialsSection.svelte';
  import FaultLine from './FaultLine.svelte';
  import IterativeWord from './IterativeWord.svelte';
  import { ITERATIVE_FORMULAS_HREF } from './iterativeDocsLinks.js';
  import { costFaults, isAmountFault, listEntryFaults } from './iterativeFieldFaults.js';
  import { deriveIterativeId } from '../../../../model/iterativeLibraryNames.js';

  let {
    draft,
    counters = [],
    circumstances = [],
    context,
    faults = [],
    materials,
    text = (_key, fallback) => fallback,
    edit = () => {},
  } = $props();

  const uid = $props.id();
  let card = $state(null);

  const costs = $derived(arrayOrEmpty(draft.costs));
  // The toggle's name is drawn in bold inside the sentence, so the sentence is split around it.
  const fromLead = $derived(
    text(
      'FABRICATE.Admin.Manager.Iterative.CostsFromLead',
      'Taken from the workpiece. With {toggle} on, the action can’t be taken if that counter is too low; otherwise it pays what’s left.'
    ).split('{toggle}')
  );
  const entryFaults = $derived(listEntryFaults('cost', costs));
  const marks = $derived(faults.filter((fault) => fault.field === 'costs'));

  function counterOptions(cost) {
    const options = counters.map((counter) => ({ value: counter.id, label: counter.label }));
    const missing = typeof cost.counterId === 'string' && !context.counterIds.has(cost.counterId);
    return missing ? [...options, { value: cost.counterId, label: cost.counterId }] : options;
  }

  const counterName = (cost) =>
    counters.find((counter) => counter.id === cost.counterId)?.label ?? cost.counterId ?? '';

  const changeCost = (index, change) =>
    edit((action) => {
      change(action.costs[index]);
    });

  async function addCost() {
    edit((action) => {
      const held = arrayOrEmpty(action.costs);
      const taken = held.map((cost) => cost.id);
      const entry = { id: deriveIterativeId('', 'cost', taken), counterId: counters[0]?.id ?? '' };
      action.costs = [...held, { ...entry, amount: '1', needsEnough: true }];
    });
    await tick();
    [...(card?.querySelectorAll('[data-iterative-amount="cost"]') ?? [])].at(-1)?.focus();
  }

  async function removeCost(index) {
    edit((action) => {
      action.costs = action.costs.filter((_, at) => at !== index);
    });
    await tick();
    card?.querySelector('[data-iterative-add-cost]')?.focus();
  }
</script>

{#snippet needsEnoughName()}{text(
    'FABRICATE.Admin.Manager.Iterative.NeedsEnough',
    'Needs enough'
  )}{/snippet}

<InspectorCard data-iterative-section="costs">
  {#snippet title()}{text('FABRICATE.Admin.Manager.Iterative.SectionCosts', 'Costs')}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.SectionCostsNote',
      'Paid every session'
    )}{/snippet}
  <div class="manager-iterative-card-body" bind:this={card}>
    <p class="manager-iterative-note">
      {text(
        'FABRICATE.Admin.Manager.Iterative.CostsLead',
        'Paid before the check, whatever it rolls.'
      )}
    </p>
    <Callout
      tone="info"
      icon="fas fa-square-root-variable"
      title={text('FABRICATE.Admin.Manager.Iterative.FormulaCalloutTitle', 'Counters in formulas')}
      text={text(
        'FABRICATE.Admin.Manager.Iterative.FormulaCalloutText',
        'An amount can read a counter’s value and limits, such as @counter.heat, @min.heat, @max.heat and @target.heat, as well as @sessionCount.'
      )}
      data-iterative-formula-callout
    >
      {#snippet actions()}
        <Button
          tag="a"
          href={ITERATIVE_FORMULAS_HREF}
          target="_blank"
          rel="noreferrer"
          icon="fas fa-book-open"
          data-iterative-formula-docs
          >{text('FABRICATE.Admin.Manager.Iterative.FormulaDocs', 'Formula reference')}</Button
        >
      {/snippet}
    </Callout>
    <div class="manager-iterative-caption" data-iterative-costs-caption>
      <div class="manager-iterative-caption-title">
        <i class="fas fa-sliders" aria-hidden="true"></i>
        <Kicker as="span"
          >{text('FABRICATE.Admin.Manager.Iterative.CostsFrom', 'From counters')}</Kicker
        >
      </div>
      <p class="manager-iterative-note">
        {fromLead[0]}<strong
          >{text('FABRICATE.Admin.Manager.Iterative.NeedsEnough', 'Needs enough')}</strong
        >{fromLead.slice(1).join('')}
      </p>
    </div>
    {#if costs.length === 0}
      <p class="manager-iterative-note" data-iterative-costs-empty>
        {text('FABRICATE.Admin.Manager.Iterative.CostsEmpty', 'No counter costs.')}
      </p>
    {:else}
      <div class="manager-iterative-costs" role="list">
        {#each costs as cost, index (index)}
          {@const own = costFaults(cost, entryFaults[index], context)}
          {@const rowFaults = own.filter((fault) => !isAmountFault(fault))}
          {@const rowFaultId = `${uid}-cost-${index}-fault`}
          <div class="manager-iterative-cost" role="listitem" data-iterative-cost={cost.id}>
            <div class="manager-iterative-cost-line">
              <ActionExpressionField
                value={String(cost.amount ?? '')}
                profile="cost"
                {counters}
                {circumstances}
                {text}
                faults={own.filter(isAmountFault)}
                kind="cost"
                tokens={false}
                ariaLabel={text('FABRICATE.Admin.Manager.Iterative.CostAmountLabel', 'Cost amount')}
                onChange={(next) =>
                  changeCost(index, (entry) => {
                    entry.amount = next;
                  })}
              />
              <IterativeWord
                >{text('FABRICATE.Admin.Manager.Iterative.CostFrom', 'from')}</IterativeWord
              >
              <Select
                size="inline"
                class="manager-iterative-cost-counter"
                ariaLabel={text(
                  'FABRICATE.Admin.Manager.Iterative.CostCounterLabel',
                  'Cost counter'
                )}
                value={cost.counterId ?? null}
                options={counterOptions(cost)}
                invalid={rowFaults.length > 0}
                ariaDescribedBy={rowFaults.length > 0 ? rowFaultId : ''}
                triggerProps={{ 'data-iterative-cost-counter': '' }}
                onChange={(next) =>
                  changeCost(index, (entry) => {
                    entry.counterId = next;
                  })}
              />
              <span class="manager-iterative-cost-spacer"></span>
              <StatusToggle
                on={cost.needsEnough !== false}
                label={needsEnoughName}
                data-iterative-cost-needs-enough
                onclick={() =>
                  changeCost(index, (entry) => {
                    entry.needsEnough = entry.needsEnough === false;
                  })}
              />
              <!-- The picker rows' own subtle cross, as the counter rules draw it. -->
              <button
                type="button"
                class="manager-recipe-option-remove"
                data-keyboard-focus="true"
                data-iterative-cost-remove={cost.id}
                aria-label={interpolate(
                  text('FABRICATE.Admin.Manager.Iterative.RemoveCost', 'Remove {counter} cost'),
                  { counter: counterName(cost) }
                )}
                onclick={() => removeCost(index)}
                ><i class="fas fa-xmark" aria-hidden="true"></i></button
              >
            </div>
            <FaultLine faults={rowFaults} id={rowFaultId} {text} />
          </div>
        {/each}
      </div>
    {/if}
    <FaultLine faults={marks} {text} />
    <Button
      role="dashed"
      icon="fas fa-plus"
      class="manager-iterative-start"
      data-iterative-add-cost
      onclick={addCost}
    >
      {text('FABRICATE.Admin.Manager.Iterative.AddCost', 'Counter cost')}
    </Button>
    <ActionMaterialsSection
      {draft}
      componentOptions={materials.componentOptions}
      currencyUnits={materials.currencyUnits}
      currencyEnabled={materials.currencyEnabled}
      basis={materials.basis}
      {faults}
      {text}
      {edit}
    />
  </div>
</InspectorCard>

<style>
  .manager-iterative-costs {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* A counter's name reads whole in the select rather than clipping to a narrow trigger. */
  .manager-iterative-cost-line :global(.manager-iterative-cost-counter),
  .manager-iterative-cost-line :global(.manager-iterative-cost-counter button) {
    min-width: 8rem;
  }

  /* The cost row's switch and its name are set at the prototype's smaller scale. */
  .manager-iterative-cost-line :global(.fabricate-toggle .manager-status-toggle-name) {
    font-size: 11.5px;
    font-weight: 400;
  }

  .manager-iterative-cost-line :global(.fabricate-toggle .manager-status-toggle-track) {
    width: 30px;
    height: 18px;
    flex-basis: 30px;
  }

  .manager-iterative-cost-line :global(.fabricate-toggle .manager-status-toggle-knob) {
    width: 14px;
    height: 14px;
  }

  .manager-iterative-cost-line :global(.fabricate-toggle.is-on .manager-status-toggle-knob) {
    /* ratchet-exempt(design-system): knob travel derived from the track and knob sizes, not spacing */
    margin-left: 12px;
  }

  /* Each cost is its own bordered row, its toggle and cross at the far end. */
  .manager-iterative-cost {
    display: grid;
    gap: var(--fab-space-1);
    min-width: 0;
    padding: var(--fab-space-2);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-1);
  }

  .manager-iterative-cost-spacer {
    flex: 1 1 0;
  }

  .manager-iterative-caption strong {
    color: var(--fab-text-secondary);
    font-weight: 600;
  }

  .manager-iterative-cost-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }
</style>
