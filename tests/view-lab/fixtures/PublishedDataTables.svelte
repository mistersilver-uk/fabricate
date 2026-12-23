<!--
  A View Lab specimen, not a Fabricate surface. It mounts a `DataTable` and a `SetPicker` through
  the page-session seam `game.fabricate.api.ui` binds, as a companion does: the table holds its
  selected row, and the picker its membership, each passed back through `update`.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-data-tables` only.

  The ground is a 640px column on `--fab-bg-1`: a table of three claims whose columns are a row
  header, a chip, a figure and the row's actions, the second row selected and the third toned
  danger, each row's actions a 28px icon button, a 28px worded button and an unavailable 28px icon
  button; then a Tracking table whose second column is a `progress` cell and third a `muted` Guild column, one row holding five
  bars, of which three are drawn, one tagged as group-held before its label, and the rest are the "+2 more" line, one holding a single bar and one with nothing underway;
  then a picker holding five members, three tokens and the count of the rest. A case addresses the
  ground by `data-lab-data-tables-ground` and a target by its `data-lab-data-table` key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const ACTIONS = Object.freeze([
    { id: 'release', label: 'Release claim', icon: 'fas fa-unlock', role: 'ghost' },
    { id: 'renew', label: 'Renew' },
    {
      id: 'transfer',
      label: 'Transfer claim',
      icon: 'fas fa-right-left',
      role: 'ghost',
      disabled: true,
      disabledReason: 'Only the holder can transfer a claim.',
    },
  ]);
  const TABLE = Object.freeze({
    heading: 'Claims',
    idStem: 'lab-claims',
    rowKey: 'id',
    columns: [
      { key: 'name', label: 'Claim', rowHeader: true },
      { key: 'standing', label: 'Standing', cell: 'chip' },
      { key: 'yield', label: 'Yield', cell: 'figure' },
      { key: 'actions', label: '', cell: 'actions' },
    ],
    rows: [
      {
        id: 'ashfall',
        name: 'Ashfall',
        standing: { text: 'Held', tone: 'positive' },
        yield: '1,240',
        actions: ACTIONS,
      },
      { id: 'brinemoor', name: 'Brinemoor', standing: 'Open', yield: '86', actions: ACTIONS },
      {
        id: 'cinderreach',
        name: 'Cinderreach',
        standing: { text: 'Lapsed', tone: 'neutral' },
        yield: '0',
        tone: 'danger',
        actions: ACTIONS,
      },
    ],
  });
  const TRACKING = Object.freeze({
    heading: 'Tracking',
    idStem: 'lab-tracking',
    rowKey: 'id',
    columns: [
      { key: 'name', label: 'Character', rowHeader: true },
      { key: 'work', label: 'Work', cell: 'progress' },
      { key: 'guild', label: 'Guild', muted: true },
    ],
    rows: [
      {
        id: 'wren',
        name: 'Wren',
        guild: { text: 'Ashfall Company', sub: 'Since the thaw' },
        work: {
          bars: [
            { label: 'Tend the Herb Garden', value: 0.25, tone: 'accent' },
            {
              label: 'Forge blades for the guild caravan',
              value: 0.5,
              tone: 'info',
              tag: { label: 'Group', title: 'Group activity', tone: 'info' },
            },
            { label: 'Map the valley', value: 1, tone: 'success' },
            { label: 'Mend the mill wheel', value: 0.1, tone: 'info' },
            { label: 'Brew winter ale', value: 0.7, tone: 'info' },
          ],
        },
      },
      {
        id: 'idrin',
        name: 'Idrin',
        guild: 'Brinemoor Watch',
        work: { bars: [{ label: 'Rest', value: 0.8, tone: 'info' }] },
      },
      { id: 'quill', name: 'Quill', work: { bars: [], empty: 'Nothing underway' } },
    ],
  });
  const OPTIONS = Object.freeze(
    ['Ashfall', 'Brinemoor', 'Cinderreach', 'Dunmarch', 'Emberfen', 'Frostwell'].map((label) => ({
      id: label.toLowerCase(),
      label,
    }))
  );

  let targets = $state({});

  /** Mounts the table into `target`, keeping its selected row and redrawing it through `update`. */
  function mountTable(mount, target) {
    let selectedKey = 'brinemoor';
    const props = () => ({
      ...TABLE,
      selectedKey,
      onSelectRow: (row) => {
        selectedKey = row.id;
        handle.update(props());
      },
      onCellAction() {},
    });
    const handle = mount('DataTable', { target, props: props() });
    return handle;
  }

  /** Mounts the progress table into `target`, with no state to hold. */
  function mountTracking(mount, target) {
    return mount('DataTable', { target, props: TRACKING });
  }

  /** Mounts the picker into `target`, keeping its membership and redrawing it through `update`. */
  function mountPicker(mount, target) {
    let value = ['ashfall', 'brinemoor', 'cinderreach', 'dunmarch', 'emberfen'];
    const props = () => ({
      value,
      options: OPTIONS,
      label: 'Holdings',
      addLabel: 'Add a holding',
      onChange: (next) => {
        value = next;
        handle.update(props());
      },
    });
    const handle = mount('SetPicker', { target, props: props() });
    return handle;
  }

  $effect(() => {
    if (!targets.table || !targets.tracking || !targets.picker) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = [
      mountTable(mount, targets.table),
      mountTracking(mount, targets.tracking),
      mountPicker(mount, targets.picker),
    ];
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-data-tables-ground" data-lab-data-tables-ground>
  <div data-lab-data-table="table" bind:this={targets.table}></div>
  <div data-lab-data-table="tracking" bind:this={targets.tracking}></div>
  <div data-lab-data-table="picker" bind:this={targets.picker}></div>
</div>

<style>
  .published-data-tables-ground {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    width: 640px;
    padding: var(--fab-space-2);
    background: var(--fab-bg-1);
  }
</style>
