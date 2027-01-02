<!-- Svelte 5 runes mode -->
<!--
  The Requirements card of a Discovery Mode teaser whose ingredients are hidden: one "Not yet
  discovered" tile with a question glyph and nothing else. It states no count, name or kind of
  the hidden requirements, draws no gap notice and offers no shopping-list action.
-->
<script>
  import SlotTile from '../../../components/SlotTile.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import IoSection from './IoSection.svelte';
</script>

<IoSection label={localize('FABRICATE.App.Crafting.Slots.Title')} group="ingredients">
  <div class="crafting-undiscovered" data-requirement-undiscovered="">
    <SlotTile
      label={localize('FABRICATE.App.Crafting.Slots.NotDiscovered')}
      icon="fa-solid fa-question"
      state="open"
    />
  </div>
</IoSection>

<style>
  .crafting-undiscovered {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-3);
  }
</style>
