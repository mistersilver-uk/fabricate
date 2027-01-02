/**
 * The summary phase's Tool read: the cheap-availability rule consults no Tool, so a
 * browse row asks `RecipeManager`, which owns Tool matching, once per (system, Tool) per pass.
 * Import-free, because the mounted-component harness copies what `CraftingListingBuilder` imports.
 */

/**
 * A per-pass probe over a recipe narrowed to its first step, the step the detail model's craft
 * button reads. It answers the sets whose Tools are all available, `[]` when none are, or `null`
 * when Tools rule nothing out or nothing could be asked (no source actor, no Tool seams).
 * An upper bound like the cheap rule: a Tool held only as one of the set's ingredients counts.
 * Its `missingBySet(stepRecipe)` answers, per set, the Tools that set still lacks as
 * `{ toolId, name, anyOf, together? }` (`together` when an alternative needs several Tools at once), reading the same per-pass Tool answers.
 *
 * @param {object} input
 * @param {object|null} input.recipeManager The pass's manager, a station view included.
 * @param {object[]} input.craftSources The crafting actor and its component sources.
 * @param {object|null} [input.craftingActor] The actor whose prerequisites gate a station's Tool.
 * @returns {((stepRecipe: object) => object[]|null) & {missingBySet: (stepRecipe: object) => object[][]}}
 */
export function createToolReadySetsProbe({ recipeManager, craftSources, craftingActor = null }) {
  const sources = Array.isArray(craftSources) ? craftSources.filter(Boolean) : [];
  if (
    sources.length === 0 ||
    typeof recipeManager?.getToolsForSet !== 'function' ||
    typeof recipeManager?.resolveToolStates !== 'function'
  ) {
    return Object.assign(() => null, { missingBySet: () => [] });
  }

  const statusByKey = new Map();
  const toolStatus = (recipe, tool) => {
    const toolId = String(tool?.id ?? '');
    // A group's or a bundle's id repeats across recipes naming other Tools, so only a Tool is cached.
    const isTool = toolId && !tool?.alternatives && !tool?.allOf;
    const key = isTool ? `${recipe?.craftingSystemId ?? ''}\u{0}${toolId}` : null;
    if (key !== null && statusByKey.has(key)) return statusByKey.get(key);
    const [state] = recipeManager.resolveToolStates(recipe, [tool], sources, {
      primaryActor: craftingActor,
    });
    const status = {
      available: state?.available === true,
      toolId: toolId || null,
      name: String(state?.name ?? tool?.name ?? '').trim(),
      anyOf: Array.isArray(tool?.alternatives),
      ...(tool?.alternatives?.some((option) => Array.isArray(option?.allOf)) && { together: true }),
    };
    if (key !== null) statusByKey.set(key, status);
    return status;
  };
  const missingTools = (stepRecipe, set) =>
    recipeManager
      .getToolsForSet(stepRecipe, set)
      .map((tool) => toolStatus(stepRecipe, tool))
      .filter((status) => !status.available)
      .map(({ toolId, name, anyOf, together }) => ({
        toolId,
        name,
        anyOf,
        ...(together && { together }),
      }));
  const setsOf = (stepRecipe) =>
    Array.isArray(stepRecipe?.ingredientSets) ? stepRecipe.ingredientSets : [];

  const probe = (stepRecipe) => {
    const sets = setsOf(stepRecipe);
    if (sets.length === 0) return missingTools(stepRecipe, null).length === 0 ? null : [];
    const ready = sets.filter((set) => missingTools(stepRecipe, set).length === 0);
    return ready.length === sets.length ? null : ready;
  };
  const missingBySet = (stepRecipe) => {
    const sets = setsOf(stepRecipe);
    return (sets.length === 0 ? [null] : sets).map((set) => missingTools(stepRecipe, set));
  };
  return Object.assign(probe, { missingBySet });
}

/**
 * The probe as one read per recipe: `{ toolReadySets, missingTools }`, where `missingTools` holds
 * what each set lacks only when no set has all its Tools, since only then does a row name a Tool.
 *
 * @param {Parameters<typeof createToolReadySetsProbe>[0]} input
 * @returns {(stepRecipe: object) => {toolReadySets: object[]|null, missingTools: object[][]|null}}
 */
export function createToolReadinessProbe(input) {
  const probe = createToolReadySetsProbe(input);
  return (stepRecipe) => {
    const toolReadySets = probe(stepRecipe);
    const blocked = Array.isArray(toolReadySets) && toolReadySets.length === 0;
    return { toolReadySets, missingTools: blocked ? probe.missingBySet(stepRecipe) : null };
  };
}
