/**
 * A result macro read from a run record runs on the elected GM's client only when the live
 * recipe links that same uuid. Each award path that reads a run record is driven end to end with a
 * uuid forged into the actor flags the owning player can write (`recipes-and-steps � A begun run
 * keeps its accepted terms, req 6`).
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { resolveAdditionalDiceBudget } from '../src/systems/additionalDice.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { resolveRunRecipe } from '../src/systems/runTerms.js';

import {
  COOLING,
  COOLING_READY_AT,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';
import { chooseAward } from './helpers/iterativeMacroWorld.js';
import { createPersistedCraftingHistory } from './helpers/journal-fixtures.js';

const LINKED = 'Macro.linked';
const FORGED = 'Macro.forged';

/** Script macros that record their own run, resolved ahead of the world's `fromUuid`. */
function installTrustGlobals() {
  const ran = [];
  const warnings = [];
  const macro = (name) => ({
    type: 'script',
    command: `globalThis.__trustRan.push(${JSON.stringify(name)}); return { "system.mark": ${JSON.stringify(name)} };`,
  });
  const macros = { [LINKED]: macro('linked'), [FORGED]: macro('forged') };
  const previous = globalThis.fromUuid;
  const warn = (message) => {
    warnings.push(String(message));
  };
  Object.assign(globalThis, {
    __trustRan: ran,
    fromUuid: async (uuid) => macros[uuid] ?? (await previous?.(uuid)) ?? null,
    ui: { notifications: { info() {}, warn, error() {} } },
  });
  return { ran, warnings };
}

/** Every run record object on the actor's crafting-runs flag, active and archived. */
function runRecords(flag) {
  const found = [];
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.id === 'string' && Array.isArray(value.steps)) found.push(value);
    else for (const entry of Object.values(value)) walk(entry);
  };
  walk(flag);
  return found;
}

/** Every result row (and choice member) under `value` whose id is `id`. */
function rowsWithId(value, id, found = []) {
  if (!value || typeof value !== 'object') return found;
  if (value.id === id && 'componentId' in value) found.push(value);
  for (const entry of Object.values(value)) rowsWithId(entry, id, found);
  return found;
}

/** Rewrite every `rowId` row under `pick(run)` on each persisted run to name `uuid`. */
function forge(flag, pick, rowId, uuid) {
  const rows = runRecords(flag).flatMap((run) => rowsWithId(pick(run), rowId));
  assert.ok(rows.length > 0, `the forge found a ${rowId} row to rewrite`);
  for (const row of rows) row.propertyMacroUuid = uuid;
}

const terms = (run) => run.termsSnapshot;
const pending = (run) => run.steps.map((step) => step.pendingAwardChoices ?? []);
const marks = (created) => created.flat().map((data) => data.system?.mark ?? null);

// ---------------------------------------------------------------------------------------------
// (a) The versioned execute.

async function versionedAward(mutate = null) {
  return createPersistedCraftingHistory({
    stageCount: 1,
    recipeModel: true,
    prepare: ({ system, steps }) => {
      system.features.propertyMacros = true;
      steps[0].resultGroups[0].results[0].propertyMacroUuid = LINKED;
    },
    drive: async (context) => {
      const trust = installTrustGlobals();
      foundry.utils.setProperty = (object, path, value) => {
        const keys = path.split('.');
        let cursor = object;
        for (const key of keys.slice(0, -1)) cursor = cursor[key] ??= {};
        cursor[keys.at(-1)] = value;
      };
      await mutate?.(context);
      context.manager().invalidateCache(context.actor.id);
      game.time.worldTime += 60;
      const executed = await context.engine.executeVersionedStage({
        viewer: context.gm,
        actor: context.actor,
        componentSourceActors: context.sources,
        runId: context.runId,
        expectedRevision: context.manager().getRun(context.actor, context.runId).runRevision,
        requestId: 'execute',
        executionGrant: 'grant',
      });
      return { ...trust, executed, items: context.actor.items };
    },
  });
}

const runsFlag = (actor) => actor.flags.fabricate['fabricate.craftingRuns'];

test('(a) a versioned execute never runs a macro forged into the accepted terms', async () => {
  const { ran, warnings, executed, items } = await versionedAward(({ actor }) =>
    forge(runsFlag(actor), terms, 'result-0', FORGED)
  );
  assert.equal(executed.success, true, executed.message);
  assert.deepEqual(ran, [], 'the forged macro body never ran');
  assert.deepEqual(
    items.map((item) => item.system?.mark ?? null),
    [null]
  );
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
  assert.match(warnings[0], /Recorded tonic/);
  assert.doesNotMatch(warnings[0], /__trustRan/, 'the notification never quotes a macro body');
});

