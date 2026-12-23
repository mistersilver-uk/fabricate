/** The lab recipe `id` and its crafting system, or a thrown error naming the `state` needing it. */
export function recipeAndSystem(content, id, state) {
  const recipe = content.recipes.find((entry) => entry.id === id);
  const system = content.systems.find((entry) => entry.id === recipe?.craftingSystemId);
  if (!recipe || !system) throw new Error(`view lab: ${state} requires recipe ${id}`);
  return { recipe, system };
}
