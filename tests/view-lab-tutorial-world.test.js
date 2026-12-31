/** The tutorial videos' world loads through the real managers in every state a scene opens on. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import { RecipeManager } from '../src/systems/RecipeManager.js';

import {
  buildTutorialActors,
  buildTutorialContent,
  buildTutorialSettings,
  TUTORIAL_ALCHEMY,
  TUTORIAL_ITEMS,
  TUTORIAL_RECIPE_ID,
  TUTORIAL_SMITHING,
  TUTORIAL_SYSTEM_ID,
} from './view-lab/demo/tutorialWorld.js';
import { installFoundryShim } from './view-lab/foundry/installFoundryShim.js';
import { buildDocumentIndex } from './view-lab/world/labActors.js';

/** Boot the managers over one state and hand them to `check`. */
async function withState(state, check) {
  const content = buildTutorialContent(state);
  const actors = buildTutorialActors(content, state);
  const documents = buildDocumentIndex(content, actors);
  const shim = installFoundryShim({
    seed: 1,
    actorList: actors,
    scenes: [],
    settings: buildTutorialSettings(content, actors),
    i18n: { localize: (key) => key, format: (key) => key },
    worldTime: 0,
    documents,
  });
  try {
    const systems = new CraftingSystemManager();
    await systems.initialize();
    const recipes = new RecipeManager({ getCraftingSystemManager: () => systems });
    await recipes.initialize();
    await check({ systems, recipes, documents, actors });
  } finally {
    shim.restore();
  }
}

test('the crafted state holds one enabled recipe the character can afford', async () => {
  await withState('crafted', ({ systems, recipes, actors }) => {
    assert.equal(systems.getSystem(TUTORIAL_SYSTEM_ID)?.resolutionMode, 'simple');
    const recipe = recipes.getRecipe(TUTORIAL_RECIPE_ID);
    assert.equal(recipe?.enabled, true);
    const [option] = recipe.ingredientSets[0].ingredientGroups[0].options;
    assert.equal(option.componentId, TUTORIAL_ITEMS.HERB);
    const held = actors[0].items.find((item) => item.uuid === `Item.${TUTORIAL_ITEMS.HERB}`);
    assert.ok(held.system.quantity >= option.quantity);
  });
});

test('the fresh state has no system, and every Item to drag in', async () => {
  await withState('fresh', ({ systems, documents }) => {
    assert.equal(systems.getSystems().length, 0);
    for (const id of Object.values(TUTORIAL_ITEMS)) assert.ok(documents.has(`Item.${id}`));
  });
});

test('the brewing check starts switched off, and a failed roll gives only the vial back', async () => {
  const checkIn = ({ systems }) => systems.getSystem(TUTORIAL_SYSTEM_ID).craftingCheck;
  const failureSetIn = ({ recipes }) =>
    recipes.getRecipe(TUTORIAL_RECIPE_ID).resultGroups.find((group) => group.role === 'failure');
  await withState('uncheckedBrew', (world) => {
    assert.equal(checkIn(world).enabled, false);
    assert.ok(checkIn(world).simple.rollFormula, 'the check is ready made');
    assert.ok(!failureSetIn(world));
  });
  await withState('rolledBrew', (world) => {
    assert.equal(checkIn(world).enabled, true);
    assert.deepEqual(
      failureSetIn(world).results.map((result) => result.componentId),
      [TUTORIAL_ITEMS.VIAL]
    );
  });
});

test('every scene with a system offers essence and currency beside components', async () => {
  for (const state of ['crafted', 'unwritten', 'unforged', 'salvageable']) {
    await withState(state, (world) => {
      const [{ id }] = buildTutorialContent(state).systems;
      const live = world.systems.getSystem(id);
      assert.equal(live.features.essences, true);
      assert.ok(live.essenceDefinitions.length > 0);
      assert.equal(live.requirements.currency.enabled, true);
    });
  }
});

