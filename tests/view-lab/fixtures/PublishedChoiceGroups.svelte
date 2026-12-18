<!--
  A View Lab specimen, not a Fabricate surface. It mounts four `ChoiceGroup`s through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does, each holding its own mapped
  `group` and passing the next one back through `update` from `onChange`, so a choice in the lab
  moves the group as a companion's own state would.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-choice-groups` only.

  The ground is two 580px columns on `--fab-bg-1`, the ingredient side left and the result side
  right, each target 580px wide: an ingredient-side box of
  a component and a tool, in the companion's own hint, adder word and kind word; a bare ingredient
  row of one component, whose `or…` the companion titles; a result-side box rolled over two
  members, each with its selection range; and a result-side box awarding up to two by a selection
  formula that cannot roll, over members whose ranges overlap, so each danger face draws. A case addresses the ground by
  `data-lab-choice-groups-ground` and a target by its `data-lab-choice-group` key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const OFFER = Object.freeze({
    kinds: ['component', 'tool'],
    catalogue: {
      component: [
        { id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' },
        { id: 'c-coal', label: 'Coal', icon: 'fas fa-fire' },
      ],
      tool: [{ id: 't-tongs', label: 'Tongs', icon: 'fas fa-screwdriver-wrench' }],
    },
  });

  const member = (kind, id, patch = {}) => ({
    kind,
    id,
    tags: [],
    tagMatch: 'any',
    quantity: 1,
    ...patch,
  });

  const GROUPS = Object.freeze([
    {
      key: 'box',
      group: {
        members: [member('component', 'c-iron', { quantity: 2 }), member('tool', 't-tongs')],
      },
      extra: {
        anyOneOfHint: 'the smith uses whichever one is to hand',
        addAlternativeLabel: 'Another',
        kindLabels: { tool: 'Implement' },
      },
    },
    {
      key: 'bare',
      group: { members: [member('component', 'c-coal', { quantity: 3 })] },
      extra: { orHint: 'Accept something else instead' },
    },
    {
      key: 'rolled',
      group: {
        chooser: 'rolled',
        selectionFormula: '1d6',
        members: [
          member('component', 'c-iron', { selectionRange: { from: 1, to: 3 } }),
          member('component', 'c-coal', { quantity: 2, selectionRange: { from: 4, to: 6 } }),
        ],
      },
      extra: { side: 'result' },
    },
    {
      key: 'fault',
      group: {
        chooser: 'rolled',
        awardStrategy: 'upTo',
        awardCount: 2,
        selectionFormula: '1d6 +',
        members: [
          member('component', 'c-iron', { selectionRange: { from: 1, to: 4 } }),
          member('component', 'c-coal', { selectionRange: { from: 3, to: 6 } }),
        ],
      },
      extra: { side: 'result' },
    },
  ]);
  const KEYS = Object.freeze(GROUPS.map(({ key }) => key));

  let targets = $state({});

  /** Mounts one group into `target`, keeping its `group` and drawing each change through `update`. */
  function mountGroup(mount, target, { group: initial, extra }) {
    let group = initial;
    const props = () => ({
      group,
      offer: OFFER,
      ...extra,
      onChange: (next) => {
        group = next;
        handle.update(props());
      },
      onRemove() {},
    });
    const handle = mount('ChoiceGroup', { target, props: props() });
    return handle;
  }

  $effect(() => {
    if (KEYS.some((key) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = GROUPS.map((entry) => mountGroup(mount, targets[entry.key], entry));
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-choice-groups-ground" data-lab-choice-groups-ground>
  {#each KEYS as key (key)}
    <div
      class="published-choice-groups-target"
      data-lab-choice-group={key}
      bind:this={targets[key]}
    ></div>
  {/each}
</div>

<style>
  .published-choice-groups-ground {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: repeat(2, 580px);
    grid-auto-flow: column;
    grid-template-rows: auto auto;
    align-items: start;
    gap: var(--fab-space-3);
    width: max-content;
    padding: var(--fab-space-2);
    background: var(--fab-bg-1);
  }

  .published-choice-groups-target {
    width: 580px;
  }
</style>
