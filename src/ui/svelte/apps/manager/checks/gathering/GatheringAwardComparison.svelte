<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's The roll for Progressive: the comparison each award step is measured by,
  Meets or beats (`equal`) or Must beat (`exceed`). Under a partial award it does not apply, so
  both choices are unavailable and the reason beneath them is tied to the group.

  Props: `value` (the progressive draft), `onChange(next)` (the whole next draft).
-->
<script>
  import Caption from '../../../../components/Caption.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import SegmentedControl from '../../../../components/SegmentedControl.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let { value = null, onChange = () => {} } = $props();

  const uid = $props.id();
  const reasonId = `gathering-award-comparison-${uid}`;
  const heading = localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.ComparisonTitle');
  const partial = $derived(value?.awardMode === 'partial');
  const comparison = $derived(value?.awardMode === 'exceed' ? 'exceed' : 'equal');
  const options = $derived(
    [
      ['equal', 'FABRICATE.Admin.Manager.Checks.Gathering.Award.ComparisonMeet'],
      ['exceed', 'FABRICATE.Admin.Manager.Checks.Gathering.Award.ComparisonBeat'],
    ].map(([option, key]) => ({ value: option, label: localizeOr(key), disabled: partial }))
  );
</script>

<InspectorCard data-gathering-award-comparison={partial ? 'partial' : comparison}>
  {#snippet title()}{heading}{/snippet}
  {#snippet note()}{localizeOr(
      'FABRICATE.Admin.Manager.Checks.Gathering.Award.ComparisonIntro'
    )}{/snippet}
  <SegmentedControl
    {options}
    value={comparison}
    ariaLabel={heading}
    groupName="checks-gathering-award-comparison"
    optionDataAttr="data-gathering-award-comparison-option"
    density="field"
    aria-describedby={partial ? reasonId : undefined}
    onChange={(awardMode) => onChange({ ...value, awardMode })}
  />
  {#if partial}
    <Caption
      id={reasonId}
      icon="fas fa-circle-info"
      text={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.Award.ComparisonPartial')}
      data-gathering-award-comparison-reason
    />
  {/if}
</InspectorCard>
