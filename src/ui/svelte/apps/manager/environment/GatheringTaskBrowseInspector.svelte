<!-- Svelte 5 runes mode -->
<!--
  The selected gathering task while the task library is browsed: its identity and status, its
  biome, weather and time-of-day chips, its description, four facts, the mode's own list, the
  environments that include or exclude it, and Edit, Duplicate and Delete in the pinned foot.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `task` | gathering task or null | `null` | The selected library task; null draws the empty state. |
  | `studio` | `createTaskStudio` object | required | The mode, switches, vocabulary, components and actions. |
  | `environmentImage` / `environmentName` | functions | required | The route model's environment readers. |

  Invariants:
  - After Duplicate, focus moves to the copy's row button once it is selected; after Delete, to
    the next row's button, or to the header's Create button when the list is empty.
  - A Duplicate that made nothing, or a Delete declined or refused, moves no focus, then or later.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Medallion from '../../../components/Medallion.svelte';
  import StatBox from '../../../components/StatBox.svelte';
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../../gatheringImageDefaults.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { isPage, restoreFocus } from '../../../util/modalFocus.js';
  import { statusChipTone } from '../../../util/statusChipTone.js';
  import InspectorPanel from '../InspectorPanel.svelte';
  import { switchedOffChipLabel } from '../gathering-task/gatheringSwitchOffCopy.js';
  import { taskTagChips } from '../gatheringTasksBrowserModel.js';
  import CompositionStatePill from './CompositionStatePill.svelte';
  import {
    inspectorEnvironments,
    taskInspectorFacts,
    taskInspectorList,
  } from './gatheringTaskInspectorModel.js';

  let { task = null, studio, environmentImage, environmentName } = $props();

  const name = $derived(
    String(
      task?.name ||
        localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.UnnamedTask',
          'Unnamed gathering task'
        )
    ).trim()
  );
  const switchOff = $derived(task ? studio.switchOff : null);
  const tags = $derived(task ? taskTagChips(task, studio.systemConfig) : []);
  const environments = $derived(
    task ? inspectorEnvironments(task, studio) : { entries: [], activeCount: 0 }
  );
  const facts = $derived(task ? taskInspectorFacts(task, studio, environments.activeCount) : []);
  const list = $derived(task ? taskInspectorList(task, studio) : null);

  let root = $state(null);
  const headingId = $props.id();
  // A focus move waiting for the selection a Duplicate or Delete changes: `from` is the task the
  // verb was pressed on, `host` the window it was pressed in, and `next` the row a Delete hands to.
  let pendingFocus = null;

  // The manager window the inspector sits in, or its document when it is mounted alone.
  const hostOf = () => root?.closest('.fabricate-manager') ?? root?.ownerDocument ?? null;
  const rows = (host) => [
    ...(host?.querySelectorAll('[data-gathering-tasks-browser] [data-gathering-task-id]') ?? []),
  ];
  const rowIds = (host) => rows(host).map((row) => row.dataset.gatheringTaskId);
  const rowButton = (host, id) =>
    rows(host)
      .find((row) => row.dataset.gatheringTaskId === id)
      ?.querySelector('.fabricate-list-row-open') ?? null;

  $effect(() => {
    const id = task?.id ?? '';
    const pending = pendingFocus;
    if (!pending || id === pending.from) return;
    pendingFocus = null;
    const { host } = pending;
    void tick().then(() => {
      if (pending.verb === 'duplicate') {
        rowButton(host, id)?.focus();
        return;
      }
      const next = pending.next ? rowButton(host, pending.next) : null;
      (next ?? host?.querySelector('[data-gathering-task-create]'))?.focus();
    });
  });

  // The verb's outcome, a value or a promise: one that says nothing happened drops its focus move
  // and gives the verb back the focus Foundry's confirm dialog took, unless the GM has moved on.
  function settle(pending, outcome, happened) {
    pendingFocus = pending;
    const drop = () => {
      if (pendingFocus !== pending) return;
      pendingFocus = null;
      const { host, press } = pending;
      const active = press.ownerDocument.activeElement;
      if (isPage(active) || !host.contains(active)) restoreFocus(press, null);
    };
    void Promise.resolve(outcome).then((value) => {
      if (!happened(value)) drop();
    }, drop);
  }

  function duplicate({ currentTarget: press }) {
    const pending = { verb: 'duplicate', from: task.id, host: hostOf(), press };
    settle(pending, studio.duplicate(studio.systemId, task.id), (copy) => Boolean(copy));
  }

  function remove({ currentTarget: press }) {
    const host = hostOf();
    const ids = rowIds(host);
    const at = ids.indexOf(task.id);
    const next = ids[at + 1] ?? ids[at - 1] ?? '';
    const pending = { verb: 'delete', from: task.id, host, next, press };
    settle(pending, studio.remove(studio.systemId, task.id), (result) => result !== false);
  }
</script>

