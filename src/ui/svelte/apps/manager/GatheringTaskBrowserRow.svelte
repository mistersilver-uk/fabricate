<!-- Svelte 5 runes mode -->
<!--
  One gathering task in the task browser, drawn as the default-density `ListRow`: the task's art,
  its name with the switched-off and duration chips, its facts, its description, and its switch,
  Edit and actions menu beside the row's own select button. Its tags sit beneath it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `task` | gathering task | required | The stored library task. |
  | `studio` | `createTaskStudio` object | required | Supplies the mode, the switches and the actions. |
  | `selected` | boolean | `false` | Draws the selection bar and presses the row button. |
  | `switchOff` | readiness or null | `null` | A switched-off task's readiness from `switchOffReadiness`. |
  | `systemConfig` | gathering system slice | `{}` | The vocabulary the tags are named from. |

  Invariants:
  - A press on the switch never selects the row, and a waiting switch forwards nothing — pinned by
    `tests/components/gathering-tasks-browser-row-mounted.test.js`.
-->
<script>
  import ActionMenu from '../../components/ActionMenu.svelte';
  import Chip from '../../components/Chip.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../gatheringImageDefaults.js';
  import { localizeOr } from '../../util/localizeOr.js';
  import GatheringTaskStatusCell from './gathering-task/GatheringTaskStatusCell.svelte';
  import { switchedOffChipLabel } from './gathering-task/gatheringSwitchOffCopy.js';
  import { taskDurationChip, taskRowMeta, taskTagChips } from './gatheringTasksBrowserModel.js';

  let { task, studio, selected = false, switchOff = null, systemConfig = {} } = $props();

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
  const tags = $derived(taskTagChips(task, systemConfig));
  // Duplicate and Delete as `ActionMenu` data, named by the command: the trigger names the row.
  function rowMenuItems() {
    return [
      {
        id: 'duplicate',
        label: localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Duplicate',
          'Duplicate gathering task'
        ),
        icon: 'fas fa-copy',
      },
      {
        id: 'delete',
        label: localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Delete',
          'Delete gathering task'
        ),
        icon: 'fas fa-trash',
        danger: true,
      },
    ];
  }
</script>

{#snippet badges()}
  {#if switchOff}
    <Chip density="list" tone="warning" icon="fas fa-flag" data-gathering-task-switched-off=""
      >{switchedOffChipLabel()}</Chip
    >
  {/if}
  <Chip
    density="list"
    icon={duration.icon}
    data-gathering-task-duration={duration.timed ? 'timed' : 'immediate'}>{duration.label}</Chip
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
  <ActionMenu
    items={rowMenuItems()}
    ariaLabel={localizeOr(
      'FABRICATE.Admin.Manager.Environment.Tasks.ActionsFor',
      'Gathering task actions for {name}',
      { name }
    )}
    onSelect={(action) => {
      if (action === 'duplicate') studio.duplicate(studio.systemId, task.id);
      else if (action === 'delete') studio.remove(studio.systemId, task.id);
    }}
  />
{/snippet}

{#snippet tagRow()}
  <span class="manager-gathering-task-tags" data-gathering-task-tags>
    {#each tags as chip (chip.key)}
      <Chip
        tone={chip.tone || ''}
        tint={chip.tint || ''}
        icon={chip.icon}
        style={chip.style}
        data-gathering-task-tag={chip.kind}>{chip.label}</Chip
      >
    {/each}
  </span>
{/snippet}

<ListRow
  {name}
  art={task?.img || DEFAULT_GATHERING_TASK_IMG}
  icon="fas fa-list-check"
  density="default"
  markSize={38}
  truncateName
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
  aside={tags.length > 0 ? tagRow : undefined}
/>

<style>
  .manager-gathering-task-tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }
</style>
