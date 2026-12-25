<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's The roll for d100: the mode has no formula and no DC, so the page sets the
  failure rule (None, Natural 1, or Below a number with its bar from 2 to 99) and Modifier mode,
  which Gathering settings › Rules also sets. Both stage under the page's Save; a caption under
  each card says what the choice does now.

  Props: `rule` (`{ failureRule, failureBelow }`, normalized), `modifierMode` (`additive` |
  `multiplicative`), `onRule(next)` (the whole next rule), `onModifierMode(mode)`.
-->
<script>
  import Callout from '../../../../components/Callout.svelte';
  import Caption from '../../../../components/Caption.svelte';
  import Field from '../../../../components/Field.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import RadioCardGroup from '../../../../components/RadioCardGroup.svelte';
  import Stepper from '../../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../../components/stepperLabels.js';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import { SHARED_RULES, localizeRule } from '../../gathering-settings/gatheringRuleDefs.js';

  let {
    rule = { failureRule: 'none', failureBelow: 5 },
    modifierMode = 'additive',
    onRule = () => {},
    onModifierMode = () => {},
  } = $props();

  const RULE_OPTIONS = [
    {
      value: 'none',
      icon: 'fas fa-circle-minus',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.None'),
      description: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.NoneDesc'),
    },
    {
      value: 'natural1',
      icon: 'fas fa-dice-one',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.Natural1'),
      description: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.Natural1Desc'
      ),
    },
    {
      value: 'threshold',
      icon: 'fas fa-arrow-down-short-wide',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.Threshold'),
      description: localizeOr(
        'FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.ThresholdDesc'
      ),
    },
  ];
  const heading = localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.Heading');
  const barLabel = localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.Below');
  const barNames = stepperLabels(barLabel);
  const modifier = localizeRule(
    SHARED_RULES.find((entry) => entry.field === 'dropModifierMode'),
    localizeOr
  );

  const failing = $derived.by(() => {
    if (rule?.failureRule === 'natural1') return 1;
    return rule?.failureRule === 'threshold' ? rule.failureBelow - 1 : 0;
  });
  const ruleCaption = $derived.by(() => {
    if (failing === 0)
      return localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.CaptionNone');
    if (failing === 1)
      return localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.CaptionOne');
    return localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.CaptionMany',
      undefined,
      { count: failing }
    );
  });
  // Each mode's card shows its glyph and what a +10 modifier does under it.
  const MODIFIER_ICONS = { additive: 'fas fa-plus-minus', multiplicative: 'fas fa-xmark' };
  const MODIFIER_OPTIONS = modifier.options.map((option) => ({
    ...option,
    icon: MODIFIER_ICONS[option.value],
    description: modifier.effective[option.value],
  }));
  const chooseRule = (failureRule) => onRule({ ...rule, failureRule });
</script>

<div class="manager-checks-editor-stack" data-gathering-percentile-roll>
  <Callout text={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100Lead')} />

  <InspectorCard data-gathering-percentile-rule={rule?.failureRule}>
    {#snippet title()}{heading}{/snippet}
    {#snippet note()}{localizeOr(
        'FABRICATE.Admin.Manager.Checks.Gathering.D100.FailureRule.Intro'
      )}{/snippet}
    <RadioCardGroup
      legend={heading}
      options={RULE_OPTIONS}
      value={rule?.failureRule ?? 'none'}
      columns={3}
      layout="stacked"
      groupName="checks-gathering-d100-failure-rule"
      optionDataAttr="data-gathering-percentile-rule-option"
      onChange={chooseRule}
    />
    {#if rule?.failureRule === 'threshold'}
      <div class="manager-checks-d100-bar">
        <h4 class="manager-checks-card-subheading">{barLabel}</h4>
        <!-- `<div>`, not `<label>`: see the naming contract in `Stepper.svelte`. -->
        <Field as="div" data-gathering-percentile-bar={rule.failureBelow}>
          <Stepper
            value={rule.failureBelow}
            min={2}
            max={99}
            ariaLabel={barNames.ariaLabel}
            decrementLabel={barNames.decrementLabel}
            incrementLabel={barNames.incrementLabel}
            inputProps={{ 'data-gathering-percentile-bar-input': '' }}
            onChange={(failureBelow) => onRule({ ...rule, failureBelow })}
          />
        </Field>
      </div>
    {/if}
    {#snippet footer()}
      <Caption icon="fas fa-share" text={ruleCaption} data-gathering-percentile-failing={failing} />
    {/snippet}
  </InspectorCard>

  <InspectorCard data-gathering-percentile-modifier-mode={modifierMode}>
    {#snippet title()}{modifier.title}{/snippet}
    {#snippet note()}{modifier.help}
      {localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.ModifierModeShared')}{/snippet}
    <RadioCardGroup
      legend={modifier.title}
      options={MODIFIER_OPTIONS}
      value={modifierMode}
      groupName="checks-gathering-d100-modifier-mode"
      optionDataAttr="data-gathering-percentile-modifier-option"
      onChange={onModifierMode}
    />
  </InspectorCard>
</div>

<style>
  .manager-checks-d100-bar {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    margin-block-start: var(--fab-space-3);
  }

  .manager-checks-d100-bar > h4 {
    margin: 0;
  }
</style>
