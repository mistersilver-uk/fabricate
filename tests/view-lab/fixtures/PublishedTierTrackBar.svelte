<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `TierTrack` in its `bar`
  layout through the page-session seam `game.fabricate.api.ui` binds, as a companion does: into an
  element it owns, once that element is attached, and destroyed in the same effect's teardown.
  Every word is a companion's final text, so none is localized. `tests/view-lab/mount.js` mounts it
  for `?specimen=published-tier-track-bar` only, and the `--fab-bg-2` ground names the frame's
  contrast.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const PROPS = Object.freeze({
    layout: 'bar',
    currentIndex: 1,
    progress: 40,
    ariaLabel: 'Standing with the Frontier Wardens',
    currentLabel: 'You are here',
    reachedLabel: 'Reached',
    aheadLabel: 'Ahead',
    hint: '7 more to Sworn friend',
    tiers: [
      { name: 'Stranger', figure: '0' },
      { name: 'Ally', figure: '+5' },
      { name: 'Sworn friend', figure: '+12' },
      { name: 'Champion', figure: '+20' },
    ],
  });

  let target = $state(null);

  $effect(() => {
    if (!target) return undefined;
    const handle = publishedComponentSeam.publicApi.mount('TierTrack', { target, props: PROPS });
    return () => handle.destroy();
  });
</script>

<div class="published-tier-track-ground">
  <div bind:this={target}></div>
</div>

<style>
  .published-tier-track-ground {
    box-sizing: border-box;
    width: 320px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-2);
  }
</style>
