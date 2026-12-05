/**
 * The Character Prerequisites an iterative Crafting Action names (`resolution-modes` § Character
 * prerequisites on actions), judged against the character's live roll data and the definitions
 * in the run's terms. Pure and silent: an unresolved roll-data path warns nothing, so rendering a
 * card logs nothing. An id the definitions do not resolve fails closed.
 */
import { evaluatePrerequisite } from '../characterPrerequisites.js';
import { presentNonArray } from '../normalize/iterativeLibrary.js';
import { resolveToolPrerequisites } from '../toolCheckBonus.js';

const SILENT = Object.freeze({ warn: null });

/** The `preflight` fault for an action whose `prerequisiteIds` is kept as authored, else `null`. */
export const prerequisiteListFault = (action) =>
  presentNonArray(action?.prerequisiteIds) ? { entryId: action?.id ?? null, kind: 'action' } : null;

/** The ids `holder.prerequisiteIds` names that `rollData` fails, then those `definitions` lack. */
export function unmetPrerequisiteIds({ holder, definitions, rollData }) {
  const { resolved, unresolvedIds } = resolveToolPrerequisites({
    prerequisiteIds: holder?.prerequisiteIds,
    definitions,
  });
  const failing = resolved
    .filter((definition) => !evaluatePrerequisite(rollData, definition, SILENT))
    .map((definition) => String(definition.id));
  return [...failing, ...unresolvedIds];
}

/** The ids `recipe.iterative.prerequisiteIds` names that `rollData` fails or `definitions` lack. */
export const unmetRecipePrerequisites = ({ recipe, definitions, rollData }) =>
  unmetPrerequisiteIds({ holder: recipe?.iterative, definitions, rollData });
