/**
 * The composed crafting hook publisher reads Foundry's `Hooks`, user, users, clock and actor lookup
 * and the facade's crafting system, recipe and visibility services when it publishes.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { composeCraftingHookPublisher } from '../../src/bootstrap/composeServices.js';
import { CraftingHookPublisher } from '../../src/systems/CraftingHookPublisher.js';
import { payloadsOf, recordingHooks } from '../helpers/craftingHookRecorder.js';

const PLAYER = Object.freeze({ id: 'player-1', isGM: false });
const GM = Object.freeze({ id: 'gm-1', isGM: true });
const ACTOR = Object.freeze({ id: 'actor-1', uuid: 'Actor.actor-1' });
const CHEST = Object.freeze({ id: 'chest', uuid: 'Actor.chest' });

const saved = ['Hooks', 'game', 'fromUuidSync'].map((name) => [name, globalThis[name]]);
afterEach(() => {
  for (const [name, value] of saved) Object.assign(globalThis, { [name]: value });
});

/** Foundry globals and a facade whose services answer for one system and one recipe. */
function composed(mode) {
  const hooks = recordingHooks();
  const accessCalls = [];
  Object.assign(globalThis, {
    Hooks: hooks,
    game: {
      user: GM,
      users: { get: (id) => [GM, PLAYER].find((user) => user.id === id) ?? null },
      time: { worldTime: 900 },
    },
    fromUuidSync: (uuid) => (uuid === CHEST.uuid ? CHEST : null),
  });
  const fabricate = {
    craftingSystemManager: {
      getSystem: (id) => (id === 'sys-1' ? { id, resolutionMode: mode } : null),
    },
    recipeManager: { getRecipe: (id) => (id === 'recipe-1' ? { id, name: 'Iron Sword' } : null) },
    recipeVisibilityService: {
      evaluateRecipeAccess: (args) => {
        accessCalls.push(args);
        return { visible: true };
      },
    },
  };
  return { publisher: composeCraftingHookPublisher(fabricate), hooks, accessCalls };
}

const run = {
  id: 'run-1',
  userId: PLAYER.id,
  craftingSystemId: 'sys-1',
  recipeId: 'recipe-1',
  componentSourceActorUuids: [CHEST.uuid],
  status: 'succeeded',
  steps: [{ status: 'succeeded', lastCheckResult: { data: { outcomeId: 'tier-fine' } } }],
};

describe('the composed crafting hook publisher', () => {
  it('publishes through Foundry hooks with the facade’s names, the clock and the viewer', () => {
    const { publisher, hooks } = composed('routedByCheck');
    assert.ok(publisher instanceof CraftingHookPublisher);
    publisher.publishCraftRun({ actor: ACTOR, run });
    const payloads = payloadsOf(hooks);
    assert.equal(payloads.length, 1);
    assert.deepEqual(
      {
        recipeName: payloads[0].recipeName,
        resolutionMode: payloads[0].resolutionMode,
        viewerId: payloads[0].viewerId,
        userId: payloads[0].userId,
        worldTime: payloads[0].worldTime,
        outcomeId: payloads[0].outcomeId,
      },
      {
        recipeName: 'Iron Sword',
        resolutionMode: 'routedByCheck',
        viewerId: GM.id,
        userId: PLAYER.id,
        worldTime: 900,
        outcomeId: 'tier-fine',
      }
    );
  });

  it('judges an alchemy recipe for its initiator with the run’s resolved component sources', () => {
    const { publisher, accessCalls } = composed('alchemy');
    publisher.publishCraftRun({ actor: ACTOR, run });
    assert.equal(accessCalls.length, 1);
    assert.equal(accessCalls[0].viewer, PLAYER);
    assert.equal(accessCalls[0].craftingActor, ACTOR);
    assert.equal(accessCalls[0].recipe.id, 'recipe-1');
    assert.deepEqual(accessCalls[0].componentSourceActors, [CHEST]);
  });
});
