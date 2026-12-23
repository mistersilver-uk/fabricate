<!--
  A View Lab specimen, not a Fabricate surface. It mounts four `DataTable`s through the page-session
  seam `game.fabricate.api.ui` binds, as a companion does, each in a box 600px wide and 380px tall:
  a filled Characters table of three rows whose heading is hidden and whose pager persists; the
  same table over forty rows, one selected and some toned, scrolled halfway down; an unfilled
  table whose Underway text cells carry a chip beside their figure; and a filled table with no
  row, whose empty state's action draws a glyph.
  Every word is a companion's final text, so none is localized.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-data-table-fill` only.

  The ground is a 1236px two-by-two grid on `--fab-bg-1`; a case addresses it by
  `data-lab-data-table-fill` and a box by its `data-lab-data-table-fill-box`.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const LIMIT = Object.freeze({ text: 'At limit', tone: 'warning', icon: 'fas fa-gauge-high' });
  const NAMES = Object.freeze(['Akra', 'Brannoc', 'Sela', 'Tomas', 'Wren', 'Idrin', 'Quill']);
  const COLUMNS = Object.freeze([
    { key: 'who', label: 'Character', cell: 'identity', rowHeader: true, minWidth: '200px' },
    { key: 'underway', label: 'Underway' },
    { key: 'awaiting', label: 'Awaiting action', cell: 'chip' },
  ]);
  const rowsOf = (length) =>
    Array.from({ length }, (_, index) => ({
      id: `c${index}`,
      who: {
        label: `${NAMES[index % NAMES.length]} ${index + 1}`,
        sub: index % 3 === 2 ? 'No party' : 'The Ashen Company',
      },
      underway: index % 4 === 3 ? { text: '3', chip: LIMIT } : String(index % 4),
      awaiting: index % 2 ? { text: 'Reported done', tone: 'info' } : '',
      ...(index % 7 === 4 && { tone: index % 14 === 4 ? 'info' : 'danger' }),
    }));
  const filled = (rows, extra = {}) => ({
    columns: COLUMNS,
    rows,
    rowKey: 'id',
    heading: 'Characters',
    count: rows.length,
    headingHidden: true,
    fill: true,
    perPage: 50,
    perPageOptions: [10, 25, 50],
    pagerPersistent: true,
    ...extra,
  });
  const TABLES = Object.freeze({
    few: filled(rowsOf(3)),
    many: filled(rowsOf(40), { selectedKey: 'c19' }),
    chip: {
      columns: COLUMNS,
      rows: rowsOf(4),
      rowKey: 'id',
      heading: 'Characters',
      count: 4,
    },
    empty: filled([], {
      count: 0,
      empty: {
        icon: 'fas fa-users',
        title: 'No character matches',
        hint: 'Clear the search to see every character.',
        action: { label: 'Clear search', icon: 'fas fa-xmark' },
      },
      onEmptyAction() {},
    }),
  });
  const KEYS = Object.keys(TABLES);

  let targets = $state({});

  $effect(() => {
    if (KEYS.some((key) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = KEYS.map((key) =>
      mount('DataTable', {
        target: targets[key],
        props: { ...TABLES[key], idStem: `lab-fill-${key}`, onSelectRow() {} },
      })
    );
    // Halfway down the long table, once its rows are laid out.
    const frame = requestAnimationFrame(() => {
      const scroll = targets.many.querySelector('.fabricate-data-table-scroll');
      scroll.scrollTop = Math.round((scroll.scrollHeight - scroll.clientHeight) / 2);
      scroll.setAttribute('data-lab-scrolled', '');
    });
    return () => {
      cancelAnimationFrame(frame);
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-data-table-fill-ground" data-lab-data-table-fill>
  {#each KEYS as key (key)}
    <div
      class="published-data-table-fill-box"
      data-lab-data-table-fill-box={key}
      bind:this={targets[key]}
    ></div>
  {/each}
</div>

<style>
  .published-data-table-fill-ground {
    box-sizing: content-box;
    display: grid;
    grid-template-columns: 600px 600px;
    gap: var(--fab-space-3);
    width: 1212px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }

  .published-data-table-fill-box {
    display: flex;
    flex-direction: column;
    height: 380px;
  }
</style>
