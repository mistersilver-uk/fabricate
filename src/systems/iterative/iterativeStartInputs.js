/**
 * What a step start's consumption feeds its starting-counter contributions: one row per component
 * option the consumption plan uses, in first-use order. Tag, essence and currency options, and an
 * option that consumed no units, feed none.
 */

/** `[{ componentId, units, override }]` from a consumption plan's `{ quantity, ingredient }` rows. */
export function consumedStartUnits(plan) {
  const rows = new Map();
  for (const { quantity, ingredient } of Array.isArray(plan) ? plan : []) {
    if (ingredient?.match?.type !== 'component') continue;
    const held = rows.get(ingredient) ?? {
      componentId: ingredient.match.componentId,
      units: 0,
      override: ingredient.startingCounterRules ?? null,
    };
    rows.set(ingredient, { ...held, units: held.units + (Number(quantity) || 0) });
  }
  return [...rows.values()].filter((row) => row.units > 0);
}

/** The step-start inputs a stage preparation supplies: `{ consumed }`. */
export const iterativeStartInputs = (prepared) => ({
  consumed: consumedStartUnits(prepared?.craftSelection?.plan),
});