test('each success of the forging roll leads to its own result set, and a botch to none', async () => {
  await withState('forge', (world) => {
    const system = world.systems.getSystem(TUTORIAL_SMITHING.SYSTEM);
    assert.equal(system.resolutionMode, 'routedByCheck');
    const { resultGroups } = world.recipes.getRecipe(TUTORIAL_SMITHING.FORGE_RECIPE);
    const routed = resultGroups.flatMap((group) => group.checkOutcomeIds);
    const successes = system.craftingCheck.routed.fixedOutcomes.filter((tier) => tier.success);
    assert.deepEqual(new Set(routed), new Set(successes.map((tier) => tier.id)));
  });
  await withState('unforged', (world) => {
    assert.equal(world.systems.getSystem(TUTORIAL_SMITHING.SYSTEM).resolutionMode, 'simple');
  });
});

test('the secret recipes can be brewed, and only one of the scenes rolls for them', async () => {
  const alchemyIn = ({ systems }) => systems.getSystem(TUTORIAL_ALCHEMY.SYSTEM);
  for (const state of ['secrets', 'uncheckedSecrets', 'rolledSecrets']) {
    await withState(state, (world) => {
      const system = alchemyIn(world);
      assert.equal(system.resolutionMode, 'alchemy');
      assert.equal(system.alchemy.learnOnCraft, true);
      assert.equal(system.craftingCheck.enabled === true, state === 'rolledSecrets');
      for (const id of [TUTORIAL_ALCHEMY.FIRE_RECIPE, TUTORIAL_ALCHEMY.SLEEP_RECIPE]) {
        assert.equal(world.recipes.getRecipe(id)?.enabled, true);
      }
    });
  }
  await withState('unwritten', (world) => {
    assert.equal(alchemyIn(world).resolutionMode, 'simple');
    assert.ok(!world.recipes.getRecipe(TUTORIAL_ALCHEMY.FIRE_RECIPE));
  });
});

test('the sword salvages in one state and has nothing set up in the other', async () => {
  const swordIn = ({ systems }) =>
    systems
      .getSystem(TUTORIAL_SMITHING.SYSTEM)
      .components.find((entry) => entry.id === TUTORIAL_SMITHING.SWORD);
  await withState('salvageable', (world) => {
    const { salvage } = swordIn(world);
    assert.equal(salvage.enabled, true);
    assert.deepEqual(
      salvage.resultGroups[0].results.map((result) => [result.componentId, result.quantity]),
      [
        [TUTORIAL_SMITHING.STEEL, 1],
        [TUTORIAL_SMITHING.LEATHER, 2],
      ]
    );
  });
  await withState('unsalvaged', (world) => {
    const { salvage } = swordIn(world);
    assert.notEqual(salvage?.enabled, true);
    assert.equal(salvage?.resultGroups?.length ?? 0, 0);
  });
});

test('a rolled sword gives back something worse when the roll is botched', async () => {
  await withState('rolled', ({ systems }) => {
    const system = systems.getSystem(TUTORIAL_SMITHING.SYSTEM);
    assert.equal(system.salvageResolutionMode, 'routed');
    const { salvage } = system.components.find((entry) => entry.id === TUTORIAL_SMITHING.SWORD);
    const { fixedOutcomes } = system.salvageCraftingCheck.routed;
    const yieldOf = (success) => {
      const { name } = fixedOutcomes.find((outcome) => outcome.success === success);
      const group = salvage.resultGroups.find((entry) => entry.id === salvage.outcomeRouting[name]);
      return group.results.map((result) => result.componentId);
    };
    assert.deepEqual(yieldOf(true), [TUTORIAL_SMITHING.STEEL, TUTORIAL_SMITHING.LEATHER]);
    assert.deepEqual(yieldOf(false), [TUTORIAL_SMITHING.SCRAP]);
  });
});

test('items awarded after others are used up keep ids of their own', async () => {
  const [actor] = buildTutorialActors(buildTutorialContent('rolled'), 'rolled');
  const [first] = await actor.createEmbeddedDocuments('Item', [{ name: 'First' }]);
  await actor.items.find((item) => item.id !== first.id).delete();
  const [second] = await actor.createEmbeddedDocuments('Item', [{ name: 'Second' }]);
  assert.notEqual(second.id, first.id);
});

test('an unknown state is refused by name', () => {
  assert.throws(() => buildTutorialContent('nope'), /no tutorial state "nope"/);
});
