<!--
  A View Lab specimen, not a Fabricate surface. It mounts one `DataTable` six times through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does: a selectable Characters
  table whose row header is an `identity` cell with a 240px floor (a portrait, a record glyph, art
  that fails to load and falls back to the initials, and a danger-toned row with a long name and a
  long second line), whose later columns state `hideBelow` 1024, 900, 640 and 480, and whose last,
  a chip column with a 160px floor, states none.
  Each copy sits in a column of its own width, 1060, 960, 760, 600, 440 and 360px, so each draws
  one rung fewer than the copy above it, and the 360px copy, under its two floors, scrolls sideways.
  Every word is a companion's final text, so none is localized.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-data-table-identity` only.

  The ground is a 1760px row on `--fab-bg-1` whose copies wrap into three rows, 1060, then 960 and
  760, then 600, 440 and 360px; a case addresses it by `data-lab-data-table-identity` and a copy by
  its `data-lab-data-table-identity-width`.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const WIDTHS = Object.freeze([1060, 960, 760, 600, 440, 360]);
  const TABLE = Object.freeze({
    heading: 'Characters',
    rowKey: 'id',
    selectedKey: 'idrin',
    columns: [
      { key: 'who', label: 'Character', cell: 'identity', rowHeader: true, minWidth: '240px' },
      { key: 'party', label: 'Party', hideBelow: 1024 },
      { key: 'underway', label: 'Underway', cell: 'figure', hideBelow: 900 },
      { key: 'awaiting', label: 'Awaiting', hideBelow: 640 },
      { key: 'last', label: 'Last seen', hideBelow: 480 },
      { key: 'state', label: 'State', cell: 'chip', minWidth: '160px' },
    ],
    rows: [
      {
        id: 'wren',
        who: {
          label: 'Wren Ashdown',
          sub: 'Ashfall Company',
          art: 'icons/environment/wilderness/cave-entrance-mountain.webp',
        },
        party: 'Ashfall Company',
        underway: '2',
        awaiting: 'Choose a reward',
        last: 'Day 14',
        state: { text: 'Needs you', tone: 'warning' },
      },
      {
        id: 'idrin',
        who: { label: 'Idrin Vale', sub: 'No party', icon: 'fas fa-hat-wizard' },
        party: 'No party',
        underway: '1',
        awaiting: 'Nothing',
        last: 'Day 12',
        state: 'Underway',
      },
      {
        id: 'quill',
        who: { label: 'Quill', art: 'icons/fabricate-view-lab-missing-portrait.webp' },
        party: 'Ashfall Company',
        underway: '0',
        awaiting: 'Nothing',
        last: 'Day 9',
        state: { text: 'Idle', tone: 'neutral' },
      },
      {
        id: 'orrin',
        tone: 'danger',
        who: {
          label: 'Orrin Halloway of the Brindle Road Wardens, Keeper of Lanterns',
          sub: 'Lost on the road between Brindle and the Ashfall pass since day 9',
        },
        party: 'Brindle Road Wardens',
        underway: '0',
        awaiting: 'Send a search party',
        last: 'Day 9',
        state: { text: 'Missing', tone: 'danger' },
      },
    ],
  });

  let targets = $state({});

  $effect(() => {
    if (WIDTHS.some((width) => !targets[width])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = WIDTHS.map((width) => {
      let selected = TABLE.selectedKey;
      const props = () => ({
        ...TABLE,
        idStem: `lab-identity-${width}`,
        selectedKey: selected,
        onSelectRow: (row) => {
          selected = row.id;
          handle.update(props());
        },
      });
      const handle = mount('DataTable', { target: targets[width], props: props() });
      return handle;
    });
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-data-table-identity-ground" data-lab-data-table-identity>
  {#each WIDTHS as width (width)}
    <div
      data-lab-data-table-identity-width={width}
      style:width={`${width}px`}
      bind:this={targets[width]}
    ></div>
  {/each}
</div>

<style>
  .published-data-table-identity-ground {
    box-sizing: content-box;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--fab-space-3);
    width: 1760px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }
</style>
