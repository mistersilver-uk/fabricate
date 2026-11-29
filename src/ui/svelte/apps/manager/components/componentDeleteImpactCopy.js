/**
 * The counted consequences of a component delete, as the bulk panel's impact note states them:
 * recipes rewritten, those of them disabled, and Crafting Actions whose materials keep naming the
 * components. Each sentence is drawn only where its count is non-zero, so no note says "0 recipes".
 */
const SENTENCES = Object.freeze([
  [
    'recipesRewritten',
    ['FABRICATE.Admin.Manager.Component.BulkEdit.ImpactRecipesOne', '1 recipe will be rewritten.'],
    [
      'FABRICATE.Admin.Manager.Component.BulkEdit.ImpactRecipes',
      '{count} recipes will be rewritten.',
    ],
  ],
  [
    'recipesDisabled',
    [
      'FABRICATE.Admin.Manager.Component.BulkEdit.ImpactDisabledOne',
      '1 of those recipes is enabled today and will be disabled.',
    ],
    [
      'FABRICATE.Admin.Manager.Component.BulkEdit.ImpactDisabled',
      '{count} of those recipes are enabled today and will be disabled.',
    ],
  ],
  [
    'actions',
    [
      'FABRICATE.Admin.Manager.Component.BulkEdit.ImpactActionsOne',
      '1 crafting action keeps a material naming them.',
    ],
    [
      'FABRICATE.Admin.Manager.Component.BulkEdit.ImpactActions',
      '{count} crafting actions keep a material naming them.',
    ],
  ],
]);

/** Each non-zero count of `impact` as its sentence, through the panel's `format(key, fallback, data)`. */
export function impactSentences(impact, format) {
  return SENTENCES.flatMap(([field, one, many]) => {
    const count = Number(impact?.[field]) || 0;
    if (count === 0) return [];
    const [key, fallback] = count === 1 ? one : many;
    return [format(key, fallback, { count })];
  });
}
