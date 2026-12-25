<!-- Svelte 5 runes mode -->
<!--
  GatheringTaskCheckCard states a Simple task's gathering check in the task inspector, in the slot
  a d100 task's chance bar takes. A task that rolls draws the crafting check card under the
  "Gathering check" title: its DC or target, a count's successes needed, the skill, the formula
  resolved for the selected character, and a notice when a target or formula cannot be read. A
  task that does not roll draws one sentence that says so. Neither claims a chance.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import InfoStrip from '../../components/InfoStrip.svelte';
  import CraftingCheckCard from '../crafting/detail/CraftingCheckCard.svelte';

  let { check = null } = $props();

  const title = $derived(localize('FABRICATE.App.Gathering.Detail.CheckLabel'));
</script>

{#if check?.rolls === true}
  <div class="gathering-task-check-card" data-gathering-check-card="rolls">
    <CraftingCheckCard {check} {title} />
  </div>
{:else if check}
  <InfoStrip
    class="gathering-task-check-card"
    label={title}
    note={localize('FABRICATE.App.Gathering.Detail.CheckOff')}
    data-gathering-check-card="no-roll"
  />
{/if}
