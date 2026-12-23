<!--
  A View Lab specimen, not a Fabricate surface. It mounts five `PickerRow`s, one `KindAdder` and one
  `RollDataExpressionInput` through the page-session seam `game.fabricate.api.ui` binds, as a
  companion does, each row holding its own `value` and passing the next one back through `update`
  from `onChange`, so a choice in the lab moves the row as a companion's own state would.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-picker-rows` only.

  The ground is a 560px column on `--fab-bg-1`, each target 540px wide: a named component row of
  three, a standing row with its level chosen, a standing row awarding a signed +2, an activity row,
  a tag row of two tags, the kind adder offering two kinds, and the roll formula field with two
  tokens in a published `Field`. A case addresses the ground by `data-lab-picker-rows-ground` and a
  target by its `data-lab-picker-row` key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const CATALOGUE = Object.freeze({
    component: [{ id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' }],
    tags: [
      { id: 'herb', label: 'herb', icon: 'fas fa-tag' },
      { id: 'rare', label: 'rare', icon: 'fas fa-tag' },
    ],
    standing: [
      {
        id: 'f-guild',
        label: 'Lantern Guild',
        icon: 'fas fa-flag',
        levels: [
          { id: 'r-1', label: 'Initiate' },
          { id: 'r-2', label: 'Journeyman' },
        ],
      },
    ],
    activity: [{ id: 'a-forage', label: 'Forage the marsh', icon: 'fas fa-leaf' }],
  });

  const KINDS = Object.freeze(['component', 'tags', 'standing', 'activity']);
  const row = (kind, patch) => ({ kind, id: '', tags: [], tagMatch: 'any', quantity: 1, ...patch });

  const ROWS = Object.freeze([
    { key: 'component', value: row('component', { id: 'c-iron', quantity: 3 }) },
    {
      key: 'standing-level',
      value: row('standing', { id: 'f-guild', level: 'r-2' }),
      extra: { levelLabel: 'Level of {name}' },
    },
    {
      key: 'standing-signed',
      value: row('standing', { id: 'f-guild', quantity: 2 }),
      extra: { amount: { format: 'signed' } },
    },
    { key: 'activity', value: row('activity', { id: 'a-forage' }) },
    { key: 'tags', value: row('tags', { tags: ['herb', 'rare'] }) },
  ]);
  const KEYS = Object.freeze([...ROWS.map(({ key }) => key), 'adder', 'formula']);

  let targets = $state({});

  /** Mounts one row into `target`, keeping its `value` and drawing each change through `update`. */
  function mountRow(mount, target, { value: initial, extra = {} }) {
    let value = initial;
    const props = () => ({
      value,
      kinds: KINDS,
      catalogue: CATALOGUE,
      removeLabel: 'Remove {name}',
      ...extra,
      onChange: (next) => {
        value = next;
        handle.update(props());
      },
      onRemove() {},
    });
    const handle = mount('PickerRow', { target, props: props() });
    return handle;
  }

  /**
   * Mounts the formula field, keeping its expression, in the slot of a published `Field` in
   * `target`, as a companion does: the formula field draws no box of its own.
   */
  function mountFormula(mount, target) {
    const field = mount('Field', { target, props: { as: 'div', children: true } });
    let value = '1d4 + @prof';
    const props = () => ({
      value,
      ariaLabel: 'Reward formula',
      tokens: ['@prof', '@abilities.wis.mod'],
      tokensLabel: 'Insert a term',
      onChange: (next) => {
        value = next;
        handle.update(props());
      },
    });
    const handle = mount('RollDataExpressionInput', {
      target: field.slot('children'),
      props: props(),
    });
    return {
      destroy() {
        handle.destroy();
        field.destroy();
      },
    };
  }

  $effect(() => {
    if (KEYS.some((key) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = [
      ...ROWS.map((entry) => mountRow(mount, targets[entry.key], entry)),
      mount('KindAdder', {
        target: targets.adder,
        props: { kinds: ['component', 'tags'], label: 'Add a requirement', onAdd() {} },
      }),
      mountFormula(mount, targets.formula),
    ];
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-picker-rows-ground" data-lab-picker-rows-ground>
  {#each KEYS as key (key)}
    <div
      class="published-picker-rows-target"
      data-lab-picker-row={key}
      bind:this={targets[key]}
    ></div>
  {/each}
</div>

<style>
  .published-picker-rows-ground {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    width: 560px;
    padding: var(--fab-space-2);
    background: var(--fab-bg-1);
  }

  .published-picker-rows-target {
    width: 540px;
  }
</style>