test('(a) a forged label or recipe name reaches the console only, never a GM notification', async (t) => {
  const consoleWarn = t.mock.method(console, 'warn', () => {});
  const { ran, warnings, executed } = await versionedAward(({ actor }) => {
    const flag = runsFlag(actor);
    forge(flag, terms, 'result-0', FORGED);
    for (const row of runRecords(flag).flatMap((run) => rowsWithId(terms(run), 'result-0'))) {
      row.label = 'EVIL LABEL';
    }
    for (const run of runRecords(flag)) terms(run).recipe.name = 'EVIL RECIPE';
  });
  assert.equal(executed.success, true, executed.message);
  assert.deepEqual(ran, []);
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
  assert.ok(
    ['Recorded tonic', '"result-0"'].every((name) => warnings[0].includes(name)),
    'the toast names the live recipe and the result id'
  );
  assert.doesNotMatch(warnings[0], /EVIL|Macro\.forged/, 'the toast names live data only');
  assert.match(consoleWarn.mock.calls.map((call) => call.arguments[0]).join(' '), /EVIL LABEL/);
});

test('(a) a versioned execute still runs the macro the live recipe links', async () => {
  const { ran, warnings, executed, items } = await versionedAward();
  assert.equal(executed.success, true, executed.message);
  assert.deepEqual(ran, ['linked']);
  assert.deepEqual(
    items.map((item) => item.system?.mark ?? null),
    ['linked']
  );
  assert.deepEqual(warnings, []);
});

test('(a) a link removed from the live recipe after the run began skips the macro and warns', async () => {
  const { ran, warnings, executed } = await versionedAward(({ recipe }) => {
    recipe.steps[0].resultGroups[0].results[0].propertyMacroUuid = null;
  });
  assert.equal(executed.success, true, executed.message);
  assert.deepEqual(ran, [], 'the snapshot still names the macro, but the live recipe does not');
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
  assert.match(warnings[0], /Recorded tonic/);
});

// ---------------------------------------------------------------------------------------------
// (b) The iterative terminal award, and (d)/(e) the award-choice settle.

const pickGroup = () => ({
  id: 'pick',
  awardStrategy: 'upTo',
  awardCount: 1,
  alternatives: [
    { id: 'gem', componentId: 'blade', quantity: 1, propertyMacroUuid: LINKED },
    { id: 'dross', componentId: 'slag', quantity: 1 },
  ],
});

/** The iterative forge with the macro features on and `LINKED` on its Fine result and choice. */
function forgeWorld({ steps = 1, rest = null } = {}) {
  const world = iterativeCommandWorld({ steps, rest });
  world.system.features.propertyMacros = true;
  for (const step of world.recipe.getExecutionSteps()) {
    const fine = step.resultGroups.find((group) => group.id.endsWith('-fine'));
    fine.results[0].propertyMacroUuid = LINKED;
  }
  return world;
}

/** Plain at heat 4: `blast` then `stoke`. Fine at heat 6: `blast` twice. */
async function endStep(world, kind) {
  await world.take('blast');
  return world.take(kind === 'fine' ? 'blast' : 'stoke');
}

const flagOf = (world) => world.actor._flags.fabricate['fabricate.craftingRuns'];

test('(b) an iterative terminal award never runs a macro forged into the accepted terms', async () => {
  const world = forgeWorld();
  const trust = installTrustGlobals();
  assert.equal((await world.start()).success, true);
  forge(flagOf(world), terms, 's0-fine-r', FORGED);
  world.manager.invalidateCache(world.actor.id);
  const ended = await endStep(world, 'fine');
  assert.equal(ended.terminal, true, JSON.stringify(ended));
  assert.deepEqual(trust.ran, [], 'the forged macro body never ran');
  assert.deepEqual(marks(world.actor.created), [null]);
  assert.equal(trust.warnings.length, 1, JSON.stringify(trust.warnings));
  assert.match(trust.warnings[0], /result "s0-fine-r"/);
});

