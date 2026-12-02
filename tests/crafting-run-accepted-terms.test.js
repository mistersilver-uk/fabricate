/** A begun crafting run keeps the terms it accepted, and an import prune does not destroy it. */
import assert from 'node:assert/strict';
import test, { describe } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { evaluatePreparedCraftingCheck } from '../src/systems/checkRoll.js';
import { CompendiumImporter } from '../src/systems/CompendiumImporter.js';
import { isRunRecord } from '../src/systems/resultMacroTrust.js';
import {
  ACTION_DIFFICULTY_TIER_ID,
  activeRunRecipeIds,
  recipeWithDifficulty,
  resolveRunRecipe,
  withAcceptedCraftingCheck,
} from '../src/systems/runTerms.js';

import { createPersistedCraftingHistory } from './helpers/journal-fixtures.js';

const execute = (context, requestId) =>
  context.engine.executeVersionedStage({
    viewer: context.gm,
    actor: context.actor,
    componentSourceActors: context.sources,
    runId: context.runId,
    expectedRevision: context.manager().getRun(context.actor, context.runId).runRevision,
    requestId,
    executionGrant: 'grant',
  });

/** The world `RecipeManager` as the importer drives it: merge-and-rebuild updates, real deletes,
 * and the targeted run prune `cleanupOrphanedRecipeFlags` runs for the ids it names. */
function worldRecipes(context, provenance) {
  const store = new Map([
    [context.recipe.id, { ...context.recipe.toJSON(), importSource: provenance }],
  ]);
  return {
    getRecipe: (id) => (store.has(id) ? Recipe.fromJSON(store.get(id)) : null),
    getRecipes: ({ craftingSystemId } = {}) =>
      [...store.values()]
        .filter(
          (data) => craftingSystemId === undefined || data.craftingSystemId === craftingSystemId
        )
        .map((data) => Recipe.fromJSON(data)),
    createRecipe: async (data) => store.set(data.id, structuredClone(data)),
    updateRecipe: async (id, data) =>
      store.set(id, { ...store.get(id), ...structuredClone(data), id }),
    deleteRecipe: async (id) => store.delete(id),
    cleanupOrphanedRecipeFlags: ({ removedRecipeIds }) =>
      context.manager().removeRunsForRecipes(removedRecipeIds),
    notifyRecipesChanged: () => {},
    save: async () => {},
  };
}

/** Reinstall the fixture's pack over the world, shipping `recipes`, wired as `composeServices` is. */
async function reinstall(context, recipes) {
  const provenance = { systemId: context.system.id, importedAt: 1 };
  const recipeManager = worldRecipes(context, provenance);
  const systems = {
    getSystems: () => [context.system],
    updateSystem: async (id, data) => ({ ...data, id }),
  };
  const importer = new CompendiumImporter(systems, recipeManager, {
    resolveExternalUuid: async () => null,
    activeRunRecipeIds: () => activeRunRecipeIds(context.manager(), game.actors),
  });
  const summary = await importer.importFromPackData(
    {
      system: { id: context.system.id, name: context.system.name, components: [] },
      recipes: recipes(context.recipe.toJSON()),
    },
    { overwriteExisting: true }
  );
  context.engine.recipeManager.getRecipe = recipeManager.getRecipe;
  return { summary, recipeManager };
}

/** A `Roll` that rolls 10 on every die and reads `@` paths from the roll data it was built with. */
function installTenRoll() {
  const saved = globalThis.Roll;
  const resolve = (formula, data) =>
    String(formula).replaceAll(/@([\w.]+)/g, (_match, path) =>
      String(path.split('.').reduce((value, key) => value?.[key], data) ?? 0)
    );
  Object.assign(globalThis, {
    Roll: class {
      total = 0;

      constructor(formula, data = {}) {
        this.formula = formula;
        this.data = data;
        this.dice = [];
      }
      static replaceFormulaData(formula, data) {
        return resolve(formula, data);
      }
      static validate() {
        return true;
      }
      async evaluate() {
        this.total = resolve(this.formula, this.data)
          .split('+')
          .reduce((sum, term) => sum + (term.includes('d') ? 10 : Number(term)), 0);
        return this;
      }
    },
  });
  return () => Object.assign(globalThis, { Roll: saved });
}

