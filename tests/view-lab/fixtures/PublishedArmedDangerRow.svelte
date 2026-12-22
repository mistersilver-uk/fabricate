<!--
  A View Lab specimen, not a Fabricate surface. It mounts the published `ArmedDangerButton`, armed with a keep label so it draws as a confirm row, through
  the page-session seam `game.fabricate.api.ui` binds, as a companion does, in the three rows an
  ending arms: a danger row (Fail), an accent row (Award) and an accent row whose `field` slot holds
  a popover-form `DurationField` the companion mounts into `handle.slot('field')` (Extend). Every
  word is a companion's final text, so none is localized. `tests/view-lab/mount.js` mounts it for
  `?specimen=published-armed-danger-row` only.

  The ground is one 520px column on `--fab-bg-2`, each row a target a case addresses by its
  `data-lab-armed-row` key. The rows mount in order, so the last confirm holds focus.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  function ignore() {}

  const ROWS = Object.freeze({
    fail: {
      idleLabel: 'Fail',
      consequence: 'It ends as failed. Nothing is paid and the holder loses 2 standing.',
      keepLabel: 'Keep it',
      armed: true,
      armedLabel: 'Confirm failure',
      armedIcon: 'fas fa-circle-xmark',
      tone: 'danger',
    },
    award: {
      idleLabel: 'Award',
      consequence: 'The rewards are paid and the work ends as completed.',
      keepLabel: 'Keep it',
      armed: true,
      armedLabel: 'Confirm award',
      armedIcon: 'fas fa-trophy',
      tone: 'accent',
    },
    extend: {
      idleLabel: 'Extend',
      consequence: 'Give them more time. Nothing else changes.',
      keepLabel: 'Keep it',
      armed: true,
      armedLabel: 'Extend',
      armedIcon: 'fas fa-clock',
      tone: 'accent',
      field: true,
    },
  });

  let targets = $state({});

  /** Mounts one row into `target`; the extend row's slot holds the companion's own duration field. */
  function mountRow(mount, key, target) {
    const handle = mount('ArmedDangerButton', {
      target,
      props: { ...ROWS[key], onArm: ignore, onConfirm: ignore, onDisarm: ignore },
    });
    if (!ROWS[key].field) return [handle];
    const host = target.ownerDocument.createElement('span');
    handle.slot('field').append(host);
    const field = mount('DurationField', {
      target: host,
      props: {
        layout: 'popover',
        value: { days: 2 },
        ariaLabel: 'Extend by',
        units: ['days', 'hours'],
        onChange: ignore,
      },
    });
    return [handle, field];
  }

  $effect(() => {
    if (Object.keys(ROWS).some((key) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = Object.keys(ROWS).flatMap((key) => mountRow(mount, key, targets[key]));
    return () => {
      for (const handle of handles.reverse()) handle.destroy();
    };
  });
</script>

<div class="published-armed-row-ground" data-lab-armed-row-ground>
  {#each Object.keys(ROWS) as key (key)}
    <div data-lab-armed-row={key} bind:this={targets[key]}></div>
  {/each}
</div>

<style>
  .published-armed-row-ground {
    box-sizing: border-box;
    display: grid;
    gap: var(--fab-space-3);
    width: 520px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-2);
  }
</style>
