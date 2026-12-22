<!--
  A View Lab specimen, not a Fabricate surface. It mounts a divided `LogList` and a compact
  `Pagination` at its `edge` through the page-session seam `game.fabricate.api.ui` binds, as a
  companion's History draws them: one frame of the companion's own, a 1px `--fab-border` edge at
  radius 9 on `--fab-bg-1`, holding the list and, under it, the pager closing the frame at its
  full width. The list holds five ended pieces of work: a completion with a reward, a failure
  with its reason, a hidden group project with a struck reward, a long-named completion and a
  given-up job, each with its Hide or Show action. Every word is a companion's final text, so
  none is localized. `tests/view-lab/mount.js` mounts it for `?specimen=published-log-list-divided`.

  The frame fills the window's width less a 16px inset; a case addresses it by
  `data-lab-log-list-divided` and each target by `data-lab-log-list-divided-target`.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const HIDE = { id: 'hide', label: 'Hide entry', icon: 'fa-eye-slash', role: 'ghost' };
  const SHOW = { id: 'hide', label: 'Show entry', icon: 'fa-eye', role: 'ghost' };

  const LIST = Object.freeze({
    ariaLabel: 'Ended work',
    idStem: 'lab-history',
    layout: 'divided',
    rowActions: [HIDE],
    entries: [
      {
        key: 'order',
        text: 'The Apothecary’s Standing Order',
        sub: 'Sela Marrow',
        when: 'Day 12',
        icon: 'fa-circle-check',
        ink: 'success',
        chips: [{ label: '60 gp', icon: 'fa-coins', tone: 'positive' }],
      },
      {
        key: 'forge',
        text: 'Charcoal for the Forge',
        sub: 'Odo Fenwick',
        when: 'Day 8',
        icon: 'fa-circle-xmark',
        ink: 'danger',
        tone: 'danger',
        outcome: { icon: 'fa-circle-xmark', label: 'Failed', tone: 'danger' },
        details: [{ label: 'Reason', text: 'The ink ran before the last folio was dry.' }],
      },
      {
        key: 'tavern',
        text: 'Rebuild the Tavern',
        sub: 'Sela Marrow, Odo Fenwick',
        when: 'Day 11',
        icon: 'fa-circle-check',
        ink: 'success',
        hidden: true,
        tag: { label: 'Group', tone: 'info' },
        chips: [
          { label: 'Raven feather × 2', icon: 'fa-feather', tone: 'positive' },
          { label: 'Raven ink', struck: true, struckLabel: 'declined' },
        ],
        actions: [SHOW],
      },
      {
        key: 'herbs',
        text: 'Tend the Herb Garden beside the Lantern Company’s winter quarters',
        sub: 'Wren of the Long Road',
        when: 'Day 6',
        icon: 'fa-circle-check',
        ink: 'success',
        chips: [{ label: 'Medicinal herbs × 6', icon: 'fa-leaf', tone: 'positive' }],
      },
      {
        key: 'well',
        text: 'Clear the Old Well',
        sub: 'Akra',
        when: 'Day 5',
        icon: 'fa-person-walking-arrow-right',
        ink: 'neutral',
        outcome: { icon: 'fa-person-walking-arrow-right', label: 'Given up', tone: 'neutral' },
      },
    ],
  });

  const PAGER = Object.freeze({
    totalCount: 9,
    pageSize: 5,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25],
    density: 'compact',
    edge: true,
    landmarks: 'nav',
    ariaLabel: 'Ended work',
    navLabel: 'Ended work pages',
    previousLabel: 'Previous page',
    nextLabel: 'Next page',
    perPageLabel: 'Per page',
    rangeTemplate: 'Showing {first}–{last} of {total}',
    pageTemplate: 'Page {page} of {total}',
    onPageChange: () => {},
    onPageSizeChange: () => {},
  });

  const targets = $state({ list: null, pager: null });

  for (const [key, name, props] of [
    ['list', 'LogList', LIST],
    ['pager', 'Pagination', PAGER],
  ]) {
    $effect(() => {
      const target = targets[key];
      if (!target) return undefined;
      const handle = publishedComponentSeam.publicApi.mount(name, { target, props });
      return () => handle.destroy();
    });
  }
</script>

<div class="lab-log-list-divided" data-lab-log-list-divided>
  <div bind:this={targets.list} data-lab-log-list-divided-target="list"></div>
  <div bind:this={targets.pager} data-lab-log-list-divided-target="pager"></div>
</div>

<style>
  .lab-log-list-divided {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    margin: var(--fab-space-4);
    overflow: hidden;
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-1);
  }
</style>
