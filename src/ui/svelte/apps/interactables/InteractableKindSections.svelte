<!-- Svelte 5 runes mode -->
<!--
  One section per registered Interactable Kind in the GM interactable browser, after the crafting
  system's own sources. The heading is the kind's own label, rows are grouped by each entry's
  `group`, and each row is the same `ListRow` row a Tool or Task row is, with a drag and the two
  place buttons named for the entry. With no kind registered it draws nothing.

  Props:
  - services: the browser's bag. `listExtensionKinds()` answers the sections, as
    `{ key, providerId, kind, label, groups: [{ name, entries }] }`; `subscribeExtensionKinds`
    re-reads them when a kind registers or leaves; `placeExtensionOnScene` is the click-to-place.
  - search: the browser's search text, which filters the rows by name.
-->
<script>
  import { dragSource } from '../../actions/dragSource.js';
  import { buildInteractableDragPayload } from '../../../../canvas/interactableDragPayload.js';
  import { localizeOr } from '../../util/localizeOr.js';
  import EmptyState from '../../components/EmptyState.svelte';
  import IconButton from '../../components/IconButton.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';

  let { services = null, search = '' } = $props();

  let kinds = $state([]);

  // The subscription replays the current set at once, and again whenever a kind comes or goes.
  $effect(() => {
    kinds = services?.listExtensionKinds?.() ?? [];
    const unsubscribe = services?.subscribeExtensionKinds?.(() => {
      kinds = services?.listExtensionKinds?.() ?? [];
    });
    return () => unsubscribe?.();
  });

  function matches(name) {
    const needle = search.trim().toLowerCase();
    return !needle || String(name).toLowerCase().includes(needle);
  }

  // While searching, a group with no match is left out, and so is a kind with no matching row.
  const sections = $derived(
    kinds
      .map((section) => ({
        ...section,
        empty: section.groups.length === 0,
        groups: section.groups
          .map((group) => ({ ...group, entries: group.entries.filter((e) => matches(e.name)) }))
          .filter((group) => group.entries.length > 0),
      }))
      .filter((section) => section.empty || section.groups.length > 0)
      .filter((section) => !section.empty || !search.trim())
  );

  function payload(section, entry, visualMode) {
    return buildInteractableDragPayload({
      interactableType: 'extension',
      providerId: section.providerId,
      kind: section.kind,
      entryId: entry.entryId,
      visualMode,
    });
  }

  function place(section, entry, visualMode) {
    services?.placeExtensionOnScene?.({
      providerId: section.providerId,
      kind: section.kind,
      entryId: entry.entryId,
      visualMode,
    });
  }
</script>

{#each sections as section (section.key)}
  <section
    class="fab-ib-kind"
    aria-labelledby={`fab-ib-kind-${section.providerId}-${section.kind}`}
    data-interactable-browser-kind={section.key}
  >
    <h3 class="fab-ib-kind-title" id={`fab-ib-kind-${section.providerId}-${section.kind}`}>
      {section.label}
    </h3>
    {#if section.empty}
      <EmptyState
        note
        hint={localizeOr(
          'FABRICATE.Canvas.Browser.KindEmpty',
          'Nothing to place from {label} yet.',
          {
            label: section.label,
          }
        )}
        data-interactable-browser-empty="no-kind-entries"
      />
    {:else}
      {#each section.groups as group (group.name)}
        <div class="fab-ib-kind-group" data-interactable-browser-kind-group={group.name}>
          {#if group.name}<Kicker>{group.name}</Kicker>{/if}
          <ul class="fab-ib-kind-list">
            {#each group.entries as entry (entry.entryId)}
              <li
                class="fab-ib-row"
                data-interactable-browser-entry={entry.entryId}
                use:dragSource={{ getPayload: () => payload(section, entry) }}
              >
                <ListRow
                  name={entry.name}
                  art={entry.img}
                  icon={entry.icon || 'fas fa-location-dot'}
                  tint={entry.tint}
                  truncateName
                >
                  {#snippet trailing()}
                    <IconButton
                      ariaLabel={localizeOr(
                        'FABRICATE.Canvas.Browser.PlaceEntryOnScene',
                        'Place {name}: region + Tile',
                        { name: entry.name }
                      )}
                      onclick={() => place(section, entry, 'marker')}
                      data-interactable-browser-place=""
                      icon="fas fa-cubes"
                    />
                    <IconButton
                      ariaLabel={localizeOr(
                        'FABRICATE.Canvas.Browser.PlaceEntryRegionOnly',
                        'Place {name}: region only (no marker)',
                        { name: entry.name }
                      )}
                      onclick={() => place(section, entry, 'none')}
                      data-interactable-browser-place-region=""
                      icon="fas fa-draw-polygon"
                    />
                  {/snippet}
                </ListRow>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    {/if}
  </section>
{/each}

<style>
  /* With the column's own gap, a kind section sits the ramp's 16px below what precedes it. */
  .fab-ib-kind {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    margin-block-start: var(--fab-space-1);
  }

  .fab-ib-kind-title {
    margin: 0;
    font-size: 1rem;
  }

  .fab-ib-kind-group {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .fab-ib-kind-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .fab-ib-row {
    cursor: grab;
  }

  /* Applied at runtime by the `dragSource` action, which Svelte's static analysis cannot see. */
  :global(.fab-ib-row.fab-dragging) {
    opacity: 0.5;
  }
</style>
