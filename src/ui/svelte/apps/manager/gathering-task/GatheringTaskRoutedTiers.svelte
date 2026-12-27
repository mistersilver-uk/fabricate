<!-- Svelte 5 runes mode -->
<!--
  "What each outcome yields" under the Routed Results rail's player row: the tiers the player's
  inspector draws, read from the same projected row through the same mapper, each with its band,
  so the GM sees what a player sees. An outcome the engine refuses, shared by several sets or a
  success no set lists, reads "Needs setup." as the player's does, and one warning caption beneath
  names each such outcome, because the start refuses an attempt that lands on it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `row` | `playerPreviewTask`'s row \| null | required | Draws its `outcomes.tiers`; a row with none draws nothing. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import OutcomeLadder from '../../../components/OutcomeLadder.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { routedLadderTiers } from '../../gathering/gatheringRoutedLadder.js';

  let { row } = $props();

  const tiers = $derived(routedLadderTiers(row?.outcomes?.tiers, localize));
  const refused = $derived(tiers.filter((tier) => tier.refused).map((tier) => tier.name));
</script>

{#if tiers.length > 0}
  <div class="fab-stack" data-gap="1" data-gathering-task-rail-tiers>
    <Kicker as="p"
      >{localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OutcomesHeading',
        'What each outcome yields'
      )}</Kicker
    >
    <OutcomeLadder
      {tiers}
      emptyTierText={localize('FABRICATE.App.Gathering.Detail.OutcomeEmpty')}
      successLabel={localize('FABRICATE.Check.Evidence.Success')}
      failureLabel={localize('FABRICATE.Check.Evidence.Failure')}
    />
    {#if refused.length > 0}
      <Caption
        tone="warning"
        icon="fas fa-triangle-exclamation"
        text={localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OutcomesRefused',
          '{names}: each needs one result set of its own in Results, or an attempt that lands there is refused.',
          { names: refused.join(', ') }
        )}
        data-gathering-task-rail-tiers-refused=""
      />
    {/if}
  </div>
{/if}
