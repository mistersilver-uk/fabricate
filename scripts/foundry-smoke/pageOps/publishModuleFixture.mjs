/**
 * The publish-module smoke's authoring-world fixture: two crafting systems over world Items, a
 * recipe each, and a realm carrying a scene mapping the install world cannot resolve. `second`
 * edits it into the module's next version.
 */

const IMG = 'icons/commodities/metal/ingot-iron.webp';

/** The page handle `seedPublishFixture` records each created id on as it goes. */
const SEEDED = '__fabricateSmokePublishFixture';

/** What `seedPublishFixture` fills: ids by fixture key, and every created id for removal. */
export function emptyPublishFixture() {
  return {
    systemIds: {},
    itemIds: {},
    componentIds: {},
    realmId: null,
    createdItemIds: [],
    recipeIds: [],
  };
}

/**
 * Create the fixture's Items, systems, recipes and realm, recording each id into `made` (from
 * {@link emptyPublishFixture}) as it is created, so a seed that throws part-way still names what
 * it made. `made` carries `systemIds`, `itemIds` and `componentIds` by fixture key, `realmId`, and
 * every created id for `removePublishFixture`.
 */
export async function seedPublishFixture(page, fixture, made) {
  try {
    await page.evaluate(
      async ({ systems, realm, img, handle, made }) => {
        const csm = game.fabricate.getCraftingSystemManager();
        const rm = game.fabricate.getRecipeManager();
        globalThis[handle] = made;
        for (const [key, spec] of Object.entries(systems)) {
          const system = await csm.createSystem({ name: spec.name, description: `${spec.name}.` });
          made.systemIds[key] = system.id;
          for (const name of spec.components) {
            const [item] = await Item.createDocuments([{ name, type: 'loot', img }]);
            made.itemIds[name] = item.id;
            made.createdItemIds.push(item.id);
            const added = await csm.addItemFromUuid(system.id, item.uuid);
            made.componentIds[name] = added.item.id;
          }
          const { recipe } = spec;
          const createdRecipe = await rm.createRecipe(
            {
              craftingSystemId: system.id,
              name: recipe.name,
              img,
              description: `${recipe.name}.`,
              ingredientSets: [
                {
                  name: 'Stock',
                  ingredientGroups: [
                    {
                      name: recipe.ingredient,
                      options: [
                        {
                          quantity: recipe.quantity,
                          match: {
                            type: 'component',
                            componentId: made.componentIds[recipe.ingredient],
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
              resultGroups: [
                {
                  name: recipe.result,
                  results: [{ componentId: made.componentIds[recipe.result], quantity: 1 }],
                },
              ],
            },
            { allowIncomplete: true, notify: false }
          );
          if (createdRecipe?.id) made.recipeIds.push(createdRecipe.id);
        }
        const created = await game.fabricate.getGatheringRealmStore().create({
          name: realm.name,
          enabled: true,
          sceneMappings: realm.sceneMappings,
        });
        made.realmId = created.id;
      },
      { systems: fixture.systems, realm: fixture.realm, img: IMG, handle: SEEDED, made }
    );
  } finally {
    const recorded = await page
      .evaluate((handle) => globalThis[handle] ?? null, SEEDED)
      .catch(() => null);
    if (recorded) Object.assign(made, recorded);
  }
  return made;
}

/**
 * Delete what `seedPublishFixture` made, and the Publication Record entry, tolerating absences.
 * Only in the world `worldId`: the install world holds the same system ids, which are not the
 * fixture's to delete. Answers whether the page was in that world.
 */
export async function removePublishFixture(page, made, moduleId, worldId) {
  return await page.evaluate(
    async ({ made, moduleId, worldId }) => {
      if (game.world?.id !== worldId) return false;
      const csm = game.fabricate.getCraftingSystemManager();
      for (const id of Object.values(made.systemIds)) await csm.deleteSystem(id).catch(() => {});
      if (made.realmId) {
        await game.fabricate
          .getGatheringRealmStore()
          .delete(made.realmId)
          .catch(() => {});
      }
      const ids = made.createdItemIds.filter((id) => game.items.has(id));
      if (ids.length > 0) await Item.deleteDocuments(ids);
      const records = foundry.utils.deepClone(game.settings.get('fabricate', 'publications') ?? {});
      delete records[moduleId];
      await game.settings.set('fabricate', 'publications', records);
      return true;
    },
    { made, moduleId, worldId }
  );
}

/**
 * Edit the authoring world into a later version of the module. `changedComponent` rewrites a
 * component's description; `sharedComponent` gives a second system the same component, which moves
 * its Item to the shared pack and changes both systems' packaged content.
 */
export async function applyPublishEdit(page, made, edit) {
  await page.evaluate(
    async ({ made, edit }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const { changedComponent, sharedComponent } = edit;
      if (changedComponent) {
        await csm.updateItem(
          made.systemIds[changedComponent.system],
          made.componentIds[changedComponent.name],
          { description: changedComponent.description }
        );
      }
      if (sharedComponent) {
        const item = game.items.get(made.itemIds[sharedComponent.name]);
        await csm.addItemFromUuid(made.systemIds[sharedComponent.into], item.uuid);
      }
    },
    { made, edit }
  );
}
