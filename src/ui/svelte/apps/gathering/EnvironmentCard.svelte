<!-- Svelte 5 runes mode -->
<!--
  EnvironmentCard draws one gathering environment in the player Environments column as a
  selectable ListRow: the 64px thumb leads, the selection-mode summary, the realm
  alert and the danger (risk) level are badges after the name, the biomes are meta and the
  description is the row's content. An available environment is the row's one button; a locked
  teaser is the row's inert form, a listitem with no control, named by its own label.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { watchSceneImage } from './linkedSceneImage.js';
  import {
    riskClass,
    riskLabel,
    riskTone,
    biomeChipStyle,
    biomeTintKey,
  } from '../../util/gatheringFormat.js';
  import { DEFAULT_GATHERING_ENVIRONMENT_IMG } from '../../../../gatheringImageDefaults.js';
  import Chip from '../../components/Chip.svelte';
  import ListRow from '../../components/ListRow.svelte';

  let { environment = null, selectionMode = 'list', selectedId = null, onSelect = null } = $props();

  const id = $derived(String(environment?.id ?? ''));
  const name = $derived(String(environment?.name ?? ''));
  const img = $derived(String(environment?.img ?? ''));
  const sceneUuid = $derived(String(environment?.sceneUuid ?? ''));

  // A linked scene's image stands in for the environment's own, as in `GatheringDetail`'s header.
  let sceneThumb = $state('');
  $effect(() => watchSceneImage(sceneUuid, (image) => (sceneThumb = image)));
  const displayImg = $derived(sceneThumb || img);
  const description = $derived(String(environment?.description ?? ''));
  const locked = $derived(environment?.locked === true);
  const blind = $derived(environment?.selectionMode === 'blind');
  const revealPolicy = $derived(String(environment?.revealPolicy ?? 'never'));
  const discoveredTaskCount = $derived(Number(environment?.discoveredTaskCount ?? 0));
  const composedTaskCount = $derived(Number(environment?.composedTaskCount ?? 0));
  const biomeTags = $derived(Array.isArray(environment?.biomeTags) ? environment.biomeTags : []);
  const isSelected = $derived(!locked && id !== '' && selectedId === id);

  // The "(x/y)" discovered suffix is a blind-only teaser, shown only when the
  // effective reveal policy can ever reveal anything.
  const showDiscovered = $derived(blind && revealPolicy !== 'never');
  const discoveredLabel = $derived(
    localize('FABRICATE.App.Gathering.Environments.Discovered', {
      x: discoveredTaskCount,
      y: composedTaskCount,
    })
  );
  const blindLabel = localize('FABRICATE.App.Gathering.Environments.BlindChip');
  const lockedLabel = $derived(
    localize('FABRICATE.App.Gathering.Environments.LockedAria', { name })
  );
  const rowLabel = $derived({ 'aria-label': lockedLabel });

  // Realm lock: the environment itself is out of the party's current realm. The
  // engine surfaces this as a locked teaser carrying location.available === false
  // plus a NO_CURRENT_REALM / LOCATION_BLOCKED blocked reason. Render a header
  // alert (next to the danger pip) and use the full reason text as its tooltip.
  const notInRealm = $derived(
    locked && environment?.location?.gated === true && environment?.location?.available === false
  );
  const realmAlertTitle = $derived(
    (Array.isArray(environment?.blockedReasons) ? environment.blockedReasons : []).find(
      (reason) => reason?.code === 'NO_CURRENT_REALM' || reason?.code === 'LOCATION_BLOCKED'
    )?.message || localize('FABRICATE.App.Gathering.Environments.RealmLockedChip')
  );

  // Danger pill: always shown, icon-only, coloured by the environment's risk
  // tier with the full danger level in a tooltip. The engine always provides a
  // risk (defaulting to 'safe'), so this renders for every card.
  const risk = $derived(String(environment?.risk ?? 'safe') || 'safe');
  const dangerLabel = $derived(riskLabel(risk, localize));
  const dangerRiskClass = $derived(riskClass(risk));
  const dangerAria = $derived(
    localize('FABRICATE.App.Gathering.Detail.Pips.Danger', { value: dangerLabel })
  );

  // The control's name is the visible name, then every state the row only draws.
  const accessibleName = $derived(
    [name, showDiscovered && discoveredLabel, blind && blindLabel, dangerAria]
      .filter(Boolean)
      .join(', ')
  );

  function handleSelect() {
    if (locked) return;
    onSelect?.(id);
  }
</script>