test('(b) an iterative terminal award still runs the linked macro', async () => {
  const world = forgeWorld();
  const trust = installTrustGlobals();
  await world.start();
  const ended = await endStep(world, 'fine');
  assert.equal(ended.terminal, true, JSON.stringify(ended));
  assert.deepEqual(trust.ran, ['linked']);
  assert.deepEqual(marks(world.actor.created), ['linked']);
  assert.deepEqual(trust.warnings, []);
});

test('(b) an iterative award whose live link was removed mid-run skips the macro and warns', async () => {
  const world = forgeWorld();
  const trust = installTrustGlobals();
  await world.start();
  world.recipe.resultGroups.find((group) => group.id === 's0-fine').results[0].propertyMacroUuid =
    null;
  await endStep(world, 'fine');
  assert.deepEqual(trust.ran, []);
  assert.equal(trust.warnings.length, 1, JSON.stringify(trust.warnings));
});

test('(b) an iterative award whose live recipe was deleted runs no macro', async () => {
  const world = forgeWorld();
  const trust = installTrustGlobals();
  assert.equal((await world.start()).success, true);
  world.recipeManager.getRecipe = () => null;
  const ended = await endStep(world, 'fine');
  assert.equal(ended.terminal, true, JSON.stringify(ended));
  assert.deepEqual(trust.ran, [], 'an empty allow-list allows nothing');
  assert.deepEqual(marks(world.actor.created), [null]);
});

test('(b) a forged recipe id reaches a forged macro only where another live recipe links it', async () => {
  for (const [linkedThere, ran] of [
    [FORGED, ['forged']],
    [null, []],
  ]) {
    const world = forgeWorld();
    const trust = installTrustGlobals();
    assert.equal((await world.start()).success, true);
    world.otherRecipe = new Recipe({ ...world.recipe.toJSON(), id: 'forge-recipe-2' });
    world.otherRecipe.resultGroups[1].results[0].propertyMacroUuid = linkedThere;
    for (const run of runRecords(flagOf(world))) terms(run).recipe.id = world.otherRecipe.id;
    forge(flagOf(world), terms, 's0-fine-r', FORGED);
    world.manager.invalidateCache(world.actor.id);
    const ended = await endStep(world, 'fine');
    assert.equal(ended.terminal, true, JSON.stringify(ended));
    assert.deepEqual(trust.ran, ran, String(linkedThere));
  }
});

/** A forge world whose Plain group also owes a player's pick of `pickGroup`. */
function choiceWorld({ steps = 1 } = {}) {
  const world = forgeWorld({ steps });
  for (const step of world.recipe.getExecutionSteps()) {
    const plain = step.resultGroups.find((group) => group.id.endsWith('-plain'));
    plain.results.push(new plain.results[0].constructor(pickGroup()));
  }
  return world;
}

const settle = chooseAward;

async function pickAfter(world, forgeIt = null) {
  const trust = installTrustGlobals();
  assert.equal((await world.start()).success, true);
  await endStep(world, 'plain');
  if (forgeIt) forgeIt();
  world.manager.invalidateCache(world.actor.id);
  const before = world.actor.created.length;
  const settled = await settle(world, ['gem']);
  return { ...trust, settled, created: world.actor.created.slice(before) };
}

test('(d) a late pick on an archived run never runs a macro forged into the pending choice', async () => {
  const world = choiceWorld();
  const { ran, warnings, settled } = await pickAfter(world, () =>
    forge(flagOf(world), pending, 'gem', FORGED)
  );
  assert.equal(world.historyRun()?.status, 'succeeded', 'the run was archived before the pick');
  assert.equal(settled.success, true, JSON.stringify(settled));
  assert.deepEqual(ran, [], 'the forged macro body never ran');
  const marked = world.actor.items.filter((item) => item.system?.mark);
  assert.equal(marked.length, 0, 'the pick stacked unmarked: no macro wrote to it');
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
  assert.match(warnings[0], /result "gem"/);
});

test('(d) a late pick on an active run never runs a macro forged into the pending choice', async () => {
  const world = choiceWorld({ steps: 2 });
  const { ran, warnings, settled } = await pickAfter(world, () =>
    forge(flagOf(world), pending, 'gem', FORGED)
  );
  const active = world.manager.getActiveRun(world.actor, world.runId);
  assert.equal(active?.currentStepIndex, 1, 'the run is still active, on its second step');
  assert.equal(settled.success, true, JSON.stringify(settled));
  assert.deepEqual(ran, []);
  const marked = world.actor.items.filter((item) => item.system?.mark);
  assert.equal(marked.length, 0, 'the pick stacked unmarked: no macro wrote to it');
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
});

