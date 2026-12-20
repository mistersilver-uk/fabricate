<!--
  A View Lab specimen, not a Fabricate surface. It mounts a `SortableList` whose open row's body a
  companion fills, a missing `LinkField` with Relink, a `DataTable` with no rows and its empty
  action, and a signed `Stepper` holding a negative, through the page-session seam
  `game.fabricate.api.ui` binds, as a companion does: the list keeps its open row, passed back
  through `update`, and the companion draws one paragraph of its own into each item's `body` host.
  Every word is a companion's final text, so none is localized. `tests/view-lab/mount.js` mounts it
  for `?specimen=published-ordered-fields` only.

  The ground is two 380px columns on `--fab-bg-1`, each cell a target a case addresses by its
  `data-lab-ordered-field` key: the list and the link field over the table and the stepper. The
  companion's paragraph states its own ink, as a companion's content does.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  function ignore() {}

  const STAGES = Object.freeze([
    { id: 'draw', label: 'Draw the billet', detail: '2 hours at the forge' },
    { id: 'fold', label: 'Fold and quench', detail: 'Oil, then brine' },
    { id: 'temper', label: 'Temper the blade' },
  ]);
  const NOTES = Object.freeze({
    draw: 'Heat the bar to a cherry glow before each draw, and stop at the length the smith marked.',
    fold: 'Fold four times.',
    temper: 'Hold the blade at a straw colour.',
  });

  let targets = $state({});

  /** Mounts the list into `target`, keeping its open row and filling each item's body host. */
  function mountList(mount, target) {
    let expandedId = 'draw';
    const props = () => ({
      items: STAGES,
      ariaLabel: 'Forging stages',
      numbered: true,
      removable: true,
      onRemove: ignore,
      onReorder: ignore,
      expandable: true,
      expandedId,
      onToggle: (id) => {
        expandedId = id;
        handle.update(props());
      },
      body: true,
    });
    const handle = mount('SortableList', { target, props: props() });
    for (const { id } of STAGES) {
      const note = target.ownerDocument.createElement('p');
      note.setAttribute('data-lab-ordered-note', id);
      note.style.cssText =
        'margin:0;font-size:12px;line-height:1.5;color:var(--fab-text-secondary)';
      note.textContent = NOTES[id];
      handle.slot('body', id).append(note);
    }
    return handle;
  }

  const MOUNTS = Object.freeze({
    link: [
      'LinkField',
      {
        value: { uuid: 'Item.lab-lost-ingot', name: 'Lost ingot' },
        state: 'missing',
        hint: 'The linked item no longer exists.',
        onDrop: ignore,
        onRelink: ignore,
        onUnlink: ignore,
        relinkLabel: 'Relink the ingot',
        unlinkLabel: 'Unlink the ingot',
      },
    ],
    table: [
      'DataTable',
      {
        heading: 'Claims',
        rowKey: 'id',
        columns: [
          { key: 'name', label: 'Claim', rowHeader: true },
          { key: 'yield', label: 'Yield', cell: 'figure' },
        ],
        rows: [],
        empty: {
          icon: 'fas fa-filter',
          title: 'No claims match.',
          hint: 'Nothing matches the search.',
          action: { label: 'Clear the search' },
        },
        onEmptyAction: ignore,
      },
    ],
    stepper: [
      'Stepper',
      {
        value: -3,
        min: -10,
        max: 10,
        format: 'signed',
        ariaLabel: 'Standing shift',
        decrementLabel: 'Lower the shift',
        incrementLabel: 'Raise the shift',
        onChange: ignore,
      },
    ],
  });

  $effect(() => {
    if (!targets.sortable || Object.keys(MOUNTS).some((key) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = [
      mountList(mount, targets.sortable),
      ...Object.entries(MOUNTS).map(([key, [name, props]]) =>
        mount(name, { target: targets[key], props })
      ),
    ];
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-ordered-fields-ground" data-lab-ordered-fields-ground>
  {#each ['sortable', 'link', 'table', 'stepper'] as key (key)}
    <div data-lab-ordered-field={key} bind:this={targets[key]}></div>
  {/each}
</div>

<style>
  .published-ordered-fields-ground {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: repeat(2, 380px);
    gap: var(--fab-space-3);
    align-items: start;
    width: max-content;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }

  [data-lab-ordered-field='stepper'] {
    display: flex;
  }
</style>
