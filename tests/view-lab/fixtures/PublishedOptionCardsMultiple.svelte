<!--
  A View Lab specimen, not a Fabricate surface. It mounts one `RadioCardGroup` under `multiple`
  through the page-session seam `game.fabricate.api.ui` binds, as a companion does: four activity
  cards capped at two, Forage chosen and Fish disabled with its own reason, a count note and a cap
  reason. Its `onChange` passes the new picks back in its own `update`, before it returns. Every
  word is a companion's final text, so none is localized. `tests/view-lab/mount.js` mounts it for
  `?specimen=published-option-cards-multiple` only, on one 420px column of `--fab-bg-2`.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  /** The four options, in order; the case reaches them by value. */
  const OPTIONS = Object.freeze([
    { value: 'forage', label: 'Forage', description: 'Gather what grows nearby.' },
    { value: 'hunt', label: 'Hunt' },
    { value: 'mine', label: 'Mine' },
    { value: 'fish', label: 'Fish' },
  ]);

  let target = $state(null);

  $effect(() => {
    if (!target) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    // The group's own copy of the picks, so the effect reads no state and never remounts it.
    let value = ['forage'];
    const props = () => ({
      options: OPTIONS,
      value,
      legend: 'Activities',
      multiple: true,
      max: 2,
      countTemplate: '{picked} of {max} chosen.',
      capReason: 'Clear one to pick another.',
      disabledOptions: [{ value: 'fish', reason: 'No water' }],
      onChange: (next) => {
        value = next;
        group.update(props());
      },
    });
    const group = mount('RadioCardGroup', { target, props: props() });
    return () => group.destroy();
  });
</script>

<div class="published-option-cards-ground">
  <div bind:this={target}></div>
</div>

<style>
  .published-option-cards-ground {
    box-sizing: border-box;
    width: 420px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-2);
  }
</style>
