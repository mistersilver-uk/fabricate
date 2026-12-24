<!-- Svelte 5 runes mode -->
<!--
  GatheringEventDetail is the right column when the center column's Events tab
  is active — the "selected event" inspector, the event analogue of
  GatheringTaskDetail. It is read-only: events carry no Attempt action.

   - no event selected but events exist  -> "Select an event" hint
   - no events (or redacted for a blind site) -> "No events" hint
   - an event selected -> the identity header (tile, name, danger tags, no primary),
     description, the per-event event-chance bar, and a details card listing the
     event's matching criteria (weather / time of day / biomes / regions) and any
     linked scene (reusing LinkedScene).
-->
<script>
  import { DEFAULT_GATHERING_EVENT_IMG } from '../../../../gatheringImageDefaults.js';
  import PlayerDetailHeader from '../PlayerDetailHeader.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Chip from '../../components/Chip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import {
    riskClass,
    riskLabel,
    biomeChipStyle,
    biomeTintKey,
    riskTone,
    descriptionOrDefault,
  } from '../../util/gatheringFormat.js';
  import ChanceBar from './ChanceBar.svelte';
  import LinkedScene from './LinkedScene.svelte';
  import {
    getWeatherIcon,
    getWeatherLabelKey,
    getTimeOfDayIcon,
    getTimeOfDayLabelKey,
  } from '../../util/gatheringConditionIcons.js';

  let { event = null, hasEvents = false, services = null } = $props();

  const name = $derived(String(event?.name ?? ''));
  const description = $derived(String(event?.description ?? ''));
  const hasDescription = $derived(description !== '');
  const descriptionText = $derived(
    descriptionOrDefault(description, 'FABRICATE.App.Gathering.Detail.NoEventDescription', localize)
  );
  const img = $derived(String(event?.img ?? ''));
  const chance = $derived(event?.chance ?? null);
  const sceneUuid = $derived(String(event?.linkedSceneUuid ?? ''));

  // All danger tags, each localized to the GM editor's risk labels when known.
  const dangerTags = $derived(Array.isArray(event?.dangerTags) ? event.dangerTags : []);

  // Matching criteria (empty array = "any"); only non-empty groups are shown.
  // Weather and time-of-day chips reuse the shared condition icon/label helpers
  // (capitalized labels via the ActorBar i18n keys) so they match the rest of the
  // player app; biome chips use the resolved biomeTags (icon + colour + label)
  // like the environment's biome pips; regions are free-form text chips.
  const weatherChips = $derived(
    (Array.isArray(event?.weather) ? event.weather : []).map((id) => ({
      id,
      icon: getWeatherIcon(id),
      label: localize(getWeatherLabelKey(id)),
    }))
  );
  const timeOfDayChips = $derived(
    (Array.isArray(event?.timeOfDay) ? event.timeOfDay : []).map((id) => ({
      id,
      icon: getTimeOfDayIcon(id),
      label: localize(getTimeOfDayLabelKey(id)),
    }))
  );
  const biomeChips = $derived(Array.isArray(event?.biomeTags) ? event.biomeTags : []);
  const regions = $derived(Array.isArray(event?.regions) ? event.regions : []);

  const hasDetails = $derived(
    weatherChips.length > 0 ||
      timeOfDayChips.length > 0 ||
      biomeChips.length > 0 ||
      regions.length > 0 ||
      sceneUuid !== ''
  );
</script>

