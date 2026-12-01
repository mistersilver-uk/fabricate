/**
 * S-1: a result macro read from a run record runs on the elected GM's client only when the live
 * recipe links that same uuid. Each award path that reads a run record is driven end to end with a
 * uuid forged into the actor flags the owning player can write.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { resolveRunRecipe } from '../src/systems/runTerms.js';

import { iterativeCommandWorld } from './helpers/iterativeCommandWorld.js';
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
  globalThis.__trustRan = ran;
  globalThis.fromUuid = async (uuid) => macros[uuid] ?? (await previous?.(uuid)) ?? null;
  globalThis.ui = {
    notifications: { info() {}, warn: (message) => warnings.push(String(message)), error() {} },
  };
  return { ran, warnings };
}

/** Every run record object on the actor's crafting-runs flag, active and archived. */
function runRecords(flag) {
  const found = [];
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') {
      if (typeof value.id === 'string' && Array.isArray(value.steps)) found.push(value);
      else Object.values(value).forEach(walk);
    }
  };
  walk(flag);
  return found;
}

/** Every result row (and choice member) under `value` whose id is `id`. */
function rowsWithId(value, id, found = []) {
  if (Array.isArray(value)) value.forEach((entry) => rowsWithId(entry, id, found));
  else if (value && typeof value === 'object') {
    if (value.id === id && 'componentId' in value) found.push(value);
    Object.values(value).forEach((entry) => rowsWithId(entry, id, found));
  }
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

async function versionedAward(mutate) {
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
function forgeWorld({ steps = 1 } = {}) {
  const world = iterativeCommandWorld({ steps });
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
  assert.match(trust.warnings[0], /Forged Blade/);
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

/** A forge world whose Plain group also owes a player's pick of `pickGroup`. */
function choiceWorld({ steps = 1 } = {}) {
  const world = forgeWorld({ steps });
  for (const step of world.recipe.getExecutionSteps()) {
    const plain = step.resultGroups.find((group) => group.id.endsWith('-plain'));
    plain.results.push(new plain.results[0].constructor(pickGroup()));
  }
  return world;
}

const settle = (world, picks) =>
  world.service.executeJournalRunCommand(
    {
      actorUuid: world.actor.uuid,
      runType: 'crafting',
      runId: world.runId,
      expectedRevision: world.revision() || world.historyRun().runRevision,
      action: 'chooseAward',
      requestId: `choose-${picks.join('-')}`,
      payload: { choiceId: 'pick', picks },
    },
    { interactive: false }
  );

async function pickAfter(world, forgeIt) {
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
  assert.match(warnings[0], /Forged Blade/);
});

test('(d) a late pick on an active run never runs a macro forged into the pending choice', async () => {
  const world = choiceWorld({ steps: 2 });
  const { ran, settled } = await pickAfter(world, () =>
    forge(flagOf(world), pending, 'gem', FORGED)
  );
  const active = world.manager.getActiveRun(world.actor, world.runId);
  assert.equal(active?.currentStepIndex, 1, 'the run is still active, on its second step');
  assert.equal(settled.success, true, JSON.stringify(settled));
  assert.deepEqual(ran, []);
  const marked = world.actor.items.filter((item) => item.system?.mark);
  assert.equal(marked.length, 0, 'the pick stacked unmarked: no macro wrote to it');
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
  globalThis.game = {
    user: { isGM: true },
    fabricate: { getCraftingSystemManager: () => ({ getSystem: () => live }) },
  };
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

test('(f) forged additional-dice macros never reach the accepted check', () => {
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
  assert.equal(world.warnings.length, 1, JSON.stringify(world.warnings));
  world.engine._getRecipeSystem(world.termsRecipe);
  assert.equal(world.warnings.length, 1, 'one terms recipe reports its drop once');
});
