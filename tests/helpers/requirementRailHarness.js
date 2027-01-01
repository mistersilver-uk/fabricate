/** The mounted RequirementRail's closure and DOM readers, shared by every suite mounting it. */
import { FOUNDRY_BRIDGE_RAW_MODULES } from './foundryBridgeModules.js';

export const RAIL_PATH = 'src/ui/svelte/apps/crafting/detail/RequirementRail.svelte';

/** The options of a harness mounting the rail alone, beside its suite's `repoRoot` and `tmpPrefix`. */
export const REQUIREMENT_RAIL_HARNESS = Object.freeze({
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/requirementSlots.js',
    'src/ui/svelte/util/craftingQuantityReading.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/SlotTile.svelte',
    'src/ui/svelte/components/RequirementChooser.svelte',
    'src/ui/svelte/components/Well.svelte',
    // The rail's card, and its heading and hint beside it.
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/KickerHeading.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    RAIL_PATH,
  ],
  componentPath: RAIL_PATH,
});

export function alternativesIn(target) {
  return [...target.querySelectorAll('[data-requirement-alternative]')];
}

export function tilesIn(target) {
  return [...target.querySelectorAll('[data-requirement-slot]')];
}

/** A slot's accessible name: the button's own, or the labelled image inside a fixed slot. */
export function nameOf(tile) {
  return (
    tile.getAttribute('aria-label') ?? tile.querySelector('[role="img"]').getAttribute('aria-label')
  );
}
