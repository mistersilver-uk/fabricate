/**
 * The iterative smoke's one-recipe seed, shared by the rest, statuses and result-macro probes: an
 * ingot and a bar component (single creates, so no reply is read by position), a one-ingot recipe
 * awarding the bar when the step succeeds, and `ingotCount` ingots held by the crafter.
 */

/**
 * Seeds the recipe on `page`; answers `{ recipeId, itemIds, barComponentId, barName }`.
 * `names` is `{ ingotName, barName, recipeName }`.
 */
export async function seedIterativeRecipe(
  page,
  { crafterId, systemId, names, description, recipeBlock, ingotCount = 1 }
) {
  return await page.evaluate(
    async ({ crafterId, systemId, names, description, recipeBlock, ingotCount }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const types = [...(game.documentTypes?.Item ?? [])];
      const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
      const img = 'icons/commodities/metal/ingot-iron.webp';
      const create = async (name) => (await Item.createDocuments([{ name, type, img }]))[0];
      const ingot = await create(names.ingotName);
      const bar = await create(names.barName);
      const ingotId = (await csm.addItemFromUuid(systemId, ingot.uuid)).item.id;
      const barComponentId = (await csm.addItemFromUuid(systemId, bar.uuid)).item.id;
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: names.recipeName,
        description,
        craftingSystemId: systemId,
        img,
        ingredientSets: [
          {
            ingredientGroups: [
              {
                name: 'Ingot',
                options: [{ quantity: 1, match: { type: 'component', componentId: ingotId } }],
              },
            ],
          },
        ],
        resultGroups: [
          {
            name: 'Bar',
            producedWhen: [{ end: 'success', rules: [] }],
            results: [{ componentId: barComponentId, quantity: 1 }],
          },
        ],
        iterative: recipeBlock,
      });
      const held = Array.from({ length: ingotCount }, () => ({
        name: ingot.name,
        type,
        img,
        flags: { core: { sourceId: ingot.uuid } },
      }));
      await game.actors.get(crafterId).createEmbeddedDocuments('Item', held);
      return {
        recipeId: recipe.id,
        itemIds: [ingot.id, bar.id],
        barComponentId,
        barName: bar.name,
      };
    },
    { crafterId, systemId, names, description, recipeBlock, ingotCount }
  );
}
