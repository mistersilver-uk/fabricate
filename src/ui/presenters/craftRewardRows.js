/**
 * What a craft's reply says it paid beside its Items, as award rows: a currency credit under its
 * label, else its unit, with its amount, and a recipe grant saying whether it was learned.
 */
import { arrayOrEmpty, stringOrEmpty } from '../../utils/scalars.js';

import { RESULT_KIND_GLYPHS } from './resultKindGlyphs.js';

/** A credit of nothing is no award, so it draws no row. */
export function craftRewardRows(reply, localize) {
  const credits = arrayOrEmpty(reply?.currencyCredits)
    .filter((credit) => credit?.amount > 0)
    .map((credit) => {
      const unit = stringOrEmpty(credit.unitName) || stringOrEmpty(credit.unit);
      return {
        kind: 'currency',
        name: stringOrEmpty(credit.label) || unit,
        img: null,
        glyph: RESULT_KIND_GLYPHS.currency,
        amountText: `${credit.amount} ${unit}`.trim(),
      };
    });
  const grants = arrayOrEmpty(reply?.knowledgeGrants).map((grant) => ({
    kind: 'knowledge',
    name: stringOrEmpty(grant?.recipeName) || localize('FABRICATE.App.Crafting.Io.UnknownRecipe'),
    img: null,
    glyph: RESULT_KIND_GLYPHS.knowledge,
    amountText: localize(
      grant?.outcome === 'alreadyKnown'
        ? 'FABRICATE.App.Crafting.Run.RecipeAlreadyKnown'
        : 'FABRICATE.App.Crafting.Run.RecipeLearned'
    ),
  }));
  return [...credits, ...grants];
}
