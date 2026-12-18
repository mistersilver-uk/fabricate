<!--
  A View Lab specimen, not a Fabricate surface. It mounts two searchable `Select`s through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does: a faction tree of two
  guilds, each with nested crafts, the guilds carrying a glyph, with a polite count and a create
  row. `form` is the 38px rung and `inline` the 30px one, so a case reads the indent at both. Every
  word is a companion's final text, so none is localized.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-select-tree` only.

  Each select passes the ground as its `overlayHost`, so its list is drawn inside the ground. Each
  section records the name its last `onCreate` passed as `data-lab-created`, empty until the first
  call. A case addresses the ground by `data-lab-select-tree` and each section by its key.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  /** The faction tree, in drawn order; a case reaches each row by value. */
  const FACTIONS = Object.freeze([
    { value: 'smithing', label: 'Smithing Guild', icon: 'fas fa-hammer' },
    { value: 'bladesmiths', label: 'Bladesmiths', level: 1 },
    { value: 'locksmiths', label: 'Locksmiths', level: 1 },
    { value: 'court', label: 'Ember Court', icon: 'fas fa-crown' },
    { value: 'heralds', label: 'Heralds', level: 1, hint: 'Criers and envoys' },
  ]);

  const SELECTS = Object.freeze([
    ['form', 'Faction'],
    ['inline', 'Patron'],
  ]);

  let ground = $state(null);
  const targets = $state([]);
  const lab = $state(SELECTS.map(() => ({ created: '' })));

  function mountSelects(mount) {
    return SELECTS.map(([size, label], index) =>
      mount('Select', {
        target: targets[index],
        overlayHost: ground,
        props: {
          options: FACTIONS,
          value: 'bladesmiths',
          size,
          ariaLabel: label,
          showSearch: true,
          searchLabel: `Search ${label.toLowerCase()}s`,
          searchPlaceholder: 'Name',
          noMatchesHint: 'Nothing matches',
          filteredCountTemplate: '{matched} of {total}',
          createTemplate: 'New faction “{name}”',
          onChange: () => {},
          onCreate: (name) => {
            lab[index].created = name;
          },
        },
      })
    );
  }

  $effect(() => {
    if (!ground || SELECTS.some((_, index) => !targets[index])) return undefined;
    const handles = mountSelects(publishedComponentSeam.publicApi.mount);
    return () => {
      for (const handle of handles) handle.destroy();
    };
  });
</script>

<div class="published-select-tree-ground" data-lab-select-tree bind:this={ground}>
  {#each SELECTS as [key, label], index (key)}
    <section data-lab-select-tree-section={key} data-lab-created={lab[index].created}>
      <p class="select-heading">{label}</p>
      <div class="select-target" bind:this={targets[index]}></div>
    </section>
  {/each}
</div>

<style>
  .published-select-tree-ground {
    position: relative;
    box-sizing: border-box;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--fab-space-4);
    width: 640px;
    min-height: 380px;
    align-content: start;
    padding: var(--fab-space-3);
    background: var(--fab-bg-1);
  }

  .select-heading {
    margin: 0 0 var(--fab-space-1);
    color: var(--fab-text);
    font-size: 12px;
    font-weight: 600;
  }

  .select-target {
    display: flex;
  }
</style>
