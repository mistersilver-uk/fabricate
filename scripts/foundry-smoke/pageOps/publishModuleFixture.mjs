/**
 * The publish-module smoke's authoring-world fixture: two crafting systems over world Items, a
 * recipe each, and a realm carrying a scene mapping the install world cannot resolve. `second`
 * edits it into the module's next version.
 */

const IMG = 'icons/commodities/metal/ingot-iron.webp';

/**
 * Create the fixture's Items, systems, recipes and realm. Answers what the walk reads back:
 * `systemIds` and `itemIds` by fixture key, `realmId`, and every created id for `removePublishFixture`.
 */
export async function seedPublishFixture(page, fixture) {
  return await page.evaluate(
    async ({ systems, realm, img }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const rm = game.fabricate.getRecipeManager();
      const made = {
        systemIds: {},
        itemIds: {},
        componentIds: {},
        realmId: null,
        createdItemIds: [],
      };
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
        await rm.createRecipe(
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
      }
      const created = await game.fabricate.getGatheringRealmStore().create({
        name: realm.name,
        enabled: true,
        sceneMappings: realm.sceneMappings,
      });
      made.realmId = created.id;
      return made;
    },
    { systems: fixture.systems, realm: fixture.realm, img: IMG }
  );
}

/** Delete what `seedPublishFixture` made, and the Publication Record entry, tolerating absences. */
export async function removePublishFixture(page, made, moduleId) {
  await page.evaluate(
    async ({ made, moduleId }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      for (const id of Object.values(made.systemIds)) await csm.deleteSystem(id).catch(() => {});
      await game.fabricate
        .getGatheringRealmStore()
        .delete(made.realmId)
        .catch(() => {});
      const ids = made.createdItemIds.filter((id) => game.items.has(id));
      if (ids.length > 0) await Item.deleteDocuments(ids);
      const records = foundry.utils.deepClone(game.settings.get('fabricate', 'publications') ?? {});
      delete records[moduleId];
      await game.settings.set('fabricate', 'publications', records);
    },
    { made, moduleId }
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
