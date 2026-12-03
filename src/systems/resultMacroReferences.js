/**
 * Import walker for `Result.propertyMacroUuid` (`openspec/specs/import-export/spec.md` § Reference
 * handling): an external macro reference, collected so the resolver reports and remaps it.
 * Recipe and step result groups, their `alternatives[]` and the flat `recipe.results` alias are
 * owned by the recipe; a component's salvage results by the component.
 */

// Equals `REFERENCE_KINDS.MACRO`, which the resolver (importing this module) owns; the test pins it.
const MACRO_KIND = 'macro';

const arrayOf = (value) => (Array.isArray(value) ? value : []);

function resultsOf(groups) {
  return arrayOf(groups).flatMap((group) => arrayOf(group?.results));
}

function collectResults(results, owner, ownerType, descriptors) {
  for (const result of results) {
    for (const entry of [result, ...arrayOf(result?.alternatives)]) {
      if (typeof entry?.propertyMacroUuid !== 'string' || !entry.propertyMacroUuid) continue;
      descriptors.push({
        kind: MACRO_KIND,
        ownerType,
        ownerId: owner.id ?? null,
        ownerName: owner.name ?? '',
        referenceValue: entry.propertyMacroUuid,
        set: (v) => {
          entry.propertyMacroUuid = v;
        },
      });
    }
  }
}

/** Push a descriptor per result macro in `payload` (recipes and component salvage) onto `descriptors`. */
export function collectResultMacroDescriptors(payload, descriptors) {
  for (const recipe of arrayOf(payload?.recipes)) {
    if (!recipe || typeof recipe !== 'object') continue;
    const groups = [
      ...arrayOf(recipe.resultGroups),
      ...arrayOf(recipe.steps).flatMap((step) => arrayOf(step?.resultGroups)),
    ];
    collectResults(
      [...resultsOf(groups), ...arrayOf(recipe.results)],
      recipe,
      'recipe',
      descriptors
    );
  }
  for (const component of arrayOf(payload?.system?.components)) {
    // ratchet-exempt(world-scope): import
    collectResults(
      resultsOf(component?.salvage?.resultGroups),
      component,
      'component',
      descriptors
    );
  }
}
