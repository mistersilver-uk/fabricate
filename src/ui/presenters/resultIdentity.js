/**
 * Whether a viewer may read a result's identity (`recipe-visibility` § Results hidden until
 * crafted). A result is veiled when it is hidden, the reading character has not made it through
 * this recipe, the viewer is not a GM and the mode reads disclosures; a projection given no reader
 * veils every hidden result.
 */
import { normalizeDisclosure, readsDisclosure } from '../../models/disclosure.js';
import { isHiddenResult, readDiscoveredResults } from '../../systems/discoveredResults.js';
import { isPlainObject, stringOrEmpty } from '../../utils/scalars.js';

export const VEILED_GLYPH = 'fa-solid fa-question';
export const HIDDEN_ITEM_KEY = 'FABRICATE.Labels.HiddenItem';

const NEVER = () => false;

/** The predicate a projection given no reader reads: every hidden result is veiled. */
export const failClosedVeil = (result) => isHiddenResult(result);

/**
 * The reader for `isGM` reading `actor`'s discoveries, the flag read once here. `forRecipe(recipeId,
 * resolutionMode)` answers the veiled predicate for that recipe's results, and `discovered(recipeId,
 * componentId)` whether the character made that component there.
 */
export function resultIdentityReader({ isGM = false, actor = null } = {}) {
  const made = isGM ? {} : readDiscoveredResults(actor);
  const discovered = (recipeId, componentId) => {
    const entries = made[stringOrEmpty(recipeId)];
    return isPlainObject(entries) && Object.hasOwn(entries, stringOrEmpty(componentId));
  };
  return {
    isGM,
    discovered,
    forRecipe(recipeId, resolutionMode) {
      if (isGM || !readsDisclosure(resolutionMode || 'simple')) return NEVER;
      return (result) => isHiddenResult(result) && !discovered(recipeId, result?.componentId);
    },
  };
}

/** `identity`'s veiled predicate for `recipe` under `system`, failing closed without a reader. */
export function resultVeil(identity, recipe, system) {
  if (!identity) return failClosedVeil;
  return identity.forRecipe(recipe?.id, system?.resolutionMode);
}

/** A hidden result's stand-in name and hint, as authored on its disclosure. */
export function hiddenIdentity(result, localize) {
  const disclosure = normalizeDisclosure(result?.disclosure, { hideable: true }) ?? {};
  return {
    name: disclosure.hiddenName || localize(HIDDEN_ITEM_KEY),
    hint: disclosure.hiddenHint ?? '',
  };
}

/** The output row a veiled result projects: its stand-in, no image, the question glyph, its amount. */
export function veiledOutputRow(result, localize) {
  return {
    name: hiddenIdentity(result, localize).name,
    img: null,
    glyph: VEILED_GLYPH,
    qty: Number(result?.quantity || 1),
    veiled: true,
  };
}

/**
 * Progressive stage rows read through `readers`: a veiled stage keeps its id, difficulty and
 * threshold, which play needs, and carries its stand-in in place of its component and
 * complications; `stages[i]` is `results[i]`'s row. An openable stage carries its amount as `qty`,
 * which its details read. Answers `stages` itself when nothing changes.
 */
export function veilStages(stages, results, readers, localize) {
  const { veiled = failClosedVeil, detailsKey = null } = readers ?? {};
  let changed = false;
  const rows = stages.map((stage, index) => {
    const result = results[index];
    const key = detailsKey?.(result) ?? null;
    const keyed = key ? { detailsKey: key, qty: Number(result?.quantity || 1) } : {};
    if (!veiled(result)) {
      changed ||= Boolean(key);
      return key ? { ...stage, ...keyed } : stage;
    }
    changed = true;
    const { difficulty, threshold } = stage;
    const name = hiddenIdentity(result, localize).name;
    return {
      id: stage.id,
      name,
      img: null,
      glyph: VEILED_GLYPH,
      difficulty,
      threshold,
      veiled: true,
      ...keyed,
    };
  });
  return changed ? rows : stages;
}
