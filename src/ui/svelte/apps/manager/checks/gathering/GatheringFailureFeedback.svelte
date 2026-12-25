<!-- Svelte 5 runes mode -->
<!--
  The gathering On failure tab's cross-reference to the previewed task's failure feedback, which
  is authored on the task itself. Gathering has no `consumption` block, so this is the tab's only
  card after the failure-result policy.

  Props: `task` (the rail's previewed gathering task, or null), `onOpenTask(taskId)`.
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let { task = null, onOpenTask = () => {} } = $props();

  const MODES = {
    macro: 'FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeMacro',
    text: 'FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeText',
  };
</script>

<InspectorCard data-gathering-failure-outcome="">
  <h3 class="manager-checks-card-title">
    {localizeOr('FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeTitle')}
  </h3>
  <p class="manager-muted">
    {localizeOr('FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeLead')}
  </p>
  {#if task}
    <p class="manager-muted" data-gathering-failure-outcome-value>
      <strong>{task.name}</strong> ·
      {localizeOr(
        MODES[task.failureOutcome?.mode] ??
          'FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeNone'
      )}
    </p>
  {:else}
    <p class="manager-muted" data-gathering-failure-outcome-empty>
      {localizeOr('FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeNoRecord')}
    </p>
  {/if}
  <Button
    data-gathering-failure-outcome-link
    disabled={!task}
    onclick={() => onOpenTask(task?.id || '')}
  >
    <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>
    <span>{localizeOr('FABRICATE.Admin.Manager.Checks.FailureResults.FailureOutcomeOpen')}</span>
  </Button>
</InspectorCard>
