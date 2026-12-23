/**
 * The component half of the recipe-reference vocabulary: does a recipe name this
 * component, what does it look like once the component is gone, and is what remains craftable. The
 * bulk-delete impact statement COUNTS through the same functions the delete EXECUTES through, so
 * its promised numbers are exact by construction. Detection and rewrite both walk `steps[]`, because
 * `getExecutionSteps()` ignores the recipe-level copies a converted recipe still holds. A pure leaf
 * accepting either a `Recipe` or an already-plain recipe object.
 */

import { getIngredientComponentId } from '../models/match/matchTypes.js';
import { actionsNamingComponents } from '../systems/iterativeMaterialReferences.js';
import { isIncompleteByCounts } from '../systems/recipeValidation.js';

import { alternativeLeaves, isAllOfAlternative, resultLeaves } from './choiceGroupShape.js';
import { optionParts } from './ingredientOptionLeaves.js';

/** A result's component-bearing rows: itself, or a choice group's members. */
const resultRows = (results) => (results || []).flatMap(resultLeaves);

/** Whether a recipe references the given component as an ingredient or a result. */
export function recipeReferencesComponent(recipe, componentId) {
  const data = typeof recipe?.toJSON === 'function' ? recipe.toJSON() : recipe;
  const matchesId = (ref) => getIngredientComponentId(ref) === componentId;

  // Recipe-level AND step-level, flattened together — a converted multi-step recipe carries both
  // copies and only the step copy is executable.
  const sets = [
    ...(data?.ingredientSets || []),
    ...(data?.steps || []).flatMap((step) => step?.ingredientSets || []),
  ];
  const resultGroups = [
    ...(data?.resultGroups || []),
    ...(data?.steps || []).flatMap((step) => step?.resultGroups || []),
  ];

  for (const set of sets) {
    for (const group of set?.ingredientGroups || []) {
      if ((group?.options || []).flatMap(optionParts).some(matchesId)) return true;
    }
    if ((set?.ingredients || []).some(matchesId)) return true;
  }
  for (const group of resultGroups) {
    if (resultRows(group?.results).some(matchesId)) return true;
  }
  return resultRows(data?.results).some(matchesId);
}

/**
 * Whether a recipe references ANY component in the set — the selection-wide form of the predicate
 * above, so a set delete walks each recipe once instead of once per component.
 */
export function recipeReferencesAnyComponent(recipe, componentIds) {
  const ids = componentIds instanceof Set ? componentIds : new Set(componentIds || []);
  if (ids.size === 0) return false;
  const data = typeof recipe?.toJSON === 'function' ? recipe.toJSON() : recipe;
  for (const id of ids) {
    if (recipeReferencesComponent(data, id)) return true;
  }
  return false;
}

/**
 * Whether a rewritten recipe in a system resolving under `mode` has lost an ingredient set or a
 * result group it requires and must be clamped to disabled. A recipe with explicit steps reads
 * `isIncompleteByCounts`, so an `iterative` step before the last may have no group; one without
 * steps reads its own sets and results, the legacy flat `results` alias included.
 */
export function recipeLostItsShape(updated, mode) {
  const steps = Array.isArray(updated?.steps) ? updated.steps : [];
  if (steps.length > 0) return isIncompleteByCounts(updated, mode);
  const hasResults =
    (updated?.resultGroups?.length || 0) > 0 || (updated?.results?.length || 0) > 0;
  const hasIngredientSets = (updated?.ingredientSets?.length || 0) > 0;
  return !hasIngredientSets || !hasResults;
}

/** A choice-group member without its deleted rows: an All-of left with one row is that row with
 *  the All-of's range, and a member left with none is gone. */
function stripMember(member, isDeleted) {
  if (!isAllOfAlternative(member)) return isDeleted(member) ? [] : [member];
  const rows = member.allOf.filter((row) => !isDeleted(row));
  if (rows.length === member.allOf.length) return [member];
  if (rows.length !== 1) return rows.length === 0 ? [] : [{ ...member, allOf: rows }];
  const { selectionRange } = member;
  return [{ ...rows[0], ...(selectionRange && { selectionRange }) }];
}

/**
 * A result without its deleted rows (Result requirement 8): a choice group left with one member is
 * that member's rows again, without group settings or a range, so no All-of reaches the set's root,
 * and one left with none is gone.
 */
