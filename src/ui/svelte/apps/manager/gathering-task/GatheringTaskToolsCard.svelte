<!--
  The gathering task's Required tools card: `RecipeToolsSection`'s picker rows over the task's
  `toolIds` and `toolAlternatives`, each edit written through `onUpdateTask({ toolIds,
  toolAlternatives })`. A Tool two requirements name is called out. With an empty library the rows
  give way to the library's empty state, and any references the task still holds to a clear button.
  `toolsLibrary` is the system's Tools with their component's `componentName` and `componentImg`.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import RecipeToolsSection from '../recipe/RecipeToolsSection.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import {
    TASK_TOOLS_CLEAR_TARGET,
    namesTools,
    repeatedToolReferences,
  } from './taskToolReferences.js';

  let { text, task, toolsLibrary = [], onUpdateTask = () => {} } = $props();

  const library = $derived(Array.isArray(toolsLibrary) ? toolsLibrary : []);
  const toolIds = $derived(Array.isArray(task?.toolIds) ? task.toolIds : []);
  const toolAlternatives = $derived(
    Array.isArray(task?.toolAlternatives) ? task.toolAlternatives : []
  );
  const repeated = $derived(repeatedToolReferences(task).length > 0);
</script>

<GatheringTaskCard
  class="manager-task-required-tools-card"
  title={text('FABRICATE.Admin.Manager.Environment.Tasks.RequiredToolsTitle', 'Required tools')}
  hint={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.RequiredToolsHint',
    'Every row must be satisfied. Turn a row into a choice with or… and any one of its tools will do.'
  )}
  data-gathering-task-required-tools=""
>
  {#if library.length === 0}
    <EmptyState
      compact
      icon="fas fa-screwdriver-wrench"
      title={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.RequiredToolsLibraryEmptyTitle',
        'No tools in this system’s library'
      )}
      hint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.RequiredToolsLibraryEmptyHint',
        'Open the Tools page from the left rail to add tools first.'
      )}
      data-gathering-task-required-tools-library-empty=""
    />
    {#if namesTools(task)}
      {#snippet clear()}
        <Button
          size="28"
          icon="fas fa-xmark"
          data-validation-target={TASK_TOOLS_CLEAR_TARGET}
          data-gathering-task-required-tools-clear=""
          onclick={() => onUpdateTask({ toolIds: [], toolAlternatives: [] })}
          >{text(
            'FABRICATE.Admin.Manager.Environment.Tasks.ClearRequiredTools',
            'Clear required tools'
          )}</Button
        >
      {/snippet}
      <Callout
        tone="warning"
        icon="fas fa-triangle-exclamation"
        text={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.StaleToolsTitle',
          'This task names tools that are no longer in this system'
        )}
        actions={clear}
        data-gathering-task-required-tools-stale=""
      />
    {/if}
  {:else}
    {#if repeated}
      <Callout
        tone="warning"
        icon="fas fa-triangle-exclamation"
        text={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Validation.ToolRepeatedDetail',
          'Two requirements name the same tool. An attempt uses and wears it once, so it meets both.'
        )}
        data-gathering-task-required-tools-repeated=""
      />
    {/if}
    <RecipeToolsSection
      {toolIds}
      {toolAlternatives}
      toolsLibrary={library}
      idPrefix="gathering-task-"
      addLabel={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AddRequiredTool',
        'Add required tool'
      )}
      emptyLabel={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.RequiredToolsEmpty',
        'No tools required.'
      )}
      anyOneOfHint={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AnyOneOfToolsHint',
        'the character needs any one of these'
      )}
      onChange={(patch) => onUpdateTask(patch)}
    />
  {/if}
</GatheringTaskCard>