test('a begun run persists its accepted terms: the recipe and the system crafting check', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    drive: async () => ({}),
  });

  assert.equal(fixture.armedRecord.termsSnapshot.recipe.id, 'historical-recipe');
  assert.deepEqual(
    fixture.armedRecord.termsSnapshot.recipe.steps[0].resultGroups[0].results.map(
      (result) => result.quantity
    ),
    [1]
  );
  assert.deepEqual(fixture.armedRecord.termsSnapshot.craftingCheck, {
    simple: { rollFormula: '1d20' },
  });
});

test('a begun timed run resolves with its original result groups after an import overwrites them', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    drive: async (context) => {
      const { summary, recipeManager } = await reinstall(context, (shipped) => {
        shipped.steps[0].resultGroups = [
          {
            id: 'outputs-new',
            results: [{ id: 'result-new', componentId: 'award-stage-0', quantity: 9 }],
          },
        ];
        return [shipped];
      });
      game.time.worldTime += 60;
      const resolved = await execute(context, 'finish');
      const live = recipeManager.getRecipe(context.recipe.id).getExecutionSteps()[0]
        .resultGroups[0].id;
      return { summary, resolved, live };
    },
  });

  assert.equal(fixture.summary.recipes.imported, 1);
  assert.equal(fixture.live, 'outputs-new', 'the world now holds the overwritten recipe');
  assert.equal(fixture.resolved.success, true, JSON.stringify(fixture.resolved));
  assert.equal(fixture.record.status, 'succeeded');
  assert.deepEqual(
    fixture.record.steps[0].createdResults.map((result) => result.quantity),
    [1]
  );
  assert.equal(fixture.record.termsSnapshot, undefined, 'history does not keep the accepted terms');
});

test('a begun run survives an import of a pack that no longer ships its recipe', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    drive: async (context) => {
      const { summary, recipeManager } = await reinstall(context, () => []);
      const survived = Boolean(context.manager().getActiveRun(context.actor, context.runId));
      game.time.worldTime += 60;
      const resolved = survived ? await execute(context, 'finish') : null;
      return {
        summary,
        survived,
        kept: Boolean(recipeManager.getRecipe(context.recipe.id)),
        resolved,
      };
    },
  });

  assert.deepEqual(fixture.summary.orphans, [
    {
      recipeId: 'historical-recipe',
      recipeName: 'Recorded tonic',
      disposition: 'reported',
      reason: 'activeRuns',
    },
  ]);
  assert.equal(fixture.summary.recipes.pruned, 0);
  assert.equal(fixture.kept, true, 'the prune is deferred while the run is active');
  assert.equal(fixture.survived, true, 'the run and its consumed inputs are not discarded');
  assert.equal(fixture.resolved.success, true, JSON.stringify(fixture.resolved));
  assert.equal(fixture.record.status, 'succeeded');
});

test("the accepted check config is rolled with the live actor's ability modifier", async () => {
  let mod = 1;
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    prepare: ({ system, actor }) => {
      system.craftingCheck = { simple: { rollFormula: '1d20 + @abilities.str.mod', dc: 12 } };
      actor.getRollData = () => ({ abilities: { str: { mod } } });
    },
    drive: async (context) => {
      context.system.craftingCheck = { simple: { rollFormula: '1d4', dc: 30 } };
      mod = 4;
      game.time.worldTime += 60;
      const restore = installTenRoll();
      try {
        const descriptor = await context.engine.describeVersionedStageCheck({
          actor: context.actor,
          componentSourceActors: context.sources,
          runId: context.runId,
          preparationGrant: 'grant',
          requestId: 'describe',
        });
        const evaluated = await evaluatePreparedCraftingCheck(
          descriptor.privateEvaluation,
          context.actor,
          {}
        );
        return { descriptor, evaluated };
      } finally {
        restore();
      }
    },
  });

  assert.equal(
    fixture.descriptor.privateEvaluation.rollFormula,
    '1d20 + @abilities.str.mod',
    'the accepted formula, not the live one'
  );
  assert.equal(
    fixture.evaluated.data.total,
    14,
    'the die plus the modifier the actor has at roll time'
  );
  assert.equal(fixture.evaluated.success, true, 'graded against the accepted DC');
});

