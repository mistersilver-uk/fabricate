<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `KickerHeading` through the
  page-session seam `game.fabricate.api.ui` binds, as a companion heads a character's summary: a
  kicker and its hint, an accent kicker and a hint long enough to wrap, a hint alone and a bare
  kicker, each into an element it owns, in one 320px column on the `--fab-bg-1` ground. Every word
  is a companion's final text.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-kicker-heading` only.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const ROWS = Object.freeze([
    ['hinted', { label: 'Standing', hint: 'With the Ironvale Caravan' }],
    [
      'accent',
      {
        label: 'Downtime',
        hint: 'Three days left before the caravan leaves the east quay for the winter',
        tone: 'accent',
      },
    ],
    ['hint-only', { hint: 'Nothing assigned yet' }],
    ['bare', { label: 'Projects' }],
  ]);

  let targets = $state({});

  $effect(() => {
    if (ROWS.some(([key]) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = ROWS.map(([key, props]) =>
      mount('KickerHeading', { target: targets[key], props })
    );
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-kicker-headings" data-lab-kicker-headings>
  {#each ROWS as [key] (key)}
    <div data-lab-kicker-heading={key} bind:this={targets[key]}></div>
  {/each}
</div>

<style>
  .published-kicker-headings {
    box-sizing: border-box;
    display: grid;
    gap: var(--fab-space-3);
    width: 320px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }

  .published-kicker-headings :global(p) {
    margin: 0;
  }
</style>