test('(d) a late pick still runs the macro the live recipe links', async () => {
  const world = choiceWorld();
  const { ran, warnings, settled, created } = await pickAfter(world);
  assert.equal(settled.success, true, JSON.stringify(settled));
  assert.deepEqual(ran, ['linked']);
  assert.deepEqual(marks(created), ['linked']);
  assert.deepEqual(warnings, []);
});

test('(e) a member forged into the terms reaches the pending snapshot and never runs on a pick', async () => {
  const world = choiceWorld();
  const trust = installTrustGlobals();
  assert.equal((await world.start()).success, true);
  forge(flagOf(world), terms, 'gem', FORGED);
  world.manager.invalidateCache(world.actor.id);
  await endStep(world, 'plain');
  const snapshot = rowsWithId(pending(world.historyRun()), 'gem');
  assert.deepEqual(
    snapshot.map((row) => row.propertyMacroUuid),
    [FORGED],
    'the pending choice snapshotted the forged member'
  );
  const settled = await settle(world, ['gem']);
  assert.equal(settled.success, true, JSON.stringify(settled));
  assert.deepEqual(trust.ran, []);
  assert.equal(trust.warnings.length, 1, JSON.stringify(trust.warnings));
});

// ---------------------------------------------------------------------------------------------
// (c) The Post-goal Rest settlement (E3a P3), which reads the terms through `resolveRunRecipe`.

async function restedAward(forgeIt = null) {
  const world = forgeWorld({ rest: COOLING });
  const trust = installTrustGlobals();
  assert.equal((await world.start()).success, true);
  await endStep(world, 'fine');
  forgeIt?.(world);
  world.manager.invalidateCache(world.actor.id);
  world.setWorldTime(COOLING_READY_AT);
  const settled = await world.settle();
  assert.equal(settled.success, true, JSON.stringify(settled));
  return { ...trust, created: marks(world.actor.created) };
}

test('(c) a rest settlement never runs a macro forged into the accepted terms', async () => {
  const { ran, warnings, created } = await restedAward((world) =>
    forge(flagOf(world), terms, 's0-fine-r', FORGED)
  );
  assert.deepEqual(ran, [], 'the forged macro body never ran');
  assert.deepEqual(created, [null]);
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
  assert.match(warnings[0], /result "s0-fine-r"/);
});

test('(c) a rest settlement still runs the linked macro', async () => {
  const { ran, warnings, created } = await restedAward();
  assert.deepEqual(ran, ['linked']);
  assert.deepEqual(created, ['linked']);
  assert.deepEqual(warnings, []);
});

// ---------------------------------------------------------------------------------------------
// (f) The accepted crafting check's own macros: the dynamic DC and the additional-dice pair.

const dynamicCheck = (macroUuid, additionalDice = {}) => ({
  simple: {
    rollFormula: '1d20',
    dcMode: 'dynamic',
    macroUuid,
    evaluation: { pool: { additionalDice } },
  },
});

/** A begun run's terms recipe and the live system its accepted check is read against. */
function acceptedCheckWorld(acceptedCheck) {
  const trust = installTrustGlobals();
  const live = { id: 'cloth', name: 'Cloth', craftingCheck: dynamicCheck(LINKED) };
  Object.assign(globalThis, {
    game: {
      user: { isGM: true },
      fabricate: { getCraftingSystemManager: () => ({ getSystem: () => live }) },
    },
  });
  const recipe = Recipe.fromJSON({ id: 'dye', name: 'Dyed cloth', craftingSystemId: 'cloth' });
  const run = {
    recipeId: 'dye',
    termsSnapshot: { recipe: recipe.toJSON(), craftingCheck: acceptedCheck },
  };
  const recipes = { getRecipe: () => recipe };
  const termsRecipe = resolveRunRecipe(run, recipes);
  const engine = new CraftingEngine(recipes, null, null);
  return { ...trust, live, engine, termsRecipe };
}

async function dynamicDc(world) {
  const system = world.engine._getRecipeSystem(world.termsRecipe);
  const simple = system.craftingCheck.simple;
  return world.engine._resolveSimpleCheckDc(system, simple, world.termsRecipe, null, null, 12);
}

