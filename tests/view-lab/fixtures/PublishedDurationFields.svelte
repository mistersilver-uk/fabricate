<!--
  A View Lab specimen, not a Fabricate surface. It mounts three `DurationField`s through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does, each holding its own `value`
  and passing the next one back through `update` from `onChange`. `tests/view-lab/mount.js` mounts it
  for `?specimen=published-duration-fields` only.

  The ground is a 420px column on `--fab-bg-1`: an inline field of core's five units reading
  2 days 4 hours, an inline field of four units with weeks that the companion names and reads
  itself, at 1 tenday 3 days, and a popover field of all six units, weeks named Tendays, whose
  trigger reads the companion's summary. A case addresses the ground by
  `data-lab-duration-fields-ground` and a field's target by its `data-lab-duration-field` key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const FIELDS = Object.freeze([
    {
      key: 'inline',
      props: { value: { days: 2, hours: 4 }, ariaLabel: 'Brewing time' },
    },
    {
      key: 'weeks',
      props: {
        value: { weeks: 1, days: 3 },
        units: ['months', 'weeks', 'days', 'hours'],
        unitLabels: { months: 'Moons', weeks: 'Tendays', days: 'Days', hours: 'Bells' },
        emptyLabel: 'No deadline',
        summary: '1 tenday, 3 days',
        ariaLabel: 'Deadline',
      },
    },
    {
      key: 'popover',
      props: {
        value: { weeks: 1, hours: 6 },
        units: ['years', 'months', 'weeks', 'days', 'hours', 'minutes'],
        unitLabels: { weeks: 'Tendays' },
        summary: '1 tenday, 6 hours',
        layout: 'popover',
        ariaLabel: 'Open for',
      },
    },
  ]);

  let targets = $state({});

  /** Mounts one field into `target`, keeping its `value` and drawing each edit through `update`. */
  function mountField(mount, target, initial) {
    let value = initial.value;
    const props = () => ({
      ...initial,
      value,
      onChange: (next) => {
        value = next;
        handle.update(props());
      },
    });
    const handle = mount('DurationField', { target, props: props() });
    return handle;
  }

  $effect(() => {
    if (FIELDS.some(({ key }) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = FIELDS.map(({ key, props }) => mountField(mount, targets[key], props));
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-duration-fields-ground" data-lab-duration-fields-ground>
  {#each FIELDS as field (field.key)}
    <div
      class="published-duration-field-target"
      data-lab-duration-field={field.key}
      bind:this={targets[field.key]}
    ></div>
  {/each}
</div>

<style>
  .published-duration-fields-ground {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    width: 420px;
    padding: var(--fab-space-2);
    background: var(--fab-bg-1);
  }
</style>
