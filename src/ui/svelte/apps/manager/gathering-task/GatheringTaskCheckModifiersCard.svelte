<!--
  The gathering task's own check-modifier pick under the gathering check's `bySubject` rule: which
  of the system's check modifiers apply to this task's rolled check. The caller draws it only where
  the mode rolls one; the Checks screen carries the dormancy notice. A cleared pick writes
  `checkModifierIds: undefined`, so the task inherits the system's defaults again.
-->
<script>
  import SubjectModifierPicker from '../SubjectModifierPicker.svelte';
  import GatheringTaskCard from './GatheringTaskCard.svelte';

  let {
    text,
    task,
    options = [],
    maxPicks = null,
    inheritedIds = [],
    onUpdateTask = () => {},
  } = $props();
</script>

<GatheringTaskCard
  class="manager-task-dc-card"
  title={text(
    'FABRICATE.Admin.Manager.Checks.Crafting.ModifierCatalogueHeading',
    'Check modifiers'
  )}
  hint={text(
    'FABRICATE.Admin.Manager.Gathering.TaskCheckModifierHint',
    'Which of the system’s check modifiers apply to this task’s rolled gathering check. These are not the character modifiers on drop rows, which shift a drop’s percentage chance.'
  )}
  data-gathering-task-check-modifiers
>
  <SubjectModifierPicker
    {options}
    selectedIds={Array.isArray(task?.checkModifierIds) ? task.checkModifierIds : null}
    {maxPicks}
    {inheritedIds}
    subject="task"
    testId="gathering-check-modifier"
    onChange={(next) =>
      onUpdateTask(
        Array.isArray(next) ? { checkModifierIds: next } : { checkModifierIds: undefined }
      )}
  />
</GatheringTaskCard>
