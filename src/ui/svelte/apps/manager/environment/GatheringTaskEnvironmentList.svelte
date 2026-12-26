<!-- ratchet-exempt(design-system): a composition of the ListRow, Chip and EmptyState members and the composition pill, shared by the task inspector and the player preview rather than offered as a vocabulary member -->
<!-- Svelte 5 runes mode -->
<!--
  A gathering task's environments under a kicker: each row names the place, shows its composition
  state and whether it waits on conditions; an empty list draws `emptyHint`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `heading` | localized string | required | The kicker, which names the section. |
  | `entries` | `taskEnvironmentEntries` entries | `[]` | `{ environment, state, waiting }` each. |
  | `emptyHint` | localized string | required | The line drawn when no environment is listed. |
  | `environmentImage` / `environmentName` | functions | required | The route model's environment readers. |
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import CompositionStatePill from './CompositionStatePill.svelte';

  let { heading, entries = [], emptyHint, environmentImage, environmentName } = $props();

  const headingId = $props.id();
</script>

<section
  class="fab-stack"
  data-gap="1"
  aria-labelledby={`${headingId}-environments`}
  data-gathering-task-environments
>
  <div id={`${headingId}-environments`}>
    <Kicker as="h3">{heading}</Kicker>
  </div>
  {#each entries as entry (entry.environment.id)}
    <ListRow
      name={environmentName(entry.environment)}
      art={environmentImage(entry.environment)}
      icon="fas fa-mountain-sun"
      data-gathering-task-environment={entry.environment.id}
      data-gathering-task-environment-state={entry.state}
    >
      {#snippet trailing()}
        <CompositionStatePill state={entry.state} brief />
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
    <EmptyState inline hint={emptyHint} data-gathering-task-environments-empty="" />
  {/each}
</section>
