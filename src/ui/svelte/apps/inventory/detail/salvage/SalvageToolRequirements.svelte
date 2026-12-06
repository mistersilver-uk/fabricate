<!-- Svelte 5 runes mode -->
<!--
  SalvageToolRequirements discloses a salvageable component's required tools before the
  player commits the one-shot roll, so the player cannot spend the irreversible roll on an
  attempt the engine would reject for a missing tool.

  Each row is a thumb + the tool's display name + a `Chip` availability treatment,
  on the chip's DEFAULT density: `tone="positive"`/`fa-screwdriver-wrench`/"Available"
  or `tone="danger"`/`fa-triangle-exclamation`/"Unavailable". Two signals — icon +
  label — never colour alone. The scale is stated because the crafting have/need
  readings beside it take `density="list"`, and this row is not one of those: the two
  are one component distinguished by a prop rather than by a file.

  Availability is decided builder-side (`InventoryListingBuilder._salvageToolStates`),
  scoped to the TARGET salvage actor's items only, so what this shows is exactly what the
  engine will enforce. There is NO distinct `needsRepair` cue: a present-but-broken tool
  reads unavailable, matching the crafting recipe detail's tools group (the `needsRepair`
  datum lives in the view-model but drives no rendering here).
-->
<script>
  import Medallion from '../../../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../../../util/craftingArtResolution.js';
  import { localize } from '../../../../util/foundryBridge.js';
  import Well from '../../../../components/Well.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import Chip from '../../../../components/Chip.svelte';

  let { toolStates = [] } = $props();

  const tools = $derived(Array.isArray(toolStates) ? toolStates : []);
</script>

<section class="salvage-tools" data-inventory-salvage-tools aria-labelledby="salvage-tools-title">
  <h4 class="salvage-tools-title" id="salvage-tools-title">
    <Kicker as="span" size="9">
      <i class="fas fa-screwdriver-wrench salvage-tools-icon" aria-hidden="true"></i>
      {localize('FABRICATE.App.Inventory.Salvage.RequiredTools')}
    </Kicker>
  </h4>

  <ul class="salvage-tools-list">
    {#each tools as tool, index (tool.componentId ?? tool.name ?? index)}
      <li
        data-inventory-salvage-tool={tool.componentId ?? tool.name ?? ''}
        data-io-satisfied={tool.available ? 'true' : 'false'}
      >
        <Well>
          <div class="salvage-tools-row">
            <Medallion {...resolveCraftingArt(tool.img ?? '')} alt="" size={22} />
            <span class="salvage-tools-name">{tool.name}</span>
            {#if tool.available}
              <Chip tone="positive" icon="fas fa-screwdriver-wrench"
                >{localize('FABRICATE.App.Inventory.Salvage.RequiredToolsAvailable')}</Chip
              >
            {:else}
              <Chip tone="danger" icon="fas fa-triangle-exclamation"
                >{localize('FABRICATE.App.Inventory.Salvage.RequiredToolsUnavailable')}</Chip
              >
            {/if}
          </div>
        </Well>
      </li>
    {/each}
  </ul>
</section>

<style>
  .salvage-tools {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  /* The heading keeps its level and its `id` (the section names itself by it); the eyebrow
     inside is the shared `Kicker`. */
  .salvage-tools-title {
    margin: 0;
  }

  .salvage-tools-icon {
    margin-inline-end: var(--fab-space-chip);
  }

  .salvage-tools-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
    margin: 0;
    padding: 0;
  }

  .salvage-tools-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .salvage-tools-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    font-weight: 600;
  }
</style>
