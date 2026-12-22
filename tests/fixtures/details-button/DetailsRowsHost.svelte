<!-- Svelte 5 runes mode -->
<!--
  A test-only caller that draws each openable crafting row beside the same row with no entry: an
  output pill, an outcome-tier yield and a progressive stage in its sortable row, under a host that
  holds an entry only for the keys named `open`.
-->
<script>
  import { setItemDetailsHost } from '../../../src/ui/svelte/apps/crafting/itemDetailsContext.js';
  import AwardPill from '../../../src/ui/svelte/apps/crafting/detail/AwardPill.svelte';
  import ProgressiveStageRow from '../../../src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte';
  import OutcomeLadder from '../../../src/ui/svelte/components/OutcomeLadder.svelte';
  import SortableList from '../../../src/ui/svelte/components/SortableList.svelte';

  setItemDetailsHost({ has: (key) => key === 'open', open: () => {}, noCheck: false });

  const pill = (detailsKey) => ({ name: 'Horseshoe', img: null, qty: 2, detailsKey });
  const yieldOf = (id, openKey) => ({
    id,
    name: 'Iron Nodule',
    icon: 'fas fa-hammer',
    quantity: '×2',
    ...(openKey ? { openKey, openLabel: 'Iron Nodule, ×2. View details' } : {}),
    props: { 'data-yield-id': id },
  });
  const tiers = [
    {
      id: 'fine',
      name: 'Fine',
      band: '14–19',
      yields: [yieldOf('open', 'open'), yieldOf('plain')],
    },
  ];
  const stage = (id, detailsKey) => ({
    id,
    name: 'Rough cast',
    difficulty: 12,
    threshold: 4,
    detailsKey,
  });
  const stages = [stage('open', 'open'), stage('plain', '')];
</script>

<ul data-pills>
  <AwardPill item={pill('open')} />
  <AwardPill item={pill('')} />
</ul>
<OutcomeLadder {tiers} onYield={() => {}} />
<SortableList
  items={stages}
  itemLabel={(item) => item.name}
  alwaysOpen
  rowData={(item) => ({ 'data-stage-id': item.id })}
>
  {#snippet row(item)}<ProgressiveStageRow stage={item} />{/snippet}
</SortableList>
