<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's difficulty source, drawn at the head of the Difficulty card for Simple and
  Routed: each task's own difficulty (`dcScope: 'task'`), or one DC for every attempt
  (`'system'`), which every task's override then leaves unread.

  Props: `value` (the slot draft), `onChange(next)` (the whole next draft).
-->
<script>
  import RadioCardGroup from '../../../../components/RadioCardGroup.svelte';
  import { readDcScope } from '../../../../../../systems/gatheringCheckTarget.js';
  import { localizeOptions, localizeOr } from '../../../../util/localizeOr.js';

  let { value = null, onChange = () => {} } = $props();

  const options = localizeOptions([
    {
      value: 'task',
      icon: 'fas fa-layer-group',
      labelKey: 'FABRICATE.Admin.Manager.Checks.Gathering.DcScope.Task',
      descKey: 'FABRICATE.Admin.Manager.Checks.Gathering.DcScope.TaskDesc',
    },
    {
      value: 'system',
      icon: 'fas fa-hashtag',
      labelKey: 'FABRICATE.Admin.Manager.Checks.Gathering.DcScope.System',
      descKey: 'FABRICATE.Admin.Manager.Checks.Gathering.DcScope.SystemDesc',
    },
  ]);
  const scope = $derived(readDcScope(value));
</script>

<RadioCardGroup
  legend={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.DcScope.Legend')}
  legendVisible
  {options}
  value={scope}
  groupName="checks-gathering-dc-scope"
  columns={2}
  optionDataAttr="data-gathering-dc-scope-option"
  data-gathering-dc-scope={scope}
  onChange={(next) => {
    if (next !== scope) onChange({ ...value, dcScope: next });
  }}
/>
