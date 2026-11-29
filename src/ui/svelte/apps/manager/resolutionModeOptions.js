// Recipe and salvage resolution-mode options; each is { value, icon, labelKey, fallback,
// descKey, descFallback }. A caller drawing it with RadioCardGroup resolves it with
// `localizeOptions` (issue 2601), and the mode callouts and labels read the keys themselves.

export const resolutionModeOptions = [
  {
    value: 'simple',
    icon: 'fas fa-wand-magic-sparkles',
    labelKey: 'FABRICATE.Admin.SystemSettings.ResolutionSimple',
    fallback: 'Simple',
    descKey: 'FABRICATE.Admin.SystemSettings.ResolutionSimpleDesc',
    descFallback: 'One ingredient set and one result set, with an optional pass/fail check.',
  },
  {
    value: 'routedByIngredients',
    icon: 'fas fa-layer-group',
    labelKey: 'FABRICATE.Admin.SystemSettings.ResolutionRoutedByIngredients',
    fallback: 'Routed by ingredients',
    descKey: 'FABRICATE.Admin.SystemSettings.ResolutionRoutedByIngredientsDesc',
    descFallback:
      'Multiple ingredient sets and result sets; the chosen ingredient set selects which result set is produced. The crafting check is optional.',
  },
  {
    value: 'routedByCheck',
    icon: 'fas fa-dice-d20',
    labelKey: 'FABRICATE.Admin.SystemSettings.ResolutionRoutedByCheck',
    fallback: 'Routed by check',
    descKey: 'FABRICATE.Admin.SystemSettings.ResolutionRoutedByCheckDesc',
    descFallback:
      'Multiple ingredient sets and result sets; the crafting check outcome selects which result set is produced. Requires a crafting check.',
  },
  {
    value: 'progressive',
    icon: 'fas fa-bars-progress',
    labelKey: 'FABRICATE.Admin.SystemSettings.ResolutionProgressive',
    fallback: 'Progressive',
    descKey: 'FABRICATE.Admin.SystemSettings.ResolutionProgressiveDesc',
    descFallback:
      'One ingredient set and one ordered result set. A numeric check awards every result whose difficulty threshold is met.',
  },
  {
    value: 'alchemy',
    icon: 'fas fa-flask',
    labelKey: 'FABRICATE.Admin.SystemSettings.ResolutionAlchemy',
    fallback: 'Alchemy',
    descKey: 'FABRICATE.Admin.SystemSettings.ResolutionAlchemyDesc',
    descFallback:
      'Players submit ingredient combinations directly to discover hidden recipes; one result is selected per attempt.',
  },
  {
    value: 'iterative',
    icon: 'fas fa-arrows-rotate',
    labelKey: 'FABRICATE.Admin.SystemSettings.ResolutionIterative',
    fallback: 'Iterative',
    descKey: 'FABRICATE.Admin.SystemSettings.ResolutionIterativeDesc',
    descFallback:
      'Crafters work a piece over many sessions, choosing an action each session. Counters you define decide when it is finished and how well.',
  },
];

// Salvage has exactly one ingredient, so ingredient-set routing is meaningless and
// `alchemy` is not offered. The default `simple` returns one result group with an
// optional pass/fail salvage check. For routed, the canonical persisted token stays
// `routed`; the display name is "Routed by check".
export const salvageResolutionModeOptions = [
  {
    value: 'simple',
    icon: 'fas fa-wand-magic-sparkles',
    labelKey: 'FABRICATE.Admin.SystemSettings.SalvageResolutionSimple',
    fallback: 'Simple',
    descKey: 'FABRICATE.Admin.SystemSettings.SalvageResolutionSimpleDesc',
    descFallback: 'One result set, with an optional pass/fail salvage check.',
  },
  {
    value: 'progressive',
    icon: 'fas fa-bars-progress',
    labelKey: 'FABRICATE.Admin.SystemSettings.SalvageResolutionProgressive',
    fallback: 'Progressive',
    descKey: 'FABRICATE.Admin.SystemSettings.SalvageResolutionProgressiveDesc',
    descFallback:
      'One ordered result set; a numeric salvage check awards every result whose difficulty threshold is met.',
  },
  {
    value: 'routed',
    icon: 'fas fa-dice-d20',
    labelKey: 'FABRICATE.Admin.SystemSettings.SalvageResolutionRouted',
    fallback: 'Routed by check',
    descKey: 'FABRICATE.Admin.SystemSettings.SalvageResolutionRoutedDesc',
    descFallback:
      'Multiple result sets; the salvage check outcome selects which result set is returned.',
  },
];

/** The option's localized label, or `''` for a value the list does not offer. */
function optionLabel(options, value, text) {
  const option = options.find((candidate) => candidate.value === value);
  return option ? text(option.labelKey, option.fallback) : '';
}

/** The recipe mode's word: an unknown token reads as itself, and an absent one as Simple. */
export const resolutionModeLabel = (mode, text) =>
  optionLabel(resolutionModeOptions, mode || 'simple', text) || String(mode);

/** The salvage mode's word, an absent mode reading as Simple. */
export const salvageModeLabel = (mode, text) =>
  optionLabel(salvageResolutionModeOptions, mode || 'simple', text);
