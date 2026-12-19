<!--
  A View Lab specimen, not a Fabricate surface. It mounts a `DataTable` and a `SetPicker` through
  the page-session seam `game.fabricate.api.ui` binds, as a companion does: the table holds its
  selected row, and the picker its membership, each passed back through `update`.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-data-tables` only.

  The ground is a 640px column on `--fab-bg-1`: a table of three claims whose columns are a row
  header, a chip, a figure and the row's actions, the second row selected and the third toned
  danger, each row's actions a 28px icon button, a 28px worded button and an unavailable 28px icon
  button; then a picker holding five members, three tokens and the count of the rest. A case
  addresses the ground by `data-lab-data-tables-ground` and a target by its `data-lab-data-table`
  key.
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
    if (!targets.table || !targets.picker) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = [mountTable(mount, targets.table), mountPicker(mount, targets.picker)];
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-data-tables-ground" data-lab-data-tables-ground>
  <div data-lab-data-table="table" bind:this={targets.table}></div>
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
