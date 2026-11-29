/**
 * The system's optional features as System Overview and Crafting Settings both draw them: each
 * feature's field, the store key its switch writes through `toggleFeature`, its glyph, its name,
 * System Overview's hint and, for a feature a saved mode locks, the hint that says so. Every key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { resolveResolutionModeAlias } from '../../../../systems/resolutionModeAvailability.js';

export const SYSTEM_FEATURE_DEFINITIONS = Object.freeze([
  {
    systemKey: 'gathering',
    storeKey: 'gathering',
    icon: 'fas fa-wheat-awn',
    labelKey: 'FABRICATE.Admin.Manager.Feature.Gathering',
    fallback: 'Gathering',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.Gathering',
    hintFallback: 'Shows gathering environments and player gathering flows for this system.',
  },
  {
    systemKey: 'salvage',
    storeKey: 'salvage',
    icon: 'fas fa-recycle',
    labelKey: 'FABRICATE.Admin.Manager.Feature.Salvage',
    fallback: 'Salvage',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.Salvage',
    hintFallback: 'Enables component salvage and the salvage check configuration for this system.',
  },
  {
    systemKey: 'essences',
    storeKey: 'essences',
    icon: 'fas fa-flask',
    labelKey: 'FABRICATE.Admin.Manager.Feature.Essences',
    fallback: 'Essences',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.Essences',
    hintFallback: 'Enables essence definitions and essence requirements.',
  },
  {
    systemKey: 'multiStepRecipes',
    storeKey: 'multiStepRecipes',
    icon: 'fas fa-diagram-project',
    labelKey: 'FABRICATE.Admin.Manager.Feature.MultiStepRecipes',
    fallback: 'Multi-step recipes',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.MultiStepRecipes',
    hintFallback: 'Enables explicit recipe steps and step-level requirements.',
    // The sub-line both surfaces draw while the saved mode is `alchemy` (`isMultiStepLocked`).
    lockedHintKey: 'FABRICATE.Admin.Manager.Feature.MultiStepRecipesLocked',
    lockedHintFallback:
      "Locked off. Alchemy matches the ingredients of a single attempt to its outcome, so its recipes can't have steps.",
  },
  {
    systemKey: 'propertyMacros',
    storeKey: 'propertyMacros',
    icon: 'fas fa-code',
    labelKey: 'FABRICATE.Admin.Manager.Feature.PropertyMacros',
    fallback: 'Property macros',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.PropertyMacros',
    hintFallback: 'Allows macro-backed component property behavior.',
  },
  {
    systemKey: 'effectTransfer',
    storeKey: 'effectTransfer',
    icon: 'fas fa-wand-sparkles',
    labelKey: 'FABRICATE.Admin.Manager.Feature.EffectTransfer',
    fallback: 'Effect transfer',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.EffectTransfer',
    hintFallback: 'Allows crafted results to inherit effects from source components.',
  },
  {
    systemKey: 'chatOutput',
    storeKey: 'chatOutput',
    icon: 'fas fa-comment',
    labelKey: 'FABRICATE.Admin.Manager.Feature.ChatOutput',
    fallback: 'Chat output',
    hintKey: 'FABRICATE.Admin.Manager.SystemEdit.FeatureHint.ChatOutput',
    hintFallback: 'Posts a summary chat card after crafting and gathering attempts.',
  },
]);

/** Whether the projected system carries `featureKey` at all, on or off. */
export function hasFeatureKey(system, featureKey) {
  return Object.hasOwn(system?.features || {}, featureKey);
}

/** The definition of `systemKey`, or `undefined`. */
export const systemFeatureDefinition = (systemKey) =>
  SYSTEM_FEATURE_DEFINITIONS.find((feature) => feature.systemKey === systemKey);

/** Multi-step reads Locked off while the SAVED mode is `alchemy`, as `toggleFeature` refuses it. */
export const isMultiStepLocked = (system) =>
  resolveResolutionModeAlias(system?.resolutionMode) === 'alchemy';
