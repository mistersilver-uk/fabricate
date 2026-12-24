<!--
  A View Lab specimen, not a Fabricate surface. It mounts titled `Disclosure`s through the
  page-session seam `game.fabricate.api.ui` binds, as a companion draws its faction cards: a closed
  card with a title alone, an open card with a title and its note over its body, a card whose
  `head` slot holds a published `Chip` after its title and note, and a long title and note in a
  narrow card; then a published `InspectorCard` with the same title and note, the type's baseline.
  Every word is a companion's final text.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-disclosure-title` only.

  One 420px column on `--fab-bg-1` spaces its rows by 8px; the narrow row is 240px wide. A case
  addresses it by `data-lab-disclosure-titles`, and a row by its `data-lab-disclosure-title` key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const NOTE = 'Forge, assay office and the east quay';
  /** Each row's key and the card's props, `onToggle` aside. */
  const ROWS = Object.freeze([
    ['closed', { title: 'Saltmarsh Wardens' }],
    ['open', { title: 'Ironwrights’ Guild', note: NOTE, open: true, body: true }],
    ['chipped', { title: 'Lantern Society', note: 'Oil, wick and rumour', head: true }],
    [
      'narrow',
      {
        title: 'The Northern Coast Ironwrights and Assayers',
        note: 'Holds the forges, the assay office and every berth on the east quay',
      },
    ],
  ]);

  let targets = $state({});
  let baseline = $state(null);

  $effect(() => {
    if (!baseline || ROWS.some(([key]) => !targets[key])) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handles = [];
    for (const [key, props] of ROWS) {
      const card = mount('Disclosure', {
        target: targets[key],
        props: { ...props, onToggle: () => {} },
      });
      handles.push(card);
      if (props.body) {
        const line = Object.assign(document.createElement('p'), {
          textContent: 'Owes the party two favours.',
        });
        card.slot('body').append(line);
      }
      if (props.head) {
        const chip = document.createElement('span');
        card.slot('head').append(chip);
        handles.push(
          mount('Chip', { target: chip, props: { tone: 'positive', children: 'Honoured' } })
        );
      }
    }
    handles.push(
      mount('InspectorCard', {
        target: baseline,
        props: { title: 'Ironwrights’ Guild', note: NOTE },
      })
    );
    return () => {
      for (const handle of handles.reverse()) handle.destroy();
    };
  });
</script>

<div class="published-disclosure-titles" data-lab-disclosure-titles>
  {#each ROWS as [key] (key)}
    <section data-lab-disclosure-title={key} bind:this={targets[key]}></section>
  {/each}
  <section data-lab-disclosure-title="baseline" bind:this={baseline}></section>
</div>

<style>
  .published-disclosure-titles {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    width: 420px;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }

  .published-disclosure-titles :global(p) {
    margin: 0;
  }

  .published-disclosure-titles [data-lab-disclosure-title='narrow'] {
    width: 240px;
  }
</style>
