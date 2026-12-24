<!--
  The gathering task editor's Overview tab: the task's identity and its resource node. The mode is
  its system's, so no task chooses one here. A task a mode conversion switched off is told why
  above its identity, and its switch stays unavailable until `switchOff` reads ready. Every write
  goes through `onUpdateTask(patch)`.
-->
<script>
  import ArtPicker from '../../../components/ArtPicker.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Field from '../../../components/Field.svelte';
  import Select from '../../../components/Select.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../../gatheringImageDefaults.js';
  import { defaultEnvironmentOptions } from '../gatheringTaskSelectOptions.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import GatheringTaskNodesCard from './GatheringTaskNodesCard.svelte';
  import { switchOffCallout, switchOffSwitchHint } from './gatheringSwitchOffCopy.js';

  let {
    text,
    task,
    switchOff = null,
    nodesEnabled = false,
    environmentOptions = [],
    onPickImagePath = null,
    onUpdateTask = () => {},
  } = $props();

  // The caption ids the name input and the default-environment picker are named by.
  const instanceId = $props.id();
  const captionIds = {
    name: `${instanceId}-name`,
    defaultEnvironment: `${instanceId}-default-environment`,
    defaultEnvironmentHint: `${instanceId}-default-environment-hint`,
    switchHint: `${instanceId}-switch-hint`,
  };
  // Readiness exists only for a marked task in a system that stores its mode, so any other task,
  // a marked one with no stored mode included, draws nothing new.
  const marker = $derived(switchOff?.marker ?? null);
  const waiting = $derived(Boolean(marker) && switchOff.ready !== true);
  const environmentSelectOptions = $derived(
    defaultEnvironmentOptions(environmentOptions || [], text)
  );

  function taskImage() {
    return task?.img || DEFAULT_GATHERING_TASK_IMG;
  }

  async function chooseTaskImage() {
    if (typeof onPickImagePath !== 'function') return;
    const value = await onPickImagePath(task?.img || '');
    if (value) onUpdateTask({ img: value });
  }

  function setDefaultEnvironment(value) {
    const id = String(value ?? '').trim();
    onUpdateTask({ defaultEnvironmentId: id || null });
  }
</script>

{#if marker}
  <Callout
    tone="warning"
    icon="fas fa-flag"
    text={switchOffCallout({
      taskName: task.name,
      systemName: switchOff.systemName,
      mode: switchOff.mode,
      marker,
      ready: !waiting,
    })}
    data-gathering-task-switched-off-callout={marker.reason}
  />
{/if}

<GatheringTaskCard
  class="manager-task-core-card"
  title={text('FABRICATE.Admin.Manager.Environment.Tasks.TaskIdentity', 'Task Identity')}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.TaskIdentityHint',
    'Name the task, give it a description, choose an image, and toggle whether it is enabled.'
  )}
  data-gathering-task-core-editor=""
>
  <div class="manager-task-core-grid">
    <div class="manager-task-media-column">
      <ArtPicker
        class="manager-task-art"
        art={taskImage()}
        ariaLabel={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.ChooseImage',
          'Choose task image'
        )}
        onPick={chooseTaskImage}
        disabled={typeof onPickImagePath !== 'function'}
      />

      <div class="manager-task-core-status">
        <StatusToggle
          on={task.enabled !== false}
          label={task.enabled === false
            ? text('FABRICATE.Admin.Manager.StatusOff', 'Off')
            : text('FABRICATE.Admin.Manager.StatusOn', 'On')}
          ariaLabel={text(
            'FABRICATE.Admin.Manager.Environment.Tasks.ToggleNamed',
            'Toggle {name}'
          ).replace(
            '{name}',
            task.name ||
              text(
                'FABRICATE.Admin.Manager.Environment.Tasks.UnnamedTask',
                'Unnamed gathering task'
              )
          )}
          data-gathering-task-field="enabled"
          unavailable={waiting}
          aria-describedby={marker ? captionIds.switchHint : undefined}
          data-validation-target={marker ? 'gathering-task-enabled' : undefined}
          onclick={() => onUpdateTask({ enabled: task.enabled === false })}
        />
        <p class="manager-muted" id={marker ? captionIds.switchHint : undefined}>
          {marker
            ? switchOffSwitchHint(!waiting)
            : task.enabled === false
              ? text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.DisabledHint',
                  'Players cannot attempt this task while it is disabled.'
                )
              : text(
                  'FABRICATE.Admin.Manager.Environment.Tasks.EnabledHint',
                  'This task is available when its gates match.'
                )}
        </p>
      </div>
    </div>

    <div class="manager-task-identity-fields">
      <Field as="label">
        <span id={captionIds.name}
          >{text('FABRICATE.Admin.Manager.Environment.Tasks.Name', 'Name')}</span
        >
        <input
          aria-labelledby={captionIds.name}
          data-gathering-task-field="name"
          data-validation-target="gathering-task-name"
          value={task.name || ''}
          oninput={(event) => onUpdateTask({ name: event.currentTarget.value })}
        />
      </Field>
      <Field as="label">
        <span>{text('FABRICATE.Admin.Manager.Environment.Tasks.Description', 'Description')}</span>
        <textarea
          data-gathering-task-field="description"
          value={task.description || ''}
          oninput={(event) => onUpdateTask({ description: event.currentTarget.value })}></textarea>
      </Field>
      <!-- A `<div>`, not a `<label>`: `Select.svelte`'s host invariant. -->
      <Field as="div">
        <span id={captionIds.defaultEnvironment}
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.DefaultEnvironment',
            'Default environment (canvas drop)'
          )}</span
        >
        <Select
          class="manager-task-field-select"
          value={task.defaultEnvironmentId || ''}
          options={environmentSelectOptions}
          showTick={false}
          ariaLabelledBy={captionIds.defaultEnvironment}
          ariaDescribedBy={captionIds.defaultEnvironmentHint}
          triggerProps={{ 'data-gathering-task-field': 'defaultEnvironmentId' }}
          onChange={(next) => setDefaultEnvironment(next)}
        />
        <span id={captionIds.defaultEnvironmentHint} class="manager-muted"
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.DefaultEnvironmentHint',
            'Used when a dropped node is not inside a tagged scene region. Hold Alt while dropping to always pick manually.'
          )}</span
        >
      </Field>
    </div>
  </div>
</GatheringTaskCard>

<GatheringTaskNodesCard {text} {task} {nodesEnabled} {onPickImagePath} {onUpdateTask} />
