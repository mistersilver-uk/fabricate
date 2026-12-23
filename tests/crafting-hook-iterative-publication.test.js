/**
 * `fabricate.crafting.runCompleted` for iterative runs through the real Journal command service,
 * engine and publication wrapper: announced at the run terminal or its settled rest, never at the
 * goal, and never again on a replay or on a client that did not see the terminal.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingHookPublisher } from '../src/systems/CraftingHookPublisher.js';

import { payloadsOf, recordingHooks } from './helpers/craftingHookRecorder.js';
import {
  COOLING,
  COOLING_READY_AT as READY_AT,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

const GM = Object.freeze({ id: 'gm', isGM: true });

/** Seats a recording publisher on the world's facade, as composition does. */
function publishing(world) {
  const hooks = recordingHooks();
  world.fabricate.craftingHookPublisher = new CraftingHookPublisher({
    hooks,
    currentUser: () => GM,
    getUser: () => GM,
    getSystem: () => world.system,
    getRecipe: () => world.recipe,
    recipeAccess: () => ({ visible: true }),
  });
  return hooks;
}

describe('an iterative run', () => {
  it('with a rest announces once, as timed, when the rest settles and never at the goal', async () => {
    const world = iterativeCommandWorld({ steps: 1, rest: COOLING });
    const hooks = publishing(world);
    assert.equal((await world.start()).success, true);
    await world.take('blast');
    const reply = await world.take('stoke');
    assert.equal(reply.iterative?.stepEnd?.kind, 'success');
    assert.equal(payloadsOf(hooks).length, 0, 'the goal is reached and the rest is owed');
    world.setWorldTime(READY_AT);
    assert.equal((await world.settle()).success, true);
    assert.deepEqual(
      payloadsOf(hooks).map((payload) => [payload.status, payload.initiatedBy, payload.runId]),
      [['succeeded', 'timed', world.runId]]
    );
    assert.equal(payloadsOf(hooks)[0].actorId, world.actor.id);
    assert.equal(payloadsOf(hooks)[0].actorUuid, world.actor.uuid);
    assert.equal((await world.settle()).success, false);
    assert.equal(payloadsOf(hooks).length, 1, 'a second settle is refused and announces nothing');
  });

  it('without a rest announces once, as immediate, at the attempt that ends it', async () => {
    const world = iterativeCommandWorld({ steps: 1 });
    const hooks = publishing(world);
    assert.equal((await world.start()).success, true);
    await world.take('blast');
    assert.equal(payloadsOf(hooks).length, 0, 'an attempt short of the goal');
    const reply = await world.take('stoke', { attemptId: 'final-1' });
    assert.equal(reply.success, true);
    assert.deepEqual(
      payloadsOf(hooks).map((payload) => [payload.status, payload.initiatedBy]),
      [['succeeded', 'immediate']]
    );
    await world.take('stoke', { attemptId: 'final-1', runId: world.runId, expectedRevision: 1 });
    assert.equal(payloadsOf(hooks).length, 1, 'the replayed attempt announces nothing');
  });

  it('that ended before this client’s publisher existed is not announced by it', async () => {
    const world = iterativeCommandWorld({ steps: 1 });
    const hooks = publishing(world);
    await world.start();
    await world.take('blast');
    await world.take('stoke', { attemptId: 'final-2' });
    assert.equal(payloadsOf(hooks).length, 1);
    const fresh = publishing(world);
    await world.take('stoke', { attemptId: 'final-2' });
    await world.take('stoke', { attemptId: 'final-3', expectedRevision: 99 });
    assert.equal(payloadsOf(fresh).length, 0);
  });
});
