/**
 * Import walker for `Result.propertyMacroUuid` (`openspec/specs/import-export/spec.md` § Reference
 * handling): an external macro reference, collected so the resolver reports and remaps it.
 * Recipe and step result groups, their `alternatives[]` and the flat `results` alias (read only
 * while that owner's `resultGroups` is empty, as `Recipe` normalizes) are owned by the recipe; a
 * component's salvage results by the component.
 */

import { alternativeLeaves } from '../utils/choiceGroupShape.js';
import { trimString } from '../utils/scalars.js';

// Equals `REFERENCE_KINDS.MACRO`, which the resolver (importing this module) owns; the test pins it.
const MACRO_KIND = 'macro';

const arrayOf = (value) => (Array.isArray(value) ? value : []);

function resultsOf(groups) {
  return arrayOf(groups).flatMap((group) => arrayOf(group?.results));
}

function collectResults(results, owner, ownerType, descriptors) {
  for (const result of results) {
    for (const entry of [result, ...arrayOf(result?.alternatives).flatMap(alternativeLeaves)]) {
      // Trimmed as `Result` stores it, so a padded export resolves.
      const referenceValue = trimString(entry?.propertyMacroUuid);
      if (!referenceValue) continue;
      descriptors.push({
        kind: MACRO_KIND,
        ownerType,
        ownerId: owner.id ?? null,
        ownerName: owner.name ?? '',
        referenceValue,
        set: (v) => {
          entry.propertyMacroUuid = v;
        },
      });
    }
  }
}

/** The results an owner's normalizer reads: its groups, else (only when empty) the flat alias. */
function ownerResults(owner) {
  const groups = arrayOf(owner?.resultGroups);
  return groups.length > 0 ? resultsOf(groups) : arrayOf(owner?.results);
}

/** Push a descriptor per result macro in `payload` (recipes and component salvage) onto `descriptors`. */
export function collectResultMacroDescriptors(payload, descriptors) {
  for (const recipe of arrayOf(payload?.recipes)) {
    if (!recipe || typeof recipe !== 'object') continue;
    const results = [recipe, ...arrayOf(recipe.steps)].flatMap(ownerResults);
    collectResults(results, recipe, 'recipe', descriptors);
  }
  // ratchet-exempt(world-scope): import reads the in-system components array the payload carries
  for (const component of arrayOf(payload?.system?.components)) {
    collectResults(
      resultsOf(component?.salvage?.resultGroups),
      component,
      'component',
      descriptors
    );
  }
}
