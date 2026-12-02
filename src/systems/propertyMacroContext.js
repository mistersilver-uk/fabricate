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

/** `{ iterative }` as a fresh copy, so no macro changes the run or another macro's view; else `{}`. */
export const iterativeMember = (facts) => (facts ? { iterative: structuredClone(facts) } : {});