{#snippet thumb()}
  <span class="gathering-env-card-thumb-wrap">
    <img
      class="gathering-env-card-thumb"
      class:is-fallback={!displayImg}
      src={displayImg || DEFAULT_GATHERING_ENVIRONMENT_IMG}
      alt=""
    />
    {#if locked}
      <span class="gathering-env-card-lock-overlay" aria-hidden="true">
        <i class="fas fa-lock"></i>
      </span>
    {/if}
  </span>
{/snippet}

{#snippet badges()}
  {#if showDiscovered}
    <span
      class="gathering-env-card-discovered"
      role="img"
      aria-label={discoveredLabel}
      title={discoveredLabel}>({discoveredTaskCount}/{composedTaskCount})</span
    >
  {/if}
  {#if blind}
    <Chip
      class="gathering-env-card-blind"
      density="list"
      tone="neutral"
      icon="fas fa-mask"
      title={blindLabel}>{blindLabel}</Chip
    >
  {/if}
  {#if notInRealm}
    <Chip
      class="gathering-env-card-realm-alert"
      density="list"
      tone="warning"
      icon="fas fa-location-dot"
      title={realmAlertTitle}
      >{localize('FABRICATE.App.Gathering.Environments.RealmLockedChip')}</Chip
    >
  {/if}
  <Chip
    class={`gathering-env-card-event ${dangerRiskClass}`}
    density="list"
    tone={riskTone(risk)}
    icon="fas fa-skull"
    ariaLabel={dangerAria}>{dangerLabel}</Chip
  >
{/snippet}

{#snippet biomes()}
  <span class="gathering-env-card-chips">
    {#each biomeTags as tag (tag.id)}
      <Chip
        class="gathering-env-card-chip"
        density="list"
        tint={biomeTintKey(tag)}
        style={biomeChipStyle(tag)}
        icon={tag.icon}>{tag.label}</Chip
      >
    {/each}
  </span>
{/snippet}

<!-- The description renders on locked teasers too, by design: like the name, image and biome
     chips it is identity-level info a player may see for a sealed environment. -->
{#snippet copy()}
  <span class="gathering-env-card-description">{description}</span>
{/snippet}

{#if locked}
  <!-- ratchet-exempt(design-system): the spread carries one `aria-label`, the inert row's own name; `ariaLabel` names an open button, which a locked row has none of -->
  <ListRow
    {name}
    density="default"
    nameClass="gathering-env-card-name"
    class="gathering-env-card is-locked gathering-env-card-slot"
    role="listitem"
    data-environment-id={id}
    data-locked="true"
    data-selection-mode={selectionMode}
    {...rowLabel}
    title={lockedLabel}
    openProps={{}}
    leading={thumb}
    {badges}
    meta={biomeTags.length > 0 ? biomes : undefined}
    children={description !== '' ? copy : undefined}
  />
{:else}
  <ListRow
    {name}
    density="default"
    nameClass="gathering-env-card-name"
    class="gathering-env-card-slot"
    role="listitem"
    selected={isSelected}
    onOpen={handleSelect}
    openProps={{
      class: ['gathering-env-card', 'is-available', { 'is-selected': isSelected }],
      'data-environment-id': id,
      'data-locked': 'false',
      'data-selection-mode': selectionMode,
      'data-selected': isSelected ? 'true' : 'false',
      'aria-label': accessibleName,
    }}
    leading={thumb}
    {badges}
    meta={biomeTags.length > 0 ? biomes : undefined}
    children={description !== '' ? copy : undefined}
  />
{/if}

<style>
  /* The row is a flex child of the column's scroller, whose default shrink squashes the last
     card, so each keeps its natural height, never under the card's 76px floor. */
  :global(.gathering-env-card-slot) {
    flex: 0 0 auto;
    min-height: 76px;
  }

  .gathering-env-card-thumb-wrap {
    position: relative;
    flex: 0 0 auto;
    width: 64px;
    height: 64px;
  }

  .gathering-env-card-thumb {
    display: block;
    width: 64px;
    height: 64px;
    border-radius: 9px;
    object-fit: cover;
    background: var(--fab-surface-raised);
  }

  .gathering-env-card-thumb.is-fallback {
    object-fit: contain;
    padding: var(--fab-space-2);
    box-sizing: border-box;
  }

  /* Keep text contrast-safe; only the image is desaturated. */
  :global(.gathering-env-card.is-locked) .gathering-env-card-thumb {
    filter: saturate(0.65) brightness(0.85);
  }

  .gathering-env-card-lock-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 9px;
    /* Theme-aware dark scrim + near-white icon via base overlay tokens. */
    background: var(--fab-overlay-dark-48);
    color: var(--fab-overlay-light-96);
  }

  .gathering-env-card-lock-overlay i {
    font-size: 20px;
  }

  .gathering-env-card-discovered {
    flex: 0 0 auto;
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .gathering-env-card-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  /* Floor the opacity so muted locked copy stays legible. */
  :global(.gathering-env-card.is-locked .gathering-env-card-name) {
    color: var(--fab-text-muted);
    opacity: 0.85;
  }

  .gathering-env-card-description {
    /* Clamped to two lines. The 1.5 line-height's bottom half-leading keeps the second line's
       descenders inside the clamp box, and the row's own padding supplies the whitespace below:
       a padding-bottom here makes Chromium paint a sliver of the clamped-away third line. */
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.5;
    white-space: normal;
    color: var(--fab-text-muted);
  }

  :global(.gathering-env-card.is-locked) .gathering-env-card-description {
    opacity: 0.85;
  }
</style>
