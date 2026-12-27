<!-- Svelte 5 runes mode -->
<!--
  GatheringTaskCheckCard states a Simple, Routed or Progressive task's gathering check in the task
  inspector, in the slot a d100 task's chance bar takes. A task that rolls draws the crafting check
  card under the "Gathering check" title and no badge, since every such check rolls: what the
  projection sends of its DC, target or successes needed, the skill, and the formula resolved
  for the selected character. A target or formula that cannot be read draws no notice here: the
  inspector's "Can't attempt" strip states it. A task that does not roll draws one sentence that
  says so. Neither claims a chance.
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
    <CraftingCheckCard {check} {title} badge={false} notices={false} />
  </div>
{:else if check}
  <InfoStrip
    class="gathering-task-check-card"
    label={title}
    note={localize('FABRICATE.App.Gathering.Detail.CheckOff')}
    data-gathering-check-card="no-roll"
  />
{/if}