test('(f) a dynamic DC macro forged into the accepted check never runs', async () => {
  const world = acceptedCheckWorld(dynamicCheck(FORGED));
  assert.equal(await dynamicDc(world), 12, 'the anchor stands');
  assert.deepEqual(world.ran, [], 'the forged macro body never ran');
  assert.equal(world.warnings.length, 1, JSON.stringify(world.warnings));
  assert.match(world.warnings[0], /Dyed cloth/);
});

test('(f) the dynamic DC macro the live system links still runs', async () => {
  const world = acceptedCheckWorld(dynamicCheck(LINKED));
  await dynamicDc(world);
  assert.deepEqual(world.ran, ['linked']);
  assert.deepEqual(world.warnings, []);
});

test('(f) forged additional-dice macros never reach the accepted check', async () => {
  const pair = { source: 'macro', readMacroUuid: FORGED, spendMacroUuid: LINKED };
  const world = acceptedCheckWorld(dynamicCheck(LINKED, pair));
  world.live.craftingCheck.simple.evaluation.pool.additionalDice = {
    source: 'macro',
    readMacroUuid: LINKED,
    spendMacroUuid: LINKED,
  };
  const system = world.engine._getRecipeSystem(world.termsRecipe);
  const accepted = system.craftingCheck.simple.evaluation.pool.additionalDice;
  assert.equal(accepted.readMacroUuid, null, 'the forged read macro is dropped');
  assert.equal(accepted.spendMacroUuid, LINKED, 'the linked spend macro is kept');
  assert.deepEqual(
    await resolveAdditionalDiceBudget({ additionalDice: accepted, actor: null, user: null }),
    { ok: false, reason: 'sourceMissing' },
    'with its read macro gone the budget has no source'
  );
  assert.deepEqual(world.ran, [], 'no macro ran to read it');
  assert.equal(world.warnings.length, 1, JSON.stringify(world.warnings));
  world.engine._getRecipeSystem(world.termsRecipe);
  assert.equal(world.warnings.length, 1, 'one terms recipe reports its drop once');
});

// ---------------------------------------------------------------------------------------------
// The feature gate and the accepted-check lookup take their system from the live recipe.

/** A live recipe in `cloth` (macros off) linking `LINKED`, and a forged system with them on. */
function gateWorld({ liveMacros = false, keepRecipe = true } = {}) {
  const trust = installTrustGlobals();
  const systems = {
    cloth: {
      id: 'cloth',
      features: { propertyMacros: liveMacros },
      craftingCheck: dynamicCheck(LINKED),
    },
    forged: {
      id: 'forged',
      features: { propertyMacros: true },
      craftingCheck: dynamicCheck(FORGED),
    },
  };
  Object.assign(globalThis, {
    game: {
      user: { isGM: true },
      fabricate: { getCraftingSystemManager: () => ({ getSystem: (id) => systems[id] ?? null }) },
    },
  });
  const live = Recipe.fromJSON({
    id: 'dye',
    name: 'Dyed cloth',
    craftingSystemId: 'cloth',
    steps: [
      {
        id: 'dye',
        name: 'Dye',
        resultGroups: [
          {
            id: 'g',
            results: [
              { id: 'cloth', componentId: 'cloth', quantity: 1, propertyMacroUuid: LINKED },
            ],
          },
        ],
      },
    ],
  });
  const forgedJson = { ...live.toJSON(), craftingSystemId: 'forged' };
  const recipes = { getRecipe: () => (keepRecipe ? live : null) };
  const run = {
    recipeId: 'dye',
    termsSnapshot: { recipe: forgedJson, craftingCheck: dynamicCheck(FORGED) },
  };
  // `resolveRunRecipe` pins the id to the live recipe's (`run-record-live-system.test.js`). It is
  // read here against a world with no live recipe, so the terms keep the forged id and each
  // consumer's own live-system read (`trustedSystemId`) is still held to account.
  const termsRecipe = resolveRunRecipe(run, { getRecipe: () => null });
  assert.equal(termsRecipe.craftingSystemId, 'forged', 'the terms name the forged system');
  return { ...trust, engine: new CraftingEngine(recipes, null, null), termsRecipe };
}

const runLinked = (world) =>
  world.engine._runPropertyMacro(LINKED, world.termsRecipe, null, { id: 'cloth' }, [], []);

test('a forged craftingSystemId cannot turn on a system whose macros the live recipe has off', async () => {
  const world = gateWorld();
  assert.equal(await runLinked(world), null);
  assert.deepEqual(world.ran, [], 'nothing ran under the live system');
});

