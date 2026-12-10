/**
 * The Property Macro Contract's context (`data-models` § Property Macro Contract), built once for
 * the essence and result runners, and the `iterative` member an iterative award adds per call.
 */

const pooled = (consumedItems) =>
  consumedItems.map(({ item, quantity, ingredient }) => ({ item, quantity, ingredient }));

/** The contract's eleven keys, in their shipped order, from the award's parts and its essences. */
export function buildPropertyMacroContext(
  {
    recipe,
    system,
    craftingActor,
    consumedItems,
    toolItems,
    checkResult = null,
    result,
    step = null,
  },
  { resolvedEssences, essenceSources }
) {
  return {
    recipe: recipe?.toJSON?.() || recipe,
    craftingSystem: system,
    craftingActor,
    ingredientPool: pooled(consumedItems),
    resolvedIngredients: pooled(consumedItems),
    resolvedTools: toolItems.map(({ item, tool }) => ({ item, tool })),
    resolvedEssences,
    essenceSources,
    checkResult,
    result: result?.toJSON?.() || result,
    step,
  };
}

/**
 * `{ iterative }` as a fresh copy, so no macro changes the run or another macro's view; `{}` with no
 * facts. Facts that cannot be copied are warned and answer `null`, so the caller skips only the
 * macro `macroUuid` and the award goes on.
 */
export function iterativeMember(facts, macroUuid = null) {
  if (!facts) return {};
  try {
    return { iterative: structuredClone(facts) };
  } catch (error) {
    console.warn(
      `Fabricate | The iterative facts could not be copied for property macro ${macroUuid}, so it was skipped`,
      error
    );
    return null;
  }
}