test('a run begun before accepted terms existed still resolves against the live recipe', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    drive: async (context) => {
      context.steps[0].resultGroups = [
        {
          id: 'outputs-live',
          results: [{ id: 'result-live', componentId: 'award-stage-0', quantity: 2 }],
        },
      ];
      game.time.worldTime += 60;
      return { resolved: await execute(context, 'finish') };
    },
  });

  assert.equal(
    fixture.armedRecord.termsSnapshot,
    undefined,
    'a recipe that cannot serialize itself snapshots nothing'
  );
  assert.equal(fixture.resolved.success, true, JSON.stringify(fixture.resolved));
  assert.deepEqual(
    fixture.record.steps[0].createdResults.map((result) => result.quantity),
    [2]
  );
});

const stageCall = (context, operation, extra) =>
  context.engine[operation]({
    viewer: context.gm,
    actor: context.actor,
    componentSourceActors: context.sources,
    runId: context.runId,
    expectedRevision: context.manager().getRun(context.actor, context.runId).runRevision,
    executionGrant: 'grant',
    ...extra,
  });

test('the journal offers a begun run only the routes it accepted after an import re-ids them', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 2,
    recipeModel: true,
    drive: async (context) => {
      await reinstall(context, (shipped) => {
        shipped.steps[1].ingredientSets = [
          { id: 'live-route', name: 'Live route', ingredientGroups: [] },
        ];
        return [shipped];
      });
      game.time.worldTime += 60;
      const first = await execute(context, 'stage-0');
      const offered = context
        .project()
        .activeRuns[0].currentStep.selectionAvailability.routes.map((route) => route.id);
      const begun = await stageCall(context, 'beginVersionedStage', {
        selectionPlan: { selectedIngredientSetId: offered[0] ?? null },
        requestId: 'begin-1',
      });
      game.time.worldTime += 60;
      const second = begun.success ? await execute(context, 'stage-1') : null;
      return { first, offered, begun, second };
    },
  });

  assert.equal(fixture.first.success, true, JSON.stringify(fixture.first));
  assert.deepEqual(
    fixture.offered,
    ['next-route'],
    'the card offers the accepted route, not the live one'
  );
  assert.equal(fixture.begun.success, true, JSON.stringify(fixture.begun));
  assert.equal(fixture.second?.success, true, JSON.stringify(fixture.second));
  assert.equal(fixture.record.status, 'succeeded');
});

test('cancelling a started run after an overwrite refunds through the accepted recipe', async () => {
  const fixture = await createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    stubCurrencySettlement: true,
    drive: async (context) => {
      await reinstall(context, (shipped) => [{ ...shipped, name: 'Renamed tonic' }]);
      const refunds = [];
      context.engine._refundCraftCurrency = async (_actor, recipe, spends) => {
        refunds.push({ name: recipe.name, spends });
        return { valid: true, groups: spends.map(() => ({ refunded: true })) };
      };
      const cancelled = await stageCall(context, 'cancelVersionedRun', { requestId: 'cancel' });
      return { cancelled, refunds };
    },
  });

  assert.equal(fixture.cancelled.success, true, JSON.stringify(fixture.cancelled));
  assert.deepEqual(fixture.refunds, [
    { name: 'Recorded tonic', spends: [{ unit: 'gp', amount: 2 }] },
  ]);
});

test('an active workpiece keeps its accepted iterative terms but reads roll data live', async () => {
  const { iterativeCommandWorld } = await import('./helpers/iterativeCommandWorld.js');
  const world = iterativeCommandWorld();
  world.system.iterative.actions.push({
    id: 'temper',
    label: 'Temper',
    categories: [],
    usesSession: false,
    availability: { combine: 'all', rules: [] },
    costs: [],
    check: 'none',
    effects: [
      {
        id: 'skilled',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'fuel' },
        op: 'set',
        amount: '@skill',
      },
    ],
  });
  assert.equal((await world.start()).success, true);
  const counter = (id) => world.stepState().counters.find((row) => row.counterId === id).value;
  world.system.iterative.actions[0].effects[0].amount = '3';
  world.recipe.steps[0].iterative.success = [];
  await world.take('stoke');
  assert.equal(counter('heat'), 1, 'the live library edit changes no begun workpiece');
  world.actor.getRollData = () => ({ skill: 7 });
  await world.take('temper');
  assert.equal(counter('fuel'), 7, 'roll data is read from the live actor');
});