function stripResult(result, isDeleted) {
  if (!Array.isArray(result?.alternatives)) return isDeleted(result) ? [] : [result];
  const members = result.alternatives.flatMap((member) => stripMember(member, isDeleted));
  const kept = members.length === result.alternatives.length;
  if (kept && members.every((member, i) => member === result.alternatives[i])) return [result];
  if (members.length >= 2) return [{ ...result, alternatives: members }];
  return members.flatMap(alternativeLeaves).map(({ selectionRange: _range, ...row }) => row);
}

/** Strip every component in the set from one recipe, in ONE pass. */
export function stripComponentsFromRecipeJson(recipe, componentIds) {
  const ids = componentIds instanceof Set ? componentIds : new Set(componentIds || []);
  const source = typeof recipe?.toJSON === 'function' ? recipe.toJSON() : recipe;
  const json = { ...source };
  if (ids.size === 0) return { json, changed: false };

  // An All-of Alternative losing one part can no longer be met as authored, so it goes whole.
  const isDeletedOption = (ref) =>
    optionParts(ref).some((part) => ids.has(getIngredientComponentId(part)));
  // The legacy flat rows carry a bare id pair rather than a match, and the shipped strip read them
  // directly.
  const isDeletedLegacy = (ref) => ids.has(ref?.componentId || ref?.systemItemId);

  // Rewrite ONE set: filter its groups, then resolve the legacy flat alias (see step 3).
  const stripSet = (set) => {
    const ingredientGroups = (set?.ingredientGroups || [])
      .map((group) => ({
        ...group,
        options: (group?.options || []).filter((option) => !isDeletedOption(option)),
      }))
      .filter((group) => (group.options || []).length > 0);
    const next = { ...set, ingredientGroups };
    // A set AUTHORED with groups needs no mirror: `IngredientSet` derives `ingredients` from its
    // groups on read, so re-emitting it here would only restore the retired alias.
    const surviving =
      (set?.ingredientGroups?.length || 0) > 0
        ? []
        : (set?.ingredients || []).filter((ing) => !isDeletedLegacy(ing));
    if (surviving.length > 0) next.ingredients = surviving;
    else delete next.ingredients;
    return next;
  };

  const stripSets = (sets) =>
    (sets || [])
      .map(stripSet)
      .filter(
        (set) =>
          (set.ingredientGroups?.length || set.ingredients?.length || 0) > 0 ||
          Object.keys(set.essences || {}).length > 0
      );

  // Only a group this strip emptied is residue. A group that arrived empty is authored data —
  // the reserved `role: 'failure'` group, and a non-terminal step's deliberately empty group —
  // so pruning it would turn a valid recipe into one missing a step's result group.
  const stripResultGroups = (groups) =>
    (groups || []).flatMap((group) => {
      const authored = (group?.results || []).length;
      const results = (group?.results || []).flatMap((result) =>
        stripResult(result, isDeletedLegacy)
      );
      if (authored > 0 && results.length === 0) return [];
      return [{ ...group, results }];
    });

  json.ingredientSets = stripSets(source?.ingredientSets);
  json.resultGroups = stripResultGroups(source?.resultGroups);
  // The flat top-level `results` alias is not re-emitted.

  // The STEP copies, rewritten by the same two helpers.
  if (Array.isArray(source?.steps)) {
    json.steps = source.steps.map((step) => ({
      ...step,
      ingredientSets: stripSets(step?.ingredientSets),
      resultGroups: stripResultGroups(step?.resultGroups),
    }));
  }

  const changed = recipeReferencesAnyComponent(source, ids);
  return { json, changed };
}

/**
 * What a delete of the selected components would actually do — the impact statement the bulk panel
 * renders BEFORE the GM arms the control, for a system resolving under `mode` — and the Crafting
 * Actions of `system` whose materials keep naming them, as `actions: [{ id, label }]`.
 */
export function describeComponentDeleteImpact(componentIds, recipes, mode, { system } = {}) {
  const ids = new Set(Array.from(componentIds || [], String).filter(Boolean));
  const rows = Array.isArray(recipes) ? recipes : [];

  let recipesRewritten = 0;
  let recipesDisabled = 0;

  if (ids.size > 0) {
    for (const recipe of rows) {
      if (!recipeReferencesAnyComponent(recipe, ids)) continue;
      recipesRewritten += 1;

      const before = typeof recipe?.toJSON === 'function' ? recipe.toJSON() : recipe;
      const { json } = stripComponentsFromRecipeJson(recipe, ids);
      if (before?.enabled !== false && recipeLostItsShape(json, mode)) recipesDisabled += 1;
    }
  }

  return {
    deletable: ids.size,
    deletableIds: [...ids],
    recipesRewritten,
    recipesDisabled,
    actions: ids.size > 0 ? actionsNamingComponents(system, ids) : [],
  };
}
