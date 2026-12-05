/**
 * The parity capture's seeded Ritual Circle, run through the real crafting managers with Foundry's
 * documents stubbed: G22 records its Crafting › Validation report as clean (issue 3205), which
 * holds only while `evaluateSystemValidation` finds no issue of any severity there.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

/** Install the managers and the Item, Actor and uuid globals `seedOtherSystems` reaches. */
async function seedWorld() {
  installFoundryEnv();
  const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
  const { RecipeManager } = await import('../src/systems/RecipeManager.js');
  const pair = {};
  pair.recipeManager = new RecipeManager({ getCraftingSystemManager: () => pair.systemManager });
  pair.systemManager = new CraftingSystemManager(pair.recipeManager);
  const items = new Map();
  const item = (data) => {
    const uuid = `Item.parity${items.size + 1}`;
    const made = { ...data, id: uuid.slice(5), uuid, toObject: () => structuredClone(data) };
    items.set(uuid, made);
    return made;
  };
  Object.assign(globalThis, {
    Item: { createDocuments: async (list) => list.map(item) },
    fromUuid: async (uuid) => items.get(uuid) ?? null,
    fromUuidSync: (uuid) => items.get(uuid) ?? null,
  });
  Object.assign(globalThis.game, {
    documentTypes: { Item: ['base', 'loot'] },
    actors: Object.assign([], { get: () => ({ createEmbeddedDocuments: async () => [] }) }),
    items: { get: (id) => items.get(`Item.${id}`) },
  });
  Object.assign(globalThis.game.fabricate, {
    getCraftingSystemManager: () => pair.systemManager,
    getRecipeManager: () => pair.recipeManager,
  });
  return pair;
}

test('the seeded Ritual Circle validates with no issue of any severity', async () => {
  const { systemManager, recipeManager } = await seedWorld();
  const { seedOtherSystems } = await import('../scripts/foundry-smoke/parity/world.mjs');
  const { evaluateSystemValidation } = await import('../src/systems/systemValidation.js');
  const { ritualId, wardRecipeId } = await seedOtherSystems({ actorId: 'akra' });
  const system = systemManager.getSystem(ritualId);
  const recipes = recipeManager.getRecipes({ craftingSystemId: ritualId });
  assert.equal(system.resolutionMode, 'iterative');
  assert.deepEqual(
    recipes.map((recipe) => [recipe.id, recipe.enabled]),
    [[wardRecipeId, true]]
  );
  assert.equal(system.components.length, 3);
  const validate = (seeded) =>
    evaluateSystemValidation(seeded, { recipes, components: seeded.components, environments: [] });
  const report = validate(system);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.counts, { critical: 0, warning: 0, info: 0, blockers: 0 });
  // The same evaluation does read the ward: without a check formula its rolling Chant is blocked, on
  // the action and on the recipe that allows it.
  const routed = { ...system.craftingCheck.routed, rollFormula: '' };
  const broken = validate({ ...system, craftingCheck: { ...system.craftingCheck, routed } });
  assert.deepEqual(
    broken.issues.map((issue) => [issue.code, issue.entityKind, issue.entityId]),
    [
      ['iterativeActionCheckUnavailable', 'action', 'chant'],
      ['iterativeCheckUnavailable', 'recipe', wardRecipeId],
    ]
  );
});
