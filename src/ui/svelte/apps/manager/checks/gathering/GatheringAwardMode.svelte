<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's Outcomes for Progressive: three award cards (every step met, the highest
  step only, a partial award) and a worked example that spends one value down four steps under
  the chosen card. One caption under the cards says how the chosen card covers a step, by the
  comparison The roll sets for every step and the highest step; leaving Partial restores Meets or
  beats. The last line says the ordered list itself lives on each task.

  Props: `value` (the progressive draft), `onChange(next)` (the whole next draft).
-->
<script>
  import Caption from '../../../../components/Caption.svelte';
  import Chip from '../../../../components/Chip.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import KickerHeading from '../../../../components/KickerHeading.svelte';
  import ListRow from '../../../../components/ListRow.svelte';
  import RadioCardGroup from '../../../../components/RadioCardGroup.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import {
    EXAMPLE_COSTS,
    EXAMPLE_VALUE,
    awardCard,
    awardExample,
    chooseAwardCard,
  } from './gatheringAwardExample.js';

  let { value = null, onChange = () => {} } = $props();

  const card = $derived(awardCard(value));
  const covered = $derived.by(() => {
    if (card === 'partial') {
      return localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.CoveredPartial');
    }
    return value?.awardMode === 'exceed'
      ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.CoveredBeat')
      : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.CoveredMeet');
  });
  const options = $derived([
    {
      value: 'all',
      icon: 'fas fa-list-check',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.All'),
      description: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.AllDesc'),
    },
    {
      value: 'highest',
      icon: 'fas fa-arrow-up-right-dots',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.Highest'),
      description: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.HighestDesc'),
    },
    {
      value: 'partial',
      icon: 'fas fa-circle-half-stroke',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.Partial'),
      description: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.PartialDesc'),
    },
  ]);
  const heading = localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.Title');

  const STATES = {
    granted: {
      tone: 'positive',
      key: 'FABRICATE.Admin.Manager.Checks.Gathering.Award.StateGranted',
    },
    met: { tone: 'info', key: 'FABRICATE.Admin.Manager.Checks.Gathering.Award.StateMet' },
    partial: {
      tone: 'warning',
      key: 'FABRICATE.Admin.Manager.Checks.Gathering.Award.StatePartial',
    },
    short: { tone: 'neutral', key: 'FABRICATE.Admin.Manager.Checks.Gathering.Award.StateShort' },
  };
  const steps = $derived(awardExample(value));
</script>

<InspectorCard data-gathering-award-mode={card}>
  {#snippet title()}{heading}{/snippet}
  {#snippet note()}{localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.Intro')}{/snippet}
  <RadioCardGroup
    legend={heading}
    {options}
    value={card}
    columns={3}
    layout="stacked"
    groupName="checks-gathering-award-mode"
    optionDataAttr="data-gathering-award-option"
    onChange={(next) => onChange(chooseAwardCard(value, next))}
  />
  <Caption text={covered} data-gathering-award-covered={card} />
  <div class="manager-checks-award-example" data-gathering-award-example>
    <KickerHeading
      label={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.ExampleHeading')}
    />
    <ol class="manager-checks-award-steps">
      {#each steps as step (step.position)}
        <li>
          <ListRow
            name={localizeOr(
              'FABRICATE.Admin.Manager.Checks.Gathering.Award.ExampleStep',
              undefined,
              {
                position: step.position,
              }
            )}
            markSize={0}
            detailAlign="end"
            bodyBasis="fill"
            data-gathering-award-step={step.state}
          >
            {#snippet trailing()}
              <span class="manager-checks-award-threshold">≥{step.threshold}</span>
              <Chip tone={STATES[step.state].tone} density="row">
                {localizeOr(STATES[step.state].key)}
              </Chip>
            {/snippet}
          </ListRow>
        </li>
      {/each}
    </ol>
    <Caption
      text={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.ExampleCaption', undefined, {
        value: EXAMPLE_VALUE,
        costs: EXAMPLE_COSTS.join(', '),
      })}
    />
  </div>
  <Caption
    text={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.Footer')}
    data-gathering-award-footer=""
  />
</InspectorCard>

<style>
  .manager-checks-award-example {
    display: grid;
    gap: var(--fab-space-2);
    margin-block-start: var(--fab-space-4);
  }

  .manager-checks-award-steps {
    display: grid;
    gap: var(--fab-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .manager-checks-award-threshold {
    color: var(--fab-text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