test('a difficulty view keeps the terms recipe whole and only its own accepted tiers grow', () => {
  const craftingCheck = {
    routed: { type: 'relative', dc: 10, tiers: [{ id: 'tier-easy', name: 'Easy', dc: 8 }] },
  };
  const run = {
    recipeId: 'r',
    termsSnapshot: { recipe: { id: 'r', name: 'R', checkTierId: 'tier-easy' }, craftingCheck },
  };
  const recipe = resolveRunRecipe(run, null);
  const system = { id: 's', craftingCheck: null };
  const tier = recipeWithDifficulty(recipe, { tierId: 'tier-easy', custom: null });
  assert.ok(tier instanceof Recipe);
  assert.equal(tier.checkTierId, 'tier-easy');
  const none = recipeWithDifficulty(recipe, { tierId: null, custom: null });
  assert.equal(none.checkTierId, null);
  assert.equal(recipe.checkTierId, 'tier-easy', 'the terms recipe is never edited');
  const custom = recipeWithDifficulty(
    recipe,
    { tierId: null, custom: { field: 'dc', value: 14 } },
    'Hammer'
  );
  assert.equal(custom.checkTierId, ACTION_DIFFICULTY_TIER_ID);
  assert.deepEqual(withAcceptedCraftingCheck(system, custom).craftingCheck.routed.tiers, [
    { id: 'tier-easy', name: 'Easy', dc: 8 },
    { id: ACTION_DIFFICULTY_TIER_ID, name: 'Hammer', dc: 14 },
  ]);
  assert.deepEqual(withAcceptedCraftingCheck(system, recipe).craftingCheck, craftingCheck);
  assert.equal(withAcceptedCraftingCheck(system, none).craftingCheck.routed.tiers.length, 1);
});

describe('a difficulty view of a terms recipe', () => {
  const termsRecipe = (craftingCheck) =>
    resolveRunRecipe(
      { recipeId: 'r', termsSnapshot: { recipe: { id: 'r', name: 'R' }, craftingCheck } },
      null
    );
  const RESOLVED = [
    ['the default', { tierId: null, custom: null }],
    ['a tier', { tierId: 'tier-easy', custom: null }],
    ['a custom value', { tierId: null, custom: { field: 'dc', value: 14 } }],
  ];

  for (const [name, resolved] of RESOLVED) {
    test(`stays marked as a run record for ${name}`, () => {
      const recipe = termsRecipe({ routed: { type: 'relative', dc: 10, tiers: [] } });
      assert.equal(isRunRecord(recipe), true);
      assert.equal(isRunRecord(recipeWithDifficulty(recipe, resolved, 'Hammer')), true);
    });
  }

  test('names a custom adjustment or success count on its own tier record', () => {
    const system = { id: 's', craftingCheck: null };
    for (const field of ['adjustment', 'successes']) {
      const recipe = termsRecipe({ routed: { type: 'relative', dc: 10, tiers: [] } });
      const view = recipeWithDifficulty(recipe, { tierId: null, custom: { field, value: 3 } }, 'H');
      assert.deepEqual(withAcceptedCraftingCheck(system, view).craftingCheck.routed.tiers, [
        { id: ACTION_DIFFICULTY_TIER_ID, name: 'H', [field]: 3 },
      ]);
    }
  });

  test('describes a recipe with no accepted routed check by its tier id alone', () => {
    const custom = { tierId: null, custom: { field: 'dc', value: 14 } };
    for (const accepted of [null, {}]) {
      const recipe = termsRecipe(accepted);
      const view = recipeWithDifficulty(recipe, custom, 'Hammer');
      assert.equal(view.checkTierId, null, 'no tier is invented without a routed check');
      assert.equal(isRunRecord(view), true);
    }
    const live = Recipe.fromJSON({ id: 'live', name: 'Live', checkTierId: 'tier-easy' });
    const view = recipeWithDifficulty(live, { tierId: 'tier-hard', custom: null });
    assert.equal(view.checkTierId, 'tier-hard');
    assert.equal(live.checkTierId, 'tier-easy', 'the recipe is never edited');
  });

  test('grows each view by its own one tier, however many are drawn', () => {
    const craftingCheck = { routed: { type: 'relative', dc: 10, tiers: [] } };
    const recipe = termsRecipe(craftingCheck);
    const system = { id: 's', craftingCheck: null };
    const custom = { tierId: null, custom: { field: 'dc', value: 14 } };
    for (let draw = 0; draw < 3; draw += 1) {
      const view = recipeWithDifficulty(recipe, custom, 'Hammer');
      assert.equal(withAcceptedCraftingCheck(system, view).craftingCheck.routed.tiers.length, 1);
    }
    assert.deepEqual(withAcceptedCraftingCheck(system, recipe).craftingCheck, craftingCheck);
  });
});
