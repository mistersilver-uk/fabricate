<!-- Svelte 5 runes mode -->
<!--
  One gathering task in the task browser, drawn as the default-density `ListRow`: the task's art,
  its name with the switched-off and duration chips, its facts, its description, and its switch
  and Edit beside the row's own select button. Duplicate, Delete and its tags are the inspector's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `task` | gathering task | required | The stored library task. |
  | `studio` | `createTaskStudio` object | required | Supplies the mode, the switches and the actions. |
  | `selected` | boolean | `false` | Draws the selection bar and presses the row button. |
  | `switchOff` | readiness or null | `null` | A switched-off task's readiness from `switchOffReadiness`. |

  Invariants:
  - A press on the switch never selects the row, and a waiting switch forwards nothing — pinned by
    `tests/components/gathering-tasks-browser-row-mounted.test.js`.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../gatheringImageDefaults.js';
  import { localizeOr } from '../../util/localizeOr.js';
  import GatheringTaskStatusCell from './gathering-task/GatheringTaskStatusCell.svelte';
  import { switchedOffChipLabel } from './gathering-task/gatheringSwitchOffCopy.js';
  import { taskDurationChip, taskRowMeta } from './gatheringTasksBrowserModel.js';

  let { task, studio, selected = false, switchOff = null } = $props();

  const name = $derived(
    String(
      task?.name ||
        localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.UnnamedTask',
          'Unnamed gathering task'
        )
    ).trim()
  );
  const duration = $derived(taskDurationChip(task));
  const facts = $derived(taskRowMeta(task, studio));
</script>

{#snippet badges()}
  {#if switchOff}
    <Chip density="list" tone="warning" icon="fas fa-flag" data-gathering-task-switched-off=""
      >{switchedOffChipLabel()}</Chip
    >
  {/if}
  <Chip
    density="list"
    tone={duration.tone}
    icon={duration.icon}
    data-gathering-task-duration={duration.state}>{duration.label}</Chip
  >
{/snippet}

{#snippet meta()}
  {#each facts as fact (fact.id)}
    <span data-gathering-task-meta={fact.id}
      ><i class={fact.icon} aria-hidden="true"></i> {fact.text}</span
    >
  {/each}
{/snippet}

{#snippet description()}
  <span title={task.description || undefined}
    >{task.description ||
      localizeOr('FABRICATE.Admin.Manager.NoDescription', 'No description')}</span
  >
{/snippet}

{#snippet trailing()}
  <GatheringTaskStatusCell
    {task}
    {switchOff}
    {name}
    onToggle={(enabled) => studio.toggle(studio.systemId, task.id, enabled)}
  />
  <IconButton
    ariaLabel={localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.EditNamed', 'Edit {name}', {
      name,
    })}
    onclick={() => studio.edit(task.id)}
    icon="fas fa-edit"
  />
{/snippet}

<ListRow
  {name}
  art={task?.img || DEFAULT_GATHERING_TASK_IMG}
  icon="fas fa-list-check"
  density="default"
  markSize={38}
  muted={task?.enabled === false}
  {selected}
  selectionMark="bar"
  onOpen={() => studio.select(task.id)}
  role="listitem"
  data-gathering-task-id={task.id}
  {badges}
  {meta}
  children={description}
  {trailing}
/>
