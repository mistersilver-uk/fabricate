<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `PageHeader` through the
  page-session seam `game.fabricate.api.ui` binds, as a companion heads a detail pane: a kicker, a
  title at the published default level 2, a subtitle, and its actions slot holding a published
  primary button. Under it, a published card titled at level 3 stands where the detail's body
  would. Every word is a companion's final text.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-page-header` only.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  let header = $state(null);
  let card = $state(null);

  $effect(() => {
    if (!header || !card) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handle = mount('PageHeader', {
      target: header,
      props: {
        kicker: 'Work for others',
        title: 'Guild examination',
        subtitle: 'Three stages at the assay office, each a day’s work.',
        actions: true,
      },
    });
    const action = header.ownerDocument.createElement('span');
    handle.slot('actions').append(action);
    const inner = [
      mount('Button', {
        target: action,
        props: { children: 'Start', role: 'primary', icon: 'fas fa-play', onclick: () => {} },
      }),
      mount('InspectorCard', { target: card, props: { title: 'Stages', headingLevel: 3 } }),
    ];
    return () => {
      for (const mounted of inner) mounted.destroy();
      handle.destroy();
    };
  });
</script>

<div class="published-page-header-ground" data-lab-page-header>
  <div bind:this={header}></div>
  <div bind:this={card}></div>
</div>

<style>
  .published-page-header-ground {
    box-sizing: border-box;
    display: grid;
    gap: var(--fab-space-3);
    width: 100%;
    max-width: 640px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }
</style>