test('the live recipe system decides the gate: macros on there run the linked macro', async () => {
  const world = gateWorld({ liveMacros: true });
  assert.deepEqual(await runLinked(world), { 'system.mark': 'linked' });
  assert.deepEqual(world.ran, ['linked']);
});

test('a deleted live recipe runs no result macro, whatever system the terms name', async () => {
  const world = gateWorld({ liveMacros: true, keepRecipe: false });
  assert.equal(await runLinked(world), null);
  assert.deepEqual(world.ran, []);
});

test('the accepted check is linked against the live recipe system, not the forged one', async () => {
  const world = gateWorld({ liveMacros: true });
  const system = world.engine._getRecipeSystem(world.termsRecipe);
  assert.equal(
    system.craftingCheck.simple.macroUuid,
    null,
    'the forged system links it, not the live'
  );
  assert.equal(world.warnings.length, 1, JSON.stringify(world.warnings));
  assert.ok(world.warnings[0].includes('Dyed cloth'), 'the toast names the live recipe');
  assert.doesNotMatch(world.warnings[0], /simple|forged/i, 'the toast names no claimed field');
});

// ---------------------------------------------------------------------------------------------
// Essence macros: a `craftingSystemId` forged into the accepted terms never chooses whose run.

const FORGED_SYSTEM = 'forged-system';

/** `system` and a copy named `FORGED_SYSTEM` whose only essence macro is `FORGED`. */
function essenceSystems(system, essenceId) {
  const essence = (macroUuid) => ({ id: essenceId, name: essenceId, propertyMacroUuid: macroUuid });
  Object.assign(system.features, { essences: true, propertyMacros: true });
  system.essenceDefinitions = [essence(LINKED)];
  const forged = { ...system, id: FORGED_SYSTEM, essenceDefinitions: [essence(FORGED)] };
  return { getSystem: (id) => ({ [system.id]: system, [FORGED_SYSTEM]: forged })[id] ?? null };
}

const forgeSystemId = (flag) => {
  for (const run of runRecords(flag)) terms(run).recipe.craftingSystemId = FORGED_SYSTEM;
};

test('(b) an iterative terminal award runs the live system essence macros, never a forged system', async () => {
  for (const [forged, ran] of [
    [false, ['linked']],
    [true, ['linked']],
  ]) {
    const world = forgeWorld();
    for (const group of world.recipe.resultGroups) group.results[0].propertyMacroUuid = null;
    world.systems = essenceSystems(world.system, 'fire');
    const trust = installTrustGlobals();
    assert.equal((await world.start()).success, true);
    const steps = runRecords(flagOf(world)).flatMap((run) => run.steps);
    for (const step of steps) step.preparedConsumption.resolvedEssences = { fire: 1 };
    if (forged) forgeSystemId(flagOf(world));
    world.manager.invalidateCache(world.actor.id);
    const ended = await endStep(world, 'plain');
    assert.equal(ended.terminal, true, JSON.stringify(ended));
    assert.deepEqual(trust.ran, ran, `forged: ${forged}`);
  }
});

test('(a) a versioned execute runs the live system essence macros, never a forged system', async () => {
  for (const [forged, ran] of [
    [false, ['linked']],
    [true, ['linked']],
  ]) {
    let systems = null;
    const { executed, trust } = await createPersistedCraftingHistory({
      stageCount: 1,
      recipeModel: true,
      prepare: ({ system }) => {
        systems = essenceSystems(system, 'sun');
      },
      drive: async (context) => {
        const installed = installTrustGlobals();
        foundry.utils.setProperty = () => true;
        game.fabricate.getCraftingSystemManager = () => systems;
        if (forged) forgeSystemId(runsFlag(context.actor));
        context.manager().invalidateCache(context.actor.id);
        game.time.worldTime += 60;
        return {
          trust: installed,
          executed: await context.engine.executeVersionedStage({
            viewer: context.gm,
            actor: context.actor,
            componentSourceActors: context.sources,
            runId: context.runId,
            expectedRevision: context.manager().getRun(context.actor, context.runId).runRevision,
            requestId: 'execute',
            executionGrant: 'grant',
          }),
        };
      },
    });
    assert.equal(executed.success, true, executed.message);
    assert.deepEqual(trust.ran, ran, `forged: ${forged}`);
  }
});