{#snippet tags()}
  <ul class="gathering-event-detail-tags" data-gathering-event-tags>
    {#each dangerTags as tag (tag)}
      <Chip
        tag="li"
        class={`gathering-event-detail-tag is-risk ${riskClass(tag)}`}
        density="list"
        tone={riskTone(tag)}
        icon="fas fa-skull">{riskLabel(tag, localize)}</Chip
      >
    {/each}
  </ul>
{/snippet}

{#if event == null}
  <div
    class="gathering-event-detail-state"
    data-gathering-event-detail-state={hasEvents ? 'empty' : 'none'}
  >
    <i class={`fas ${hasEvents ? 'fa-hand-pointer' : 'fa-masks-theater'}`} aria-hidden="true"></i>
    <p>
      {localize(
        hasEvents
          ? 'FABRICATE.App.Gathering.Detail.SelectEventHint'
          : 'FABRICATE.App.Gathering.Detail.NoEvents'
      )}
    </p>
  </div>
{:else}
  <section
    class="gathering-event-detail"
    aria-label={name || localize('FABRICATE.App.Gathering.Detail.EventInspectorLabel')}
    data-gathering-event-detail
    data-detail-event-id={String(event?.id ?? '')}
  >
    <PlayerDetailHeader
      {name}
      art={img || DEFAULT_GATHERING_EVENT_IMG}
      chips={dangerTags.length > 0 ? tags : null}
    />

    <p class="gathering-event-detail-description" class:is-fallback={!hasDescription}>
      {descriptionText}
    </p>

    {#if chance != null}
      <ChanceBar value={chance} scale="event" />
    {/if}

    {#if hasDetails}
      <InspectorCard class="gathering-event-detail-card" data-gathering-event-details="">
        <Kicker as="p">{localize('FABRICATE.App.Gathering.Detail.EventConditionsHeading')}</Kicker>

        {#if weatherChips.length > 0}
          <div class="gathering-event-detail-group" data-gathering-event-match="weather">
            <span class="gathering-event-detail-group-label">
              <i class="fas fa-cloud-sun" aria-hidden="true"></i>
              {localize('FABRICATE.App.Gathering.Detail.EventWeather')}
            </span>
            <span class="gathering-event-detail-group-values">
              {#each weatherChips as chip (chip.id)}
                <Chip class="gathering-event-detail-chip" density="list" icon={chip.icon}
                  >{chip.label}</Chip
                >
              {/each}
            </span>
          </div>
        {/if}

        {#if timeOfDayChips.length > 0}
          <div class="gathering-event-detail-group" data-gathering-event-match="timeOfDay">
            <span class="gathering-event-detail-group-label">
              <i class="fas fa-clock" aria-hidden="true"></i>
              {localize('FABRICATE.App.Gathering.Detail.EventTimeOfDay')}
            </span>
            <span class="gathering-event-detail-group-values">
              {#each timeOfDayChips as chip (chip.id)}
                <Chip class="gathering-event-detail-chip" density="list" icon={chip.icon}
                  >{chip.label}</Chip
                >
              {/each}
            </span>
          </div>
        {/if}

        {#if biomeChips.length > 0}
          <div class="gathering-event-detail-group" data-gathering-event-match="biomes">
            <span class="gathering-event-detail-group-label">
              <i class="fas fa-tree" aria-hidden="true"></i>
              {localize('FABRICATE.App.Gathering.Detail.EventBiomes')}
            </span>
            <span class="gathering-event-detail-group-values">
              {#each biomeChips as tag (tag.id)}
                <Chip
                  class="gathering-event-detail-chip is-biome"
                  density="list"
                  tint={biomeTintKey(tag)}
                  style={biomeChipStyle(tag)}
                  icon={tag.icon}>{tag.label}</Chip
                >
              {/each}
            </span>
          </div>
        {/if}

        {#if regions.length > 0}
          <div class="gathering-event-detail-group" data-gathering-event-match="regions">
            <span class="gathering-event-detail-group-label">
              <i class="fas fa-map-location-dot" aria-hidden="true"></i>
              {localize('FABRICATE.App.Gathering.Detail.EventRegions')}
            </span>
            <span class="gathering-event-detail-group-values">
              {#each regions as region (region)}
                <Chip class="gathering-event-detail-chip is-region" density="list">{region}</Chip>
              {/each}
            </span>
          </div>
        {/if}

        {#if sceneUuid !== ''}
          <div class="gathering-event-detail-scene" data-gathering-event-scene>
            <LinkedScene {sceneUuid} {services} />
          </div>
        {/if}
      </InspectorCard>
    {/if}
  </section>
{/if}

<style>
  .gathering-event-detail-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--fab-space-3);
    height: 100%;
    padding: var(--fab-space-4);
    box-sizing: border-box;
    text-align: center;
    color: var(--fab-text-muted);
  }

  .gathering-event-detail-state i {
    font-size: 32px;
  }

  .gathering-event-detail-state p {
    margin: 0;
    font-size: 14px;
  }

  .gathering-event-detail {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
    padding: var(--fab-space-3);
    box-sizing: border-box;
    overflow-y: auto;
    color: var(--fab-text);
  }

  /* The header grows along its own row; in this column it must not take the free height. */
  .gathering-event-detail > :global(.player-detail-header) {
    flex: none;
  }

  .gathering-event-detail-tags {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-chip);
  }

  .gathering-event-detail-description {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--fab-text);
  }

  .gathering-event-detail-description.is-fallback {
    font-style: italic;
    color: var(--fab-text-muted);
  }

  .gathering-event-detail-group {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .gathering-event-detail-group-label {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text);
  }

  .gathering-event-detail-group-label i {
    color: var(--fab-text-muted);
  }

  .gathering-event-detail-group-values {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }

  .gathering-event-detail-scene {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
