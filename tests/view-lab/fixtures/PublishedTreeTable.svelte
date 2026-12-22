<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `TreeTable` through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does: a downtime category tree
  with locked parents, a custom child, a switched-off child and a collapsed parent, its search
  slot holding a published search field and its actions slot a published button. Every word is a
  companion's final text.
  Each callback writes its change back through `update`, so a case can press, check and open.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-tree-table` only.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const FOLDER = 'fas fa-folder';
  const FOLDER_OPEN = 'fas fa-folder-open';
  const TAG = 'fas fa-tag';
  const child = (id, parentId, label, uses, extra = {}) => ({
    id,
    parentId,
    label,
    icon: TAG,
    locked: true,
    uses,
    ...extra,
  });
  const ROWS = Object.freeze([
    {
      id: 'work',
      label: 'Work for others',
      icon: FOLDER,
      iconOpen: FOLDER_OPEN,
      locked: true,
      uses: 0,
    },
    child('commission', 'work', 'Commission', 2),
    child('procurement', 'work', 'Procurement', 3),
    child('bounty', 'work', 'Bounty', 1),
    child('escort', 'work', 'Escort', 0, { muted: true, sub: 'Off' }),
    child('service', 'work', 'Service', 2),
    child('special', 'work', 'Special assignment', 1),
    {
      id: 'learning',
      label: 'Learning',
      icon: FOLDER,
      iconOpen: FOLDER_OPEN,
      locked: true,
      uses: 0,
    },
    child('training', 'learning', 'Training', 1),
    child('research', 'learning', 'Research', 1),
    child('exam', 'learning', 'Guild examination', 1, { locked: false }),
    { id: 'making', label: 'Making', icon: FOLDER, iconOpen: FOLDER_OPEN, locked: true, uses: 0 },
    child('forging', 'making', 'Forging', 3),
    child('brewing', 'making', 'Brewing', 2),
    { id: 'travel', label: 'Travel', icon: TAG, locked: true, uses: 4 },
  ]);
  const COLUMNS = Object.freeze([
    { key: 'label', label: 'Category', rowHeader: true },
    {
      key: 'uses',
      label: 'Activities',
      cell: 'figure',
      cellLabel: { one: '{count} activity', other: '{count} activities' },
    },
  ]);

  const lab = {
    expandedIds: ['work', 'learning'],
    checkedIds: ROWS.filter((row) => row.id !== 'escort').map((row) => row.id),
    selectedKey: 'work',
  };
  let target = $state(null);

  function propsOf(handle) {
    const write = (change) => {
      Object.assign(lab, change);
      handle.current?.update(propsOf(handle));
    };
    return {
      rows: ROWS,
      columns: COLUMNS,
      ariaLabel: 'Categories',
      count: '17 categories · 16 can be chosen',
      checkable: true,
      checkLabel: 'Can be chosen',
      lockedLabel: 'Built in',
      childCountTemplate: { one: '{count} child', other: '{count} children' },
      idStem: 'lab-categories',
      search: true,
      actions: true,
      expandedIds: [...lab.expandedIds],
      checkedIds: [...lab.checkedIds],
      selectedKey: lab.selectedKey,
      onToggle: (id, expanded) =>
        write({
          expandedIds: expanded
            ? [...lab.expandedIds, id]
            : lab.expandedIds.filter((open) => open !== id),
        }),
      onCheck: (id, checked) =>
        write({
          checkedIds: checked ? [...lab.checkedIds, id] : lab.checkedIds.filter((on) => on !== id),
        }),
      onSelectRow: (id) => write({ selectedKey: id }),
    };
  }

  $effect(() => {
    if (!target) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handle = { current: null };
    handle.current = mount('TreeTable', { target, props: propsOf(handle) });
    const into = (key) => {
      const host = handle.current.slot(key);
      const element = host.ownerDocument.createElement('span');
      // The slot's host draws no box, so this element is the line's flex item: the search one
      // grows to fill the line and stretches its field across it.
      element.style.display = 'grid';
      if (key === 'search') element.style.flex = '1 1 auto';
      host.append(element);
      return element;
    };
    const inner = [
      mount('SearchField', {
        target: into('search'),
        props: { ariaLabel: 'Search categories', placeholder: 'Search categories' },
      }),
      mount('Button', {
        target: into('actions'),
        props: {
          children: 'New category',
          role: 'primary',
          icon: 'fas fa-plus',
          size: '30',
          onclick: () => {},
        },
      }),
    ];
    return () => {
      for (const mounted of inner) mounted.destroy();
      handle.current.destroy();
    };
  });
</script>

<div class="published-tree-table-ground" data-lab-tree-table>
  <div bind:this={target}></div>
</div>

<style>
  .published-tree-table-ground {
    box-sizing: border-box;
    width: 100%;
    max-width: 760px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }
</style>
