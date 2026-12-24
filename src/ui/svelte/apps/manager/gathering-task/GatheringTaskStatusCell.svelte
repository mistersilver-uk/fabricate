<!-- Svelte 5 runes mode -->
<!--
  A task library row's Status cell: the task's on/off switch. A task a mode conversion switched off
  keeps its switch Off and `unavailable`, described by its reason and showing it as its tooltip,
  until it validates under the system's mode (`switchOff`, from `switchOffReadiness`). The
  description is the switch's own, so it outlives Foundry's tooltip writing and removing
  `aria-describedby`, and it is read once while that tooltip, saying the same, is open.

  Props: `task`, `switchOff` (null for an unmarked task), `name` (the row's task name), `label`
  (the stacked-cell caption) and `onToggle(enabled)`.
-->
<script>
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import { localizeOr as text } from '../../../util/localizeOr.js';
  import { switchOffReason } from './gatheringSwitchOffCopy.js';

  let { task, switchOff = null, name = '', label = '', onToggle = () => {} } = $props();

  const waiting = $derived(Boolean(switchOff) && !switchOff.ready);
  const reason = $derived(waiting ? switchOffReason(switchOff.marker) : '');
</script>

<span class="manager-labeled-cell manager-status-cell" data-label={label}>
  <StatusToggle
    on={task.enabled !== false}
    label={task.enabled === false
      ? text('FABRICATE.Admin.Manager.StatusOff', 'Off')
      : text('FABRICATE.Admin.Manager.StatusOn', 'On')}
    ariaLabel={text(
      'FABRICATE.Admin.Manager.Environment.Tasks.ToggleNamed',
      'Toggle {name}'
    ).replace('{name}', name)}
    unavailable={waiting}
    description={reason}
    data-tooltip-text={reason || undefined}
    data-gathering-task-switch-waiting={waiting ? '' : undefined}
    onclick={(event) => {
      event.stopPropagation();
      onToggle(task.enabled === false);
    }}
    onkeydown={(event) => event.stopPropagation()}
  />
</span>
