// Crafting Settings' recipe-visibility options, `{ value, icon, labelKey, fallback, descKey,
// descFallback }` as `localizeOptions` reads them. `global | restricted | item | knowledge` gate a
// recipe in every mode but alchemy.
export const craftingVisibilityModeOptions = [
  {
    value: 'global',
    icon: 'fas fa-globe',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Global',
    fallback: 'Global',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.GlobalDesc',
    descFallback: 'Every player and character sees all recipes. Nothing is gated.',
  },
  {
    value: 'restricted',
    icon: 'fas fa-user-lock',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Restricted',
    fallback: 'Restricted',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.RestrictedDesc',
    descFallback: 'Recipes can be made visible to specific characters or players.',
  },
  {
    value: 'item',
    icon: 'fas fa-box-open',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Item',
    fallback: 'Item',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.ItemDesc',
    descFallback:
      'A character must have the item in their pack. Only mode where limited use appears in the Books & Scrolls editor.',
  },
  {
    value: 'knowledge',
    icon: 'fas fa-graduation-cap',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Knowledge',
    fallback: 'Knowledge',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.KnowledgeDesc',
    descFallback:
      'A character must learn the recipe from a scroll or book using the item. Only mode where learning limits appear in the Books & Scrolls editor.',
  },
];

// Alchemy is reveal-not-gate: the same stored modes decide which recipes the Known list reveals,
// and `restricted` reads "Manual (GM-granted access)" with its value unchanged.
export const alchemyVisibilityModeOptions = [
  {
    value: 'global',
    icon: 'fas fa-globe',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Global',
    fallback: 'Global',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.GlobalAlchemyDesc',
    descFallback:
      'Discovery by brewing is the only way a recipe is revealed, so this needs "Learn a recipe when its ingredients are matched" (Checks → Crafting) left on. Brewing is never gated.',
  },
  {
    value: 'restricted',
    icon: 'fas fa-user-lock',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Manual',
    fallback: 'Manual (GM-granted access)',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.ManualDesc',
    descFallback:
      'You reveal recipes to specific characters or players in the Access tab. Any character can still brew any recipe by matching its ingredients.',
  },
  {
    value: 'item',
    icon: 'fas fa-box-open',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Item',
    fallback: 'Item',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.ItemAlchemyDesc',
    descFallback:
      'A recipe is revealed while a character holds its linked book or scroll. Brewing is never gated.',
  },
  {
    value: 'knowledge',
    icon: 'fas fa-graduation-cap',
    labelKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.Knowledge',
    fallback: 'Knowledge',
    descKey: 'FABRICATE.Admin.Manager.Crafting.Visibility.KnowledgeAlchemyDesc',
    descFallback:
      'A recipe is revealed once a character learns it from a book or scroll. Brewing is never gated.',
  },
];
