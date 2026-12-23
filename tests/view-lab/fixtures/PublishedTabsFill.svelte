<!--
  A View Lab specimen, not a Fabricate surface. It mounts two `EditorTabs` strips through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does, each with `fill`: a wide
  strip of three tabs, two with a `count`, whose tabs share the column equally and read in full,
  and a narrow strip of three short tabs where one label, Group projects, which also carries a `count`,
  is wider than its share and truncates under a `title` while its count keeps its size. Each strip's `onSelect` passes the reached tab back as `activeTab` in its own `update`. Every word is a companion's final text, so none is localized.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-tabs-fill` only.

  The ground is one 480px column on `--fab-bg-1`; the wide strip's target is the column and the
  narrow strip's is 240px of it. A case addresses the ground by `data-lab-tabs-fill` and a strip's
  target by its `data-lab-tabs-fill-target` key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const WIDE = Object.freeze([
    { id: 'chars', label: 'Characters', count: 4 },
    { id: 'groups', label: 'Group projects', count: 2 },
    { id: 'history', label: 'History' },
  ]);
  const NARROW = Object.freeze([
    { id: 'party', label: 'Party' },
    { id: 'groups', label: 'Group projects', count: 3 },
    { id: 'log', label: 'Log' },
  ]);

  let targets = $state({});

  $effect(() => {
    if (!targets.wide || !targets.narrow) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const strip = (target, tabs, idStem, ariaLabel) => {
      let active = 'groups';
      const props = () => ({
        tabs,
        activeTab: active,
        ariaLabel,
        idStem,
        fill: true,
        onSelect: (id) => {
          active = id;
          handle.update(props());
        },
      });
      const handle = mount('EditorTabs', { target, props: props() });
      return handle;
    };
    const handles = [
      strip(targets.wide, WIDE, 'lab-fill-wide', 'Tracking sections'),
      strip(targets.narrow, NARROW, 'lab-fill-narrow', 'Narrow sections'),
    ];
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-tabs-fill-ground" data-lab-tabs-fill>
  <div data-lab-tabs-fill-target="wide" bind:this={targets.wide}></div>
  <div
    class="published-tabs-fill-narrow"
    data-lab-tabs-fill-target="narrow"
    bind:this={targets.narrow}
  ></div>
</div>

<style>
  .published-tabs-fill-ground {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
    width: 480px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }

  .published-tabs-fill-narrow {
    width: 240px;
  }
</style>
