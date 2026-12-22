<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `TreeTable` through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does: a downtime category tree
  with locked parents, a custom child, a switched-off child and a collapsed parent, its search
  slot holding a published search field that filters it and its actions slot a published button.
  Every word is a companion's final text. The custom rows move, after the built-ins of their level.
  Each callback writes its change back through `update`, so a case can press, check, open, search
  and move; a search that matches nothing draws the empty panel, whose action clears it.
  `?treeDrag=into|after|end|refused` holds one drag over its target, as a pointer would, so a frame
  can draw the drop marks and zones no case step can reach.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-tree-table` only.
-->
<script>
  import { tick } from 'svelte';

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
    { id: 'contracts', label: 'Guild contracts', icon: TAG, uses: 0 },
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

  /**
   * Each held drag: the row whose grip lifts, where it is held, `zone` a top-level zone or else a
   * row, and the share of that row's height the pointer is at.
   */
  const DRAGS = Object.freeze({
    into: { from: 'exam', over: 'making', at: 0.5 },
    after: { from: 'exam', over: 'special', at: 0.85 },
    end: { from: 'exam', zone: 'tail' },
    refused: { from: 'contracts', zone: 'top' },
  });

  const lab = {
    rows: ROWS,
    filtered: '',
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
      rows: lab.rows,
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
      reorderable: true,
      reparent: true,
      pinLocked: true,
      filtered: lab.filtered,
      onReorder: (id, parentId, index) => write({ rows: moved(id, parentId, index) }),
      empty: {
        icon: 'fas fa-magnifying-glass',
        title: 'No categories match',
        hint: 'Try fewer letters, or clear the search to see every category.',
        action: { label: 'Clear the search' },
      },
      onEmptyAction: () => {
        lab.filtered = '';
        handle.search?.update({ ...searchProps(handle), value: '' });
        write({});
      },
    };
  }

  /** The search field's props: each edit is the table's search. */
  const searchProps = (handle) => ({
    ariaLabel: 'Search categories',
    placeholder: 'Search categories',
    onValueChange: (filtered) => {
      lab.filtered = filtered;
      handle.current?.update(propsOf(handle));
    },
  });

  /** Lifts `from`'s grip and holds the drag over its target, as `?treeDrag` names it. */
  async function holdDrag(name) {
    const drag = DRAGS[name];
    if (!drag) return;
    const grid = target.querySelector('[role="treegrid"]');
    const row = (id) => grid.querySelector(`:scope > [data-tree-table-row="${id}"]`);
    const dataTransfer = new DataTransfer();
    const fire = (element, type, init = {}) =>
      element.dispatchEvent(
        new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, ...init })
      );
    fire(row(drag.from).querySelector('[data-tree-table-grip]'), 'dragstart');
    await tick();
    const over = drag.zone
      ? grid.querySelector(`[data-tree-table-drop="${drag.zone}"]`)
      : row(drag.over);
    const box = over.getBoundingClientRect();
    fire(over, 'dragover', {
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height * (drag.at ?? 0.5),
    });
  }

  /** The rows with `id` filed under `parentId` at `index` among the level's other unlocked rows. */
  function moved(id, parentId, index) {
    const row = { ...lab.rows.find((entry) => entry.id === id), parentId };
    const rest = lab.rows.filter((entry) => entry.id !== id);
    const level = rest.filter((entry) => (entry.parentId ?? '') === parentId && !entry.locked);
    const at = level[index] ? rest.indexOf(level[index]) : rest.length;
    return [...rest.slice(0, at), row, ...rest.slice(at)];
  }

  $effect(() => {
    if (!target) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handle = { current: null };
    handle.current = mount('TreeTable', { target, props: propsOf(handle) });
    const held = new URLSearchParams(globalThis.location.search).get('treeDrag');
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
    handle.search = mount('SearchField', { target: into('search'), props: searchProps(handle) });
    const inner = [
      handle.search,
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
    if (held) tick().then(() => holdDrag(held));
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
