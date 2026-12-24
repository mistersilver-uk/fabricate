<!-- Svelte 5 runes mode -->
<!--
  Gathering settings' system snapshot rail: the readiness headline (`GatheringSnapshotHeadline`,
  which the Readiness tab also places) and four counts, the current world state as fact rows, and
  the attention list, drawn from `gatheringSystemSnapshot`. The world
  clock and the stamina pools are read again whenever world time moves or a stamina pool is
  written; the rail subscribes once, on mount, and lets go on unmount. Nothing here is announced,
  so it is not a live region.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `source` | the route model's `systemSnapshot` | `null` | The model's input, with `readClock()` and `readStaminaPools()` for the world, and `settings`, the open settings tab, which the headline's copy and Show findings follow. |
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import FactList from '../../../components/FactList.svelte';
  import FactRow from '../../../components/FactRow.svelte';
  import Rail from '../../../components/Rail.svelte';
  import StatBox from '../../../components/StatBox.svelte';
  import {
    subscribeGatheringStaminaChange,
    subscribeWorldTime,
  } from '../../../util/foundryHooks.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import GatheringSnapshotHeadline from './GatheringSnapshotHeadline.svelte';
  import { gatheringSystemSnapshot } from './gatheringSystemSnapshot.js';

  let { source = null } = $props();

  // Bumped by the world's hooks. The subscriptions read nothing reactive, so they run once.
  let worldMoved = $state(0);
  $effect(() => {
    const moved = () => {
      worldMoved += 1;
    };
    const stops = [subscribeWorldTime(moved), subscribeGatheringStaminaChange(moved)];
    return () => {
      for (const stop of stops) stop();
    };
  });

  const read = (thunk, fallback) => {
    try {
      return thunk?.() ?? fallback;
    } catch {
      return fallback;
    }
  };
  const clock = $derived.by(() => {
    void worldMoved;
    return read(source?.readClock, null);
  });
  const staminaPools = $derived.by(() => {
    void worldMoved;
    return read(source?.readStaminaPools, []);
  });

  const snapshot = $derived(
    gatheringSystemSnapshot({
      ...source,
      clock,
      staminaPools,
      onReadiness: source?.settings?.tab === 'readiness',
      text: localizeOr,
    })
  );
</script>

<div class="manager-gathering-snapshot" data-gathering-snapshot>
  <Rail label={localizeOr('FABRICATE.Admin.Manager.GatheringSnapshot.Label', 'System snapshot')}>
    <GatheringSnapshotHeadline
      headline={snapshot.headline}
      onShowFindings={source?.settings?.showFindings ?? null}
    />
    <div class="manager-gathering-snapshot-counts">
      {#each snapshot.counts as count (count.id)}
        <StatBox value={count.value} label={count.label} data-gathering-snapshot-count={count.id} />
      {/each}
    </div>
  </Rail>
  <Rail
    label={localizeOr(
      'FABRICATE.Admin.Manager.GatheringSnapshot.WorldLabel',
      'Current world state'
    )}
  >
    <FactList data-gathering-snapshot-world>
      {#each snapshot.world as fact (fact.id)}
        <FactRow
          icon={fact.icon}
          label={fact.label}
          value={fact.value}
          data-gathering-snapshot-fact={fact.id}
        />
      {/each}
    </FactList>
  </Rail>
  <Rail label={localizeOr('FABRICATE.Admin.Manager.GatheringSnapshot.AttentionLabel', 'Attention')}>
    <Callout
      icon={null}
      items={snapshot.attention.map(({ icon, text }) => ({ icon, text }))}
      data-gathering-snapshot-attention
    />
  </Rail>
</div>

<style>
  .manager-gathering-snapshot {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
    min-width: 0;
  }

  .manager-gathering-snapshot-counts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--fab-space-2);
  }
</style>
