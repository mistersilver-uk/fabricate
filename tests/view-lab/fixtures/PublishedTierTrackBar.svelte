<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `TierTrack` twice in its
  `bar` layout, a friendly ladder and a hostile one with a reached negative tier, through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does: into elements it owns, once
  attached, and destroyed in the same effect's teardown. Every word is a companion's final text,
  so none is localized. `tests/view-lab/mount.js` mounts it for `?specimen=published-tier-track-bar`
  only, and the `--fab-bg-2` ground names the frame's contrast.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const LABELS = Object.freeze({
    currentLabel: 'You are here',
    reachedLabel: 'Reached',
    aheadLabel: 'Ahead',
    layout: 'bar',
  });

  // A friendly ladder, the base tier neutral and the reached tier positive.
  const FRIENDLY = Object.freeze({
    ...LABELS,
    currentIndex: 1,
    progress: 40,
    ariaLabel: 'Standing with the Frontier Wardens',
    hint: '7 more to Sworn friend',
    tiers: [
      { name: 'Stranger', figure: '0', valence: 'neutral' },
      { name: 'Ally', figure: '+5', valence: 'positive' },
      { name: 'Sworn friend', figure: '+12', valence: 'positive' },
      { name: 'Champion', figure: '+20', valence: 'positive' },
    ],
  });

  // A hostile ladder, highest first and descending: the reached tiers are negative.
  const HOSTILE = Object.freeze({
    ...LABELS,
    direction: 'descending',
    currentIndex: 2,
    progress: 60,
    ariaLabel: 'Standing with the Ashen Court',
    hint: '2 more to Stranger',
    tiers: [
      { name: 'Ally', figure: '+5', valence: 'positive' },
      { name: 'Stranger', figure: '0', valence: 'neutral' },
      { name: 'Wary', figure: '−5', valence: 'negative' },
      { name: 'Hunted', figure: '−12', valence: 'negative' },
    ],
  });

  let friendly = $state(null);
  let hostile = $state(null);

  $effect(() => {
    if (!friendly || !hostile) return undefined;
    const { publicApi } = publishedComponentSeam;
    const handles = [
      publicApi.mount('TierTrack', { target: friendly, props: FRIENDLY }),
      publicApi.mount('TierTrack', { target: hostile, props: HOSTILE }),
    ];
    return () => handles.forEach((handle) => handle.destroy());
  });
</script>

<div class="published-tier-track-ground">
  <div bind:this={friendly}></div>
  <div bind:this={hostile}></div>
</div>

<style>
  .published-tier-track-ground {
    box-sizing: border-box;
    width: 320px;
    display: grid;
    gap: var(--fab-space-3);
    padding: var(--fab-space-3);
    background: var(--fab-bg-2);
  }
</style>
