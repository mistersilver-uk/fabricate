/** An iterative system survives export → import → export, and copy mode keeps every iterative id. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { validateImportData, prepareForImport } =
  await import('../src/systems/CraftingSystemExporter.js');
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { FIXTURE_SYSTEM_ID, normalizeExportEnvelope } =
  await import('./helpers/fullAuthoringFixture.js');
const { buildIterativeAuthoringFixture, ITERATIVE_MULTI_RECIPE_ID, ITERATIVE_SINGLE_RECIPE_ID } =
  await import('./helpers/iterativeAuthoringFixture.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');

/**
 * Every persisted iterative key of an export or fixture, in authored order and free of record ids,
 * so a copy import that re-keys recipes, groups and components compares equal.
 */
function iterativeKeys({ system, recipes }) {
  const producedWhen = (groups) => (groups ?? []).map((group) => group.producedWhen);
  const startRules = (sets) =>
    (sets ?? [])
      .flatMap((set) => set.ingredientGroups ?? [])
      .flatMap((group) => group.options ?? [])
      .map((option) => option.startingCounterRules);
  return {
    system: system.iterative,
    recipes: recipes
      .filter((recipe) => recipe.iterative !== undefined)
      .map((recipe) => ({
        iterative: recipe.iterative,
        producedWhen: producedWhen(recipe.resultGroups),
        startRules: startRules(recipe.ingredientSets),
        steps: (recipe.steps ?? []).map((step) => ({
          iterative: step.iterative,
          producedWhen: producedWhen(step.resultGroups),
        })),
      })),
  };
}

/** The one Post-goal Rest the fixture authors, on the shield's first step. */
const restOf = (keys) => keys.recipes.flatMap((recipe) => recipe.steps)[0].iterative.rest;

/** The circumstance rules the fixture authors, on its `hammer` action's availability. */
const circumstanceRules = (library) =>
  library.actions
    .flatMap((action) => action.availability.rules)
    .filter((rule) => rule.source === 'circumstance');

/** The options of the one material the fixture authors, on its `hammer` action. */
const materialOptions = (library) =>
  library.actions.find((action) => action.id === 'hammer').materials[0].options;

function importerFor(h) {
  return new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
}

describe('keep-mode round trip of an iterative system', () => {
  const fixture = buildIterativeAuthoringFixture();
  const authored = iterativeKeys(structuredClone(fixture));

  it('the premise: the fixture authors both recipes and the whole library', () => {
    assert.equal(authored.recipes.length, 2);
    assert.equal(authored.system.actions.length, 2);
    assert.equal(authored.system.sessionSupply.mode, 'both', 'a session supply policy');
    assert.equal(restOf(authored).label, 'Quench', 'one rested step');
    for (const key of ['actionAdjustments', 'recipeValues', 'componentRules']) {
      assert.equal(authored.system[key].length, 1, key);
    }
    assert.ok(authored.system.actions[1].prerequisiteIds.length > 0, 'an action prerequisite');
    const [blade, shield] = authored.recipes;
    assert.ok(blade.iterative.prerequisiteIds.length > 0, 'a recipe prerequisite');
    assert.equal(blade.startRules[0].length, 1, 'an ingredient override');
    assert.deepEqual(
      shield.steps.map((entry) => entry.iterative.values.length),
      [1, 1],
      'two steps with recipe values'
    );
    assert.equal(authored.system.check.enabled, false, 'the check switch, turned off');
    assert.deepEqual(
      authored.system.actions.map((action) => action.difficulty),
      [{ dc: 18 }, { tierId: 'tier-hard' }],
      'a custom and a tier Action Difficulty'
    );
    assert.equal(authored.recipes[0].iterative.actionDifficulty.length, 1, 'one recipe override');
    assert.equal(authored.system.statuses.length, 2, 'two statuses');
    assert.equal(authored.system.everySession.length, 2, 'two every-session effects');
    const melt = authored.system.actions[1].effects[1];
    assert.equal(melt.target.kind, 'status', 'a status effect');
    assert.equal(melt.when.rules[0].source, 'status', 'a status rule');
    const { circumstances } = authored.system;
    assert.equal(circumstances.enabled, true, 'circumstances, turned on');
    assert.equal(circumstances.list[1].next.always, false, 'a rolled follower');
    assert.deepEqual(shield.steps[1].iterative.circumstances, {
      mode: 'only',
      circumstanceIds: ['normal', 'good'],
    });
    assert.deepEqual(circumstanceRules(authored.system), [
      { source: 'circumstance', op: 'notIn', circumstanceIds: ['poor'] },
    ]);
  });

  it('exports, imports and exports again unchanged', async () => {
    const h = makeHarness(fixture);
    const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
    assert.equal(first.schemaVersion, 6, 'no envelope slice and no schema bump');
    const validation = validateImportData(first);
    assert.equal(validation.valid, true, validation.errors.join('; '));

    const summary = await importerFor(h).importFromPackData(prepareForImport(first, 'keep'), {
      overwriteExisting: true,
    });
    assert.equal(summary.system.skipped, false, 'the import overwrote the system');
    assert.equal(summary.recipes.imported, first.recipes.length);
    assert.deepEqual(summary.recipes.errors, []);
    const second = exportCurrent(h, FIXTURE_SYSTEM_ID);

    assert.deepEqual(normalizeExportEnvelope(second), normalizeExportEnvelope(first));
    assert.deepEqual(iterativeKeys(first), authored, 'the first export carries every authored key');
    assert.deepEqual(
      iterativeKeys(second),
      authored,
      'the second export carries every authored key'
    );

    const persisted = new CraftingSystemManager(
      { getRecipes: () => [] },
      { componentScopeStore: null, essenceScopeStore: null, toolScopeStore: null }
    )._normalizeSystem(second.system);
    const iterativeRecipes = second.recipes.filter((recipe) =>
      [ITERATIVE_SINGLE_RECIPE_ID, ITERATIVE_MULTI_RECIPE_ID].includes(recipe.id)
    );
    const renormalized = {
      system: persisted,
      recipes: iterativeRecipes.map((recipe) => Recipe.fromJSON(structuredClone(recipe)).toJSON()),
    };
    assert.equal(persisted.resolutionMode, 'iterative');
    assert.deepEqual(iterativeKeys(renormalized), authored, 're-normalizing changes nothing');
  });
});

