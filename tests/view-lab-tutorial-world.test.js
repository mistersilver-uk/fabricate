/** The tutorial videos' world loads through the real managers in every state a scene opens on. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { withTutorialState as withState } from './helpers/tutorialWorldState.js';
import {
  TUTORIAL_ALCHEMY,
  TUTORIAL_COOKERY,
  TUTORIAL_ITEMS,
  TUTORIAL_RECIPE_ID,
  TUTORIAL_SMITHING,
  TUTORIAL_SYSTEM_ID,
} from './view-lab/demo/tutorialNames.js';
import { buildTutorialActors, buildTutorialContent } from './view-lab/demo/tutorialWorld.js';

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
        [TUTORIAL_SMITHING.STEEL, 2],
        [TUTORIAL_SMITHING.LEATHER, 1],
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

test('the named state holds no components, and every kind its add menus tease', async () => {
  await withState('named', ({ systems, recipes }) => {
    const system = systems.getSystem(TUTORIAL_SYSTEM_ID);
    assert.equal(system.components.length, 0);
    assert.equal(recipes.getRecipes({}).length, 0);
    assert.equal(system.features.essences, true);
    assert.equal(system.requirements.currency.enabled, true);
    assert.equal(system.visibilityMode, 'knowledge');
  });
});

test('the cookbook teaches one of three recipes, and what it taught outlives it', async () => {
  const learnedBy = ([actor]) =>
    Object.keys(actor.getFlag('fabricate', 'fabricate.learnedRecipes') ?? {});
  const holds = ([actor], id) => actor.items.some((item) => item.uuid === `Item.${id}`);
  await withState('cookbook', ({ systems, actors }) => {
    const system = systems.getSystem(TUTORIAL_COOKERY.SYSTEM);
    const [book] = system.recipeItemDefinitions;
    assert.equal(system.visibilityMode, 'knowledge');
    assert.equal(book.recipeIds.length, 3);
    assert.deepEqual(
      [book.caps.learn.limitLearning, book.caps.learn.learnsAllowed, book.caps.learn.learnScope],
      [true, 1, 'perInstance']
    );
    assert.ok(holds(actors, TUTORIAL_COOKERY.BOOK));
    assert.deepEqual(learnedBy(actors), []);
  });
  await withState('returned', ({ actors }) => {
    assert.ok(!holds(actors, TUTORIAL_COOKERY.BOOK));
    assert.deepEqual(learnedBy(actors), [TUTORIAL_COOKERY.STEW_RECIPE]);
  });
});

test('the scroll is good for one craft, and its copy can delete itself', async () => {
  await withState('scroll', async ({ systems, actors }) => {
    const system = systems.getSystem(TUTORIAL_COOKERY.SYSTEM);
    const [scroll] = system.recipeItemDefinitions;
    assert.equal(system.visibilityMode, 'item');
    assert.deepEqual(scroll.recipeIds, [TUTORIAL_COOKERY.CHILLI_RECIPE]);
    assert.deepEqual([scroll.caps.item.maxUses, scroll.caps.item.whenSpent], [1, 'destroyed']);
    const held = () =>
      actors[0].items.filter((item) => item.uuid === `Item.${TUTORIAL_COOKERY.SCROLL}`);
    assert.equal(held().length, 1);
    await held()[0].delete();
    assert.equal(held().length, 0);
  });
});

test('each scene of the modes video resolves its recipes in its own mode', async () => {
  const modes = {
    undecided: 'simple',
    metals: 'routedByIngredients',
    owlbear: 'progressive',
    namedSword: 'iterative',
  };
  for (const [state, mode] of Object.entries(modes)) {
    await withState(state, ({ systems, recipes }) => {
      const [{ id }] = buildTutorialContent(state).systems;
      assert.equal(systems.getSystem(id).resolutionMode, mode);
      assert.equal(recipes.getRecipes({}).length, state === 'undecided' ? 0 : 1);
    });
  }
});

test('the woods share a biome with their task and event, and start with gathering off', () => {
  const { environments, gatheringConfig } = buildTutorialContent('woods');
  const [woods] = environments;
  for (const entry of [...gatheringConfig.tasks, ...gatheringConfig.events]) {
    assert.deepEqual(entry.biomes, woods.biomes);
  }
  assert.equal(buildTutorialContent('woods').systems[0].features.gathering, true);
  assert.equal(buildTutorialContent('unforaged').systems[0].features.gathering, false);
});

test('three things carry the Fire the bomb asks for, once the GM has said so', async () => {
  const burning = async (state) => {
    let found;
    await withState(state, ({ systems }) => {
      const { components } = systems.getSystem('tutorial-firecraft');
      found = components.filter((entry) => entry.essences?.['tut-fire'] > 0).length;
    });
    return found;
  };
  assert.deepEqual([await burning('kindled'), await burning('fuelled')], [3, 3]);
  assert.equal(await burning('unlit'), 0);
});

test('the regretted book has taught its one recipe, and the forgiven one has not', () => {
  const taught = (state) => {
    const [wren] = buildTutorialActors(buildTutorialContent(state), state);
    const book = wren.items.find((item) => item.uuid === `Item.${TUTORIAL_COOKERY.BOOK}`);
    assert.equal(wren.items.get(book.id), book);
    return book.getFlag('fabricate', 'fabricate.recipeItemLearning')?.learnedCount ?? 0;
  };
  assert.deepEqual([taught('regret'), taught('forgiven')], [1, 0]);
});

test('the borrowed hammer breaks on its second job and turns into a component', async () => {
  await withState('borrowed', ({ systems }) => {
    const system = systems.getSystem(TUTORIAL_SMITHING.SYSTEM);
    const [{ tools }] = buildTutorialContent('borrowed').systems;
    assert.equal(tools[0].breakage.maxUses, 2);
    assert.ok(
      system.components.some((entry) => entry.id === tools[0].onBreak.replacementComponentId)
    );
  });
});

test('the mending recipe turns the broken hammer back into the one that broke', async () => {
  await withState('mendable', ({ systems, recipes }) => {
    const [{ id, tools }] = buildTutorialContent('mendable').systems;
    const [hammer] = tools;
    const mend = recipes.getRecipes({}).find((entry) => entry.name === 'Mend the Hammer');
    assert.equal(mend.resultGroups[0].results[0].componentId, hammer.id);
    assert.ok(systems.getSystem(id).components.some((entry) => entry.id === hammer.id));
  });
  assert.equal(buildTutorialContent('unmended').recipes.length, 1, 'the GM writes it on camera');
});

test('a natural 1 breaks the hammer only once the GM has said so', async () => {
  const read = async (state) => {
    let found;
    await withState(state, ({ systems }) => {
      const { craftingCheck, toolBreakage } = systems.getSystem(TUTORIAL_SMITHING.SYSTEM);
      const { triggers } = craftingCheck.simple.checkBreakage;
      const breaks = triggers.map((trigger) => [trigger.condition.value, trigger.breakTools]);
      found = [
        toolBreakage?.authority === 'checkDriven',
        craftingCheck.consumption.breakToolsOnFail,
        breaks,
      ];
    });
    return found;
  };
  assert.deepEqual(await read('risky'), [true, true, [[1, true]]]);
  assert.deepEqual(await read('unrisked'), [false, false, []]);
});

test('each scene of the knowledge video opens in its own mode, with its own grants', async () => {
  const modes = {
    unshared: 'global',
    granted: 'restricted',
    holding: 'item',
    handedBack: 'item',
    souped: 'knowledge',
  };
  for (const [state, mode] of Object.entries(modes)) {
    await withState(state, ({ systems, recipes }) => {
      assert.equal(systems.getSystem(TUTORIAL_COOKERY.SYSTEM).visibilityMode, mode);
      const granted = recipes
        .getRecipes({})
        .filter((entry) => entry.access.characterIds.length > 0);
      const names = granted.map((entry) => entry.id);
      assert.deepEqual(names, state === 'granted' ? [TUTORIAL_COOKERY.CHILLI_RECIPE] : []);
    });
  }
});
