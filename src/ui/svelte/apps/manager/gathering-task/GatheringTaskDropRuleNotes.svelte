<!--
  What a d100 task's Drops tab says before its rules (`dropRuleNotes`): one intro for the system's
  Rewards rule, and a well naming the three rules that decide what a hit gives as each reads now.
-->
<script>
  import Well from '../../../components/Well.svelte';
  import { dropRuleNotes } from './gatheringDropRuleNotes.js';

  let { text, rewardRules = null } = $props();

  const described = $derived(dropRuleNotes(rewardRules, text));
</script>

<section
  class="manager-task-drop-rule-notes"
  aria-label={text(
    'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes.Label',
    'How drop rules are read'
  )}
  data-gathering-task-drop-notes
>
  <p class="manager-task-drop-rule-intro" data-gathering-task-drop-intro>{described.intro}</p>
  <Well>
    <ul class="manager-task-drop-rule-list">
      {#each described.notes as note (note.id)}
        <li data-gathering-task-drop-note={note.id}>
          <i class={note.icon} aria-hidden="true"></i>
          <span><b>{note.label}.</b> {note.effective}</span>
        </li>
      {/each}
    </ul>
  </Well>
</section>

<style>
  .manager-task-drop-rule-notes {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-task-drop-rule-intro {
    margin: 0;
    color: var(--fab-text-muted);
  }

  .manager-task-drop-rule-list {
    display: grid;
    gap: var(--fab-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .manager-task-drop-rule-list > li {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
  }

  .manager-task-drop-rule-list > li > i {
    flex: 0 0 auto;
    width: 1em;
    color: var(--fab-text-muted);
  }
</style>
