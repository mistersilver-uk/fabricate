/**
 * A run-container write may carry a flag patch in the same `actor.update` (`data-models` Crafting
 * Runs Flag 6), and deleting a system removes each actor's Session Supply key (Session Supply Flag
 * 6): the patch is read after the reconciliation and before any `await`, a refusing patch writes
 * nothing, and a clean container writes only its deletion entry.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { spendFlagPatch, supplyDeletionPatch } from '../src/systems/iterative/sessionSupply.js';

import { FakeForcedDeletion } from './helpers/forcedDeletion.js';
import { installFlagUpdate } from './helpers/iterativeCommandWorld.js';
import { FakeActor, setupRunManagerGlobals } from './helpers/run-manager-fakes.js';

const RUNS = 'flags.fabricate.fabricate.craftingRuns';
const SUPPLY = 'flags.fabricate.fabricate.sessionSupply';
const GM_POLICY = Object.freeze({
  readable: true,
  mode: 'gm',
  start: 2,
  every: 8,
  unit: 'hours',
  bankLimited: true,
  bankLimit: 5,
  period: 8 * 3600,
});

const recipe = (systemId) => ({
  id: `recipe-${systemId}`,
  craftingSystemId: systemId,
  getExecutionSteps: () => [{ id: 'only', name: 'Only Step' }],
});

/** A FakeActor whose `update` writes flag paths as Foundry does and counts `setFlag` calls. */
function flagActor(name, supply = null) {
  const actor = new FakeActor(name);
  installFlagUpdate(actor);
  actor.setFlagCalls = 0;
  const setFlag = actor.setFlag.bind(actor);
  actor.setFlag = (...args) => {
    actor.setFlagCalls += 1;
    return setFlag(...args);
  };
  if (supply) actor._flags.fabricate = { 'fabricate.sessionSupply': structuredClone(supply) };
  return actor;
}

const supplyOf = (actor) => actor.getFlag('fabricate', 'fabricate.sessionSupply');

async function currentRun(manager, actor, systemId = 'forge') {
  const run = await manager.createRun(actor, recipe(systemId), [], 'gm', { lifecycleVersion: 1 });
  actor.updates.length = 0;
  actor.setFlagCalls = 0;
  return run;
}

const spendForge = () => spendFlagPatch(() => GM_POLICY, { now: 1000, systemId: 'forge' });

let saved;
beforeEach(() => {
  saved = { game: globalThis.game, foundry: globalThis.foundry };
});
afterEach(() => {
  Object.assign(globalThis, saved);
});

describe('a run write carrying a flag patch', () => {
  it('writes the run and the patch in one actor.update and no setFlag', async () => {
    const actor = flagActor('Smith');
    setupRunManagerGlobals(1000, [actor]);
    const manager = new CraftingRunManager();
    const run = await currentRun(manager, actor);
    await manager.updateRun(actor, run, { expectedRevision: 0, flagPatch: spendForge() });
    assert.deepEqual(actor.updates, [[RUNS, `${SUPPLY}.forge`]]);
    assert.equal(actor.setFlagCalls, 0, 'no separate container write');
    assert.deepEqual(supplyOf(actor), { forge: { available: 1, accruedThrough: 1000 } });
    assert.equal(new CraftingRunManager().getActiveRun(actor, run.id).runRevision, 1);
  });

  it('reads the patch in the call itself, before any await', async () => {
    const actor = flagActor('Smith', { forge: { available: 3, accruedThrough: 1000 } });
    setupRunManagerGlobals(1000, [actor]);
    const manager = new CraftingRunManager();
    const run = await currentRun(manager, actor);
    let read = null;
    const patch = spendForge();
    const flagPatch = (target) => {
      read = structuredClone(supplyOf(target));
      return patch(target);
    };
    const writing = manager.updateRun(actor, run, { expectedRevision: 0, flagPatch });
    assert.deepEqual(read, { forge: { available: 3, accruedThrough: 1000 } }, 'read in the call');
    await writing;
    assert.equal(supplyOf(actor).forge.available, 2);
  });

  it('never reads the patch for a stale write, which refuses first', async () => {
    const actor = flagActor('Smith');
    setupRunManagerGlobals(1000, [actor]);
    const manager = new CraftingRunManager();
    const run = await currentRun(manager, actor);
    const stale = structuredClone(run);
    await new CraftingRunManager().updateRun(actor, run, { expectedRevision: 0 });
    let read = 0;
    const flagPatch = () => {
      read += 1;
      return { [`${SUPPLY}.forge`]: { available: 9, accruedThrough: null } };
    };
    await assert.rejects(
      () =>
        manager._persist(
          actor,
          { active: { [stale.id]: { ...stale, runRevision: 1 } }, history: [] },
          { flagPatch }
        ),
      (error) => error.code === 'STALE_RUN_REVISION'
    );
    assert.equal(read, 0, 'the reconciliation refused before the patch was read');
    assert.equal(supplyOf(actor), undefined);
  });

  it('writes a patch whose container is unchanged', async () => {
    const actor = flagActor('Smith');
    setupRunManagerGlobals(1000, [actor]);
    const manager = new CraftingRunManager();
    await currentRun(manager, actor);
    const container = manager._getContainer(actor);
    await manager._persist(actor, container, { flagPatch: spendForge() });
    assert.deepEqual(actor.updates, [[RUNS, `${SUPPLY}.forge`]]);
    assert.equal(supplyOf(actor).forge.available, 1);
  });

  it('writes nothing for a refusing patch and answers its code', async () => {
    const actor = flagActor('Smith', { forge: { available: 0, accruedThrough: 1000 } });
    setupRunManagerGlobals(1000, [actor]);
    const manager = new CraftingRunManager();
    const run = await currentRun(manager, actor);
    await assert.rejects(
      () => manager.updateRun(actor, run, { expectedRevision: 0, flagPatch: spendForge() }),
      (error) => error.code === 'SESSION_SUPPLY_EMPTY'
    );
    assert.deepEqual(actor.updates, []);
    assert.equal(actor.setFlagCalls, 0);
    assert.equal(new CraftingRunManager().getActiveRun(actor, run.id).runRevision, 0);
  });

  it('refuses a supply path from an unsafe or prototype system id, building nothing', () => {
    const actor = flagActor('Smith');
    for (const systemId of ['for.ge', '__proto__', 'constructor', 'prototype']) {
      const patch = spendFlagPatch(() => GM_POLICY, { now: 1000, systemId });
      assert.throws(
        () => patch(actor),
        (error) => error.code === 'SESSION_SUPPLY_UNAVAILABLE',
        systemId
      );
    }
  });
});

