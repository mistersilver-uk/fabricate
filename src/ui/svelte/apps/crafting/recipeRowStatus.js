import { craftingRowStatus, craftingRowStatusLabel } from '../../util/craftingRecipeStatus.js';
import { statusChipTone } from '../../util/statusChipTone.js';

/**
 * How a recipe's status reads on a row or card: the chip's glyph, tone and words. A run in
 * progress says so, and a redacted recipe never does.
 *
 * @param {object|null} recipe A listing summary.
 * @param {(key: string, data?: object) => string} localize
 */
export function recipeStatusView(recipe, localize) {
  const descriptor = craftingRowStatus(recipe);
  const working = recipe?.redaction?.redacted !== true && recipe?.inProgress === true;
  const wording = craftingRowStatusLabel(recipe);
  return {
    descriptor,
    tone: statusChipTone(descriptor.tone),
    label: working
      ? localize('FABRICATE.App.Crafting.Iterative.InProgressBare')
      : localize(wording.key, wording.data),
  };
}