{#snippet unmatchedChip()}
  <Chip tone="warning" icon="fas fa-triangle-exclamation" data-gathering-task-unmatched=""
    >{localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoTier', 'No tier')}</Chip
  >
{/snippet}

{#if task}
  <InspectorPanel data-gathering-task-inspector="">
    <div class="manager-gathering-task-browse-inspector" bind:this={root}>
      <Kicker
        >{localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Selected',
          'Selected gathering task'
        )}</Kicker
      >
      <div class="manager-gathering-task-browse-hero">
        <Medallion
          art={task.img || DEFAULT_GATHERING_TASK_IMG}
          icon="fas fa-list-check"
          size={38}
          alt=""
        />
        <div class="fab-stack" data-gap="1">
          <h2 class="manager-inspector-name" title={name}>{name}</h2>
          <div class="manager-chip-row">
            {#if switchOff}
              <Chip tone="warning" icon="fas fa-flag" data-gathering-task-switched-off=""
                >{switchedOffChipLabel()}</Chip
              >
            {:else}
              <Chip
                tone={statusChipTone(task.enabled === false ? 'subtle' : 'success')}
                icon="fas fa-circle"
                data-gathering-task-status={task.enabled === false ? 'disabled' : 'active'}
                >{task.enabled === false
                  ? localizeOr('FABRICATE.Admin.Manager.StatusDisabled', 'Disabled')
                  : localizeOr('FABRICATE.Admin.Manager.StatusActive', 'Active')}</Chip
              >
            {/if}
          </div>
        </div>
      </div>

      {#if tags.length > 0}
        <div class="manager-chip-row" data-gathering-task-tags>
          {#each tags as chip (chip.key)}
            <Chip
              tone={chip.tone || ''}
              tint={chip.tint || ''}
              icon={chip.icon}
              style={chip.style}
              data-gathering-task-tag={chip.kind}>{chip.label}</Chip
            >
          {/each}
        </div>
      {/if}

      <p class="manager-muted">
        {task.description ||
          localizeOr(
            'FABRICATE.Admin.Manager.NoDescriptionAdded',
            'No description has been added.'
          )}
      </p>

      <div class="manager-gathering-task-browse-facts">
        {#each facts as fact (fact.id)}
          <StatBox
            value={String(fact.value)}
            label={fact.label}
            valueDataAttr="data-gathering-task-fact-value"
            data-gathering-task-fact={fact.id}
          />
        {/each}
      </div>

      <section
        class="fab-stack"
        data-gap="1"
        aria-labelledby={`${headingId}-list`}
        data-gathering-task-list={list.mode}
      >
        <div id={`${headingId}-list`}><Kicker as="h3">{list.title}</Kicker></div>
        {#each list.rows as row (row.id)}
          <ListRow
            name={row.name}
            art={row.art}
            icon="fas fa-cube"
            detail={row.value}
            detailAlign="end"
            data-gathering-task-list-row={row.id}
            trailing={row.unmatched ? unmatchedChip : undefined}
          />
        {:else}
          <EmptyState inline hint={list.empty} data-gathering-task-list-empty="" />
        {/each}
      </section>

      <section
        class="fab-stack"
        data-gap="1"
        aria-labelledby={`${headingId}-environments`}
        data-gathering-task-environments
      >
        <div id={`${headingId}-environments`}>
          <Kicker as="h3"
            >{localizeOr(
              'FABRICATE.Admin.Manager.Environment.Tasks.Environments',
              'Environments'
            )}</Kicker
          >
        </div>
        {#each environments.entries as entry (entry.environment.id)}
          <ListRow
            name={environmentName(entry.environment)}
            art={environmentImage(entry.environment)}
            icon="fas fa-mountain-sun"
            data-gathering-task-environment={entry.environment.id}
            data-gathering-task-environment-state={entry.state}
          >
            {#snippet trailing()}
              <CompositionStatePill state={entry.state} />
              {#if entry.waiting}
                <Chip tone="warning" icon="fas fa-hourglass-half" data-gathering-task-waiting=""
                  >{localizeOr(
                    'FABRICATE.Admin.Manager.EnvironmentEditor.Runtime.ConditionsBlocked',
                    'Waiting'
                  )}</Chip
                >
              {/if}
            {/snippet}
          </ListRow>
        {:else}
          <EmptyState
            inline
            hint={task.enabled === false
              ? localizeOr(
                  'FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoEnvironmentsDisabled',
                  'No environment includes this task while it is disabled.'
                )
              : localizeOr(
                  'FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoEnvironments',
                  'No environment includes this task.'
                )}
            data-gathering-task-environments-empty=""
          />
        {/each}
      </section>
    </div>
    {#snippet foot()}
      <Button
        role="primary"
        icon="fas fa-pen"
        fullWidth
        data-gathering-task-action="edit"
        onclick={() => studio.edit(task.id)}
        >{localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.Edit', 'Edit task')}</Button
      >
      <div class="manager-gathering-task-browse-verbs">
        <Button
          icon="fas fa-copy"
          fullWidth
          data-gathering-task-action="duplicate"
          onclick={duplicate}
          >{localizeOr(
            'FABRICATE.Admin.Manager.Environment.Tasks.Browse.Duplicate',
            'Duplicate'
          )}</Button
        >
        <Button
          role="danger"
          icon="fas fa-trash"
          fullWidth
          data-gathering-task-action="delete"
          onclick={remove}>{localizeOr('FABRICATE.Admin.Manager.Delete', 'Delete')}</Button
        >
      </div>
    {/snippet}
  </InspectorPanel>
{:else}
  <EmptyState
    fill
    icon="fas fa-list-check"
    title={localizeOr(
      'FABRICATE.Admin.Manager.Environment.Tasks.SelectTask',
      'Select a gathering task'
    )}
    hint={localizeOr(
      'FABRICATE.Admin.Manager.Environment.Tasks.InspectorHint',
      "The inspector shows the selected gathering task's facts, its results and the environments that include it."
    )}
  />
{/if}

<style>
  .manager-gathering-task-browse-inspector {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .manager-gathering-task-browse-hero {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
  }

  .manager-gathering-task-browse-verbs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--fab-space-2);
  }

  .manager-gathering-task-browse-facts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--fab-space-2);
  }
</style>