describe('copy mode', () => {
  it('preserves every iterative id, including a counter that shares a component id', () => {
    const h = makeHarness(buildIterativeAuthoringFixture());
    const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
    const copy = prepareForImport(first, 'copy', emptyCopyOptions());
    const componentIds = (payload) => payload.system.components.map((component) => component.id);
    assert.ok(componentIds(first).includes('ember'), 'the premise: a component is named ember');
    assert.ok(!componentIds(copy).includes('ember'), 'the premise: copy mode re-keyed it');
    assert.deepEqual(
      copy.system.iterative.counters.map((counter) => counter.id),
      ['heat', 'ember']
    );
    const ember = copy.system.components.find((component) => component.name === 'Ember').id;
    const [option, coin] = materialOptions(copy.system.iterative);
    assert.deepEqual(option.match, { type: 'component', componentId: ember }, 'the remap moved it');
    assert.equal(option.id, 'ember', 'an option id is never remapped');
    assert.deepEqual(
      coin,
      materialOptions(first.system.iterative)[1],
      'a currency option is untouched'
    );
    const keys = iterativeKeys(copy);
    assert.deepEqual(keys.system.sessionSupply, first.system.iterative.sessionSupply);
    assert.deepEqual(restOf(keys), restOf(iterativeKeys(first)), 'no remap touches a rest');
    assert.equal(keys.system.componentRules[0].componentId, ember, 'the rules moved with it');
    assert.deepEqual(keys.recipes[0].startRules, iterativeKeys(first).recipes[0].startRules);
    assert.deepEqual(keys.system.actions[1].prerequisiteIds, ['prereq-strong'], 'world ids kept');
    materialOptions(keys.system)[0].match.componentId = 'ember';
    keys.system.componentRules[0].componentId = 'ember';
    assert.deepEqual(keys, iterativeKeys(first));
  });

  it('keeps every status and every-session id, and the status effect and rule ids', () => {
    const first = exportCurrent(makeHarness(buildIterativeAuthoringFixture()), FIXTURE_SYSTEM_ID);
    const copy = prepareForImport(first, 'copy', emptyCopyOptions());
    const { statuses, everySession, actions } = copy.system.iterative;
    assert.deepEqual(statuses, first.system.iterative.statuses);
    assert.deepEqual(everySession, first.system.iterative.everySession);
    assert.deepEqual(
      statuses.map((status) => status.id),
      ['molten', 'brittle']
    );
    assert.deepEqual(
      everySession.map((entry) => entry.id),
      ['cool', 'flare']
    );
    const melt = actions[1].effects[1];
    assert.deepEqual(melt.target, { kind: 'status', statusId: 'molten' });
    assert.deepEqual(melt.when.rules, [{ source: 'status', op: 'notIn', statusIds: ['brittle'] }]);
  });

  it('keeps every circumstance id, its step lists and its rules, so no remap touches them', () => {
    const fixture = buildIterativeAuthoringFixture();
    // A circumstance named as a component is, so a component remap could reach it.
    fixture.system.iterative.circumstances.list[0].id = 'ember';
    fixture.system.iterative.circumstances.startId = 'ember';
    const h = makeHarness(fixture);
    const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
    const copy = prepareForImport(first, 'copy', emptyCopyOptions());
    const ember = copy.system.components.find((component) => component.name === 'Ember').id;
    assert.notEqual(ember, 'ember', 'the premise: copy mode re-keyed the component');
    const { circumstances } = copy.system.iterative;
    assert.deepEqual(circumstances, first.system.iterative.circumstances);
    assert.equal(circumstances.startId, 'ember');
    assert.deepEqual(
      circumstances.list.map((entry) => entry.id),
      ['ember', 'good', 'poor']
    );
    assert.deepEqual(
      circumstanceRules(copy.system.iterative),
      circumstanceRules(first.system.iterative)
    );
    const shield = (payload) => payload.recipes.find((recipe) => recipe.name === 'Forged Shield');
    assert.deepEqual(
      shield(copy).steps.map((step) => step.iterative.circumstances),
      shield(first).steps.map((step) => step.iterative.circumstances)
    );
  });

  it('keeps the difficulty tier and landing ids, so no difficulty or landing is remapped', () => {
    const h = makeHarness(buildIterativeAuthoringFixture());
    const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
    const copy = prepareForImport(first, 'copy', emptyCopyOptions());
    const { routed } = copy.system.craftingCheck;
    assert.deepEqual(
      routed.tiers.map((tier) => tier.id),
      ['tier-hard']
    );
    assert.deepEqual(
      routed.fixedOutcomes.map((tier) => tier.id),
      ['tier-hit']
    );
    const { check, actions } = copy.system.iterative;
    assert.deepEqual(check, { enabled: false, landingOutcomeId: 'tier-hit' });
    assert.deepEqual(actions[1].difficulty, { tierId: 'tier-hard' });
    const blade = copy.recipes.find((recipe) => recipe.name === 'Tempered Blade');
    assert.deepEqual(blade.iterative.actionDifficulty, [
      { actionId: 'hammer', difficulty: { dc: 14 } },
    ]);
  });
});