describe('deleting a crafting system removes its Session Supply key', () => {
  it('deletes the key in the write that drops the runs, or alone, and never elsewhere', async () => {
    const withRuns = flagActor('Runs', { forge: { available: 1 }, other: { available: 4 } });
    const keyOnly = flagActor('KeyOnly', { forge: { available: 2 } });
    const neither = flagActor('Neither');
    setupRunManagerGlobals(1000, [withRuns, keyOnly, neither]);
    const manager = new CraftingRunManager();
    await currentRun(manager, withRuns);
    for (const actor of [keyOnly, neither]) actor.updates.length = 0;
    await manager.removeRunsForSystem('forge');
    assert.deepEqual(withRuns.updates, [[RUNS, `${SUPPLY}.-=forge`]], 'one write, both');
    assert.deepEqual(keyOnly.updates, [[`${SUPPLY}.-=forge`]], 'only the deletion entry');
    assert.equal(keyOnly.getFlag('fabricate', 'fabricate.craftingRuns'), undefined);
    assert.deepEqual(neither.updates, [], 'an actor without the key receives no write');
    assert.deepEqual(supplyOf(withRuns), { other: { available: 4 } });
    assert.deepEqual(supplyOf(keyOnly), {});
  });

  it('spells the deletion as the V14 operator when one is installed', async () => {
    const actor = flagActor('KeyOnly', { forge: { available: 2 } });
    setupRunManagerGlobals(1000, [actor]);
    globalThis.foundry.data = { operators: { ForcedDeletion: FakeForcedDeletion } };
    await new CraftingRunManager().removeRunsForSystem('forge');
    assert.deepEqual(actor.updates, [[`${SUPPLY}.forge`]]);
    assert.deepEqual(supplyOf(actor), {});
  });

  it('never hands an unsafe key to forcedDeletionEntry', () => {
    const actor = flagActor('Odd');
    actor._flags.fabricate = {};
    actor._flags.fabricate['fabricate.sessionSupply'] = JSON.parse(
      '{"a.b":{"available":1},"__proto__":{"available":1},"constructor":{"available":1}}'
    );
    assert.equal(supplyDeletionPatch(() => true)(actor), null);
  });

  it('prunes keys naming a system outside the Valid Id Basis', async () => {
    const actor = flagActor('Raced', { forge: { available: 1 }, gone: { available: 3 } });
    setupRunManagerGlobals(1000, [actor]);
    game.user.isGM = true;
    await new CraftingRunManager().cleanupInvalidRuns(new Set(), new Set(['forge']));
    assert.deepEqual(actor.updates, [[`${SUPPLY}.-=gone`]]);
    assert.deepEqual(supplyOf(actor), { forge: { available: 1 } });
  });
});
