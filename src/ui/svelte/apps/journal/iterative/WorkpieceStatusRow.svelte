<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the Kicker and Chip members, shared by the live workpiece and the recipe Preview rather than offered as a vocabulary member -->
<!-- The workpiece's active Workpiece Statuses (issue 3089, D-7): one info chip per status in library
     order, reading its stacks and the sessions it has left with its description as its title, or
     "None active". The chips come from `workpieceStatusChips`; a status carries no authored tint.
     The group is named by its `aria-label`, so the visible kicker is hidden from assistive
     technology rather than announced a second time. -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';

  const K = Object.freeze({
    kicker: 'FABRICATE.App.Journal.Iterative.Statuses.Kicker',
    label: 'FABRICATE.App.Journal.Iterative.Statuses.Label',
    none: 'FABRICATE.App.Journal.Iterative.Statuses.None',
  });

  let { statuses = [] } = $props();
</script>

<div
  class="workpiece-statuses"
  role="group"
  aria-label={localize(K.label)}
  data-iterative-statuses=""
  data-iterative-statuses-empty={statuses.length === 0 ? '' : undefined}
>
  <span aria-hidden="true"><Kicker as="span">{localize(K.kicker)}</Kicker></span>
  <span class="workpiece-statuses-chips">
    {#each statuses as chip (chip.statusId)}<Chip
        density="row"
        tone="info"
        icon="fas fa-hourglass-half"
        title={chip.title || undefined}
        ariaLabel={chip.ariaLabel}
        data-iterative-status-chip={chip.statusId}>{chip.text}</Chip
      >
    {:else}<Chip tone="subtle" emphasis="bare">{localize(K.none)}</Chip>{/each}
  </span>
</div>

<style>
  .workpiece-statuses {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .workpiece-statuses-chips {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }
</style>
