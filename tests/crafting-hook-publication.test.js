/**
 * `fabricate.crafting.runCompleted` through its publisher and the versioned command wrapper: its
 * payload, the run states that announce and the ones that do not, its redaction, its containment,
 * and the client a versioned command publishes on.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CRAFTING_HOOKS, FABRICATE_HOOKS } from '../src/config/hooks.js';
import {
  CraftingHookPublisher,
  withCraftingRunPublication,
} from '../src/systems/CraftingHookPublisher.js';

import { bootstrapJournalRealms } from './helpers/bootstrapJournalRealms.js';
import { payloadsOf, recordingHooks } from './helpers/craftingHookRecorder.js';

const RUN_COMPLETED = CRAFTING_HOOKS.RUN_COMPLETED;
const GM = Object.freeze({ id: 'gm-1', isGM: true });
const PLAYER = Object.freeze({ id: 'player-1', isGM: false });
const ACTOR = Object.freeze({ id: 'actor-1', uuid: 'Actor.actor-1' });
const SYSTEM = Object.freeze({ id: 'sys-1', resolutionMode: 'routedByCheck' });
const ALCHEMY = Object.freeze({ id: 'sys-alchemy', resolutionMode: 'alchemy' });
const RECIPE = Object.freeze({ id: 'recipe-1', name: 'Iron Sword' });
const BREW = Object.freeze({ id: 'brew-1', name: 'Healing Draught' });

/** A publisher over recorded hooks; `visible` answers whether a recipe's initiator may see it. */
function publisherFor({
  viewer = GM,
  visible = true,
  hooks = recordingHooks(),
  worldTime = 50,
} = {}) {
  const publisher = new CraftingHookPublisher({
    hooks,
    nowWorldTime: () => worldTime,
    currentUser: () => viewer,
    getUser: (userId) => [GM, PLAYER].find((user) => user.id === userId) ?? null,
    getSystem: (id) => [SYSTEM, ALCHEMY].find((system) => system.id === id) ?? null,
    getRecipe: (id) => [RECIPE, BREW].find((recipe) => recipe.id === id) ?? null,
    recipeAccess: () => ({ visible }),
  });
  return { publisher, hooks };
}

const created = (itemUuid, componentId, quantity) => ({
  actorUuid: ACTOR.uuid,
  itemUuid,
  name: 'Made',
  quantity,
  componentId,
});

/** A two-stage run record in the shape `CraftingRunManager.completeRun` archives. */
function craftRun(overrides = {}) {
  return {
    id: 'run-1',
    actorUuid: ACTOR.uuid,
    userId: PLAYER.id,
    craftingSystemId: SYSTEM.id,
    recipeId: RECIPE.id,
    status: 'succeeded',
    currentStepIndex: null,
    steps: [
      { status: 'succeeded', createdResults: [created('Item.a', 'blade', 1)] },
      {
        status: 'succeeded',
        lastCheckResult: { success: true, data: { outcomeId: 'tier-fine' } },
        createdResults: [created('Item.b', 'hilt', 2)],
      },
    ],
    ...overrides,
  };
}

describe('the crafting hook name', () => {
  it('is published under the crafting family of the public hooks', () => {
    assert.equal(FABRICATE_HOOKS.crafting, CRAFTING_HOOKS);
    assert.equal(RUN_COMPLETED, 'fabricate.crafting.runCompleted');
  });
});

describe('a crafting run payload', () => {
  it('carries every field from the run record, the viewer and the world clock', () => {
    const { publisher, hooks } = publisherFor();
    const run = craftRun();
    publisher.publishCraftRun({ actor: ACTOR, run, initiatedBy: 'timed' });
    assert.deepEqual(payloadsOf(hooks), [
      {
        schemaVersion: 1,
        kind: 'craft',
        resolutionMode: SYSTEM.resolutionMode,
        status: 'succeeded',
        initiatedBy: 'timed',
        userId: PLAYER.id,
        viewerId: GM.id,
        actorId: ACTOR.id,
        actorUuid: ACTOR.uuid,
        craftingSystemId: SYSTEM.id,
        recipeId: RECIPE.id,
        recipeName: RECIPE.name,
        outcomeId: 'tier-fine',
        secretCheck: false,
        createdItems: [
          { itemUuid: 'Item.a', componentId: 'blade', quantity: 1 },
          { itemUuid: 'Item.b', componentId: 'hilt', quantity: 2 },
        ],
        runId: run.id,
        worldTime: 50,
      },
    ]);
  });

  it('announces a failed run, reading the outcome off the stage that ended it', () => {
    const { publisher, hooks } = publisherFor();
    const run = craftRun({ status: 'failed' });
    run.steps[1] = {
      status: 'failed',
      lastCheckResult: { success: false, data: { outcomeId: 'tier-botch' } },
      createdResults: [],
    };
    run.steps.push({ status: 'pending', lastCheckResult: { data: { outcomeId: 'unreached' } } });
    publisher.publishCraftRun({ actor: ACTOR, run });
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.status, 'failed');
    assert.equal(payload.outcomeId, 'tier-botch');
    assert.equal(payload.initiatedBy, 'immediate');
    assert.deepEqual(payload.createdItems, [
      { itemUuid: 'Item.a', componentId: 'blade', quantity: 1 },
    ]);
  });

  it('is a frozen copy: a subscriber cannot write it, and a later run write does not reach it', () => {
    const { publisher, hooks } = publisherFor();
    const run = craftRun();
    const refusals = [];
    hooks.callAll = (name, payload) => {
      hooks.calls.push({ name, payload });
      for (const write of [
        () => Object.assign(payload, { status: 'failed' }),
        () => {
          payload.createdItems.push({});
        },
        () => Object.assign(payload.createdItems[0], { quantity: 99 }),
      ]) {
        assert.throws(write, TypeError);
        refusals.push(true);
      }
    };
    publisher.publishCraftRun({ actor: ACTOR, run });
    assert.equal(refusals.length, 3);
    assert.equal(run.status, 'succeeded');
    assert.equal(run.steps[0].createdResults[0].quantity, 1);
    run.steps[0].createdResults[0].itemUuid = 'Item.changed';
    assert.equal(payloadsOf(hooks)[0].createdItems[0].itemUuid, 'Item.a');
  });

  it('counts a created item with no recorded quantity as one, and a missing clock as zero', () => {
    const { publisher, hooks } = publisherFor({ worldTime: null });
    const run = craftRun();
    delete run.steps[0].createdResults[0].quantity;
    publisher.publishCraftRun({ actor: ACTOR, run });
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.createdItems[0].quantity, 1);
    assert.equal(payload.worldTime, 0);
  });

  it('reports any initiation but a timed one as immediate', () => {
    const { publisher, hooks } = publisherFor();
    publisher.publishCraftRun({ actor: ACTOR, run: craftRun(), initiatedBy: 'scheduled' });
    assert.equal(payloadsOf(hooks)[0].initiatedBy, 'immediate');
  });

  it('keeps a craft and a salvage that share a run id apart', () => {
    const { publisher, hooks } = publisherFor();
    publisher.publishCraftRun({ actor: ACTOR, run: craftRun({ id: 'shared' }) });
    publisher.publishSalvageRun({ actor: ACTOR, run: { id: 'shared' }, status: 'succeeded' });
    assert.deepEqual(
      payloadsOf(hooks).map((payload) => payload.kind),
      ['craft', 'salvage']
    );
  });

  it('names no salvage source on a craft', () => {
    const { publisher, hooks } = publisherFor();
    publisher.publishCraftRun({ actor: ACTOR, run: craftRun() });
    const [payload] = payloadsOf(hooks);
    assert.equal(Object.hasOwn(payload, 'sourceComponentId'), false);
    assert.equal(Object.hasOwn(payload, 'sourceItemUuid'), false);
  });
});

describe('which crafting run states announce', () => {
  for (const status of ['inProgress', 'waitingTime', 'cancelled']) {
    it(`a ${status} run announces nothing`, () => {
      const { publisher, hooks } = publisherFor();
      publisher.publishCraftRun({ actor: ACTOR, run: craftRun({ status }) });
      assert.equal(payloadsOf(hooks).length, 0);
    });
  }

  it('a terminal run owing an award choice waits until the choice settles', () => {
    const { publisher, hooks } = publisherFor();
    const run = craftRun();
    run.steps[1].pendingAwardChoices = [{ choiceId: 'pick', settledAt: null }];
    publisher.publishCraftRun({ actor: ACTOR, run });
    assert.equal(payloadsOf(hooks).length, 0);
    run.steps[1].pendingAwardChoices[0].settledAt = 70;
    publisher.publishCraftRun({ actor: ACTOR, run });
    assert.equal(payloadsOf(hooks).length, 1);
  });

  it('a run announces once on a client however often it is offered', () => {
    const { publisher, hooks } = publisherFor();
    publisher.publishCraftRun({ actor: ACTOR, run: craftRun() });
    publisher.publishCraftRun({ actor: ACTOR, run: craftRun() });
    publisher.publishCraftRun({ actor: ACTOR, run: craftRun({ id: 'run-2' }) });
    assert.deepEqual(
      payloadsOf(hooks).map((payload) => payload.runId),
      ['run-1', 'run-2']
    );
  });
});

describe('redaction', () => {
  const alchemyRun = (overrides = {}) =>
    craftRun({ craftingSystemId: ALCHEMY.id, recipeId: BREW.id, ...overrides });
  const redactedFields = ({ recipeId, recipeName, outcomeId, createdItems }) => ({
    recipeId,
    recipeName,
    outcomeId,
    createdItems,
  });
  const REDACTED = { recipeId: null, recipeName: null, outcomeId: null, createdItems: [] };

  it('a failed alchemy attempt publishes no recipe, outcome or items, even on a GM client', () => {
    const { publisher, hooks } = publisherFor();
    publisher.publishCraftRun({ actor: ACTOR, run: alchemyRun({ status: 'failed' }) });
    assert.deepEqual(redactedFields(payloadsOf(hooks)[0]), REDACTED);
  });

  it('a recipe-less fizzle is a failed craft with nothing named', () => {
    const { publisher, hooks } = publisherFor();
    const fizzle = {
      id: 'fizzle-1',
      userId: PLAYER.id,
      craftingSystemId: ALCHEMY.id,
      recipeId: null,
      isFizzle: true,
      status: 'failed',
      steps: [],
      createdResults: [],
    };
    publisher.publishCraftRun({ actor: ACTOR, run: fizzle });
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.kind, 'craft');
    assert.equal(payload.status, 'failed');
    assert.equal(payload.resolutionMode, ALCHEMY.resolutionMode);
    assert.deepEqual(redactedFields(payload), REDACTED);
  });

  it('a successful brew its initiator has not discovered is redacted', () => {
    const { publisher, hooks } = publisherFor({ visible: false });
    publisher.publishCraftRun({ actor: ACTOR, run: alchemyRun() });
    assert.deepEqual(redactedFields(payloadsOf(hooks)[0]), REDACTED);
  });

  it('a successful brew its initiator has discovered names its recipe and items', () => {
    const { publisher, hooks } = publisherFor({ visible: true });
    publisher.publishCraftRun({ actor: ACTOR, run: alchemyRun() });
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.recipeId, BREW.id);
    assert.equal(payload.recipeName, BREW.name);
    assert.equal(payload.createdItems.length, 2);
  });

  it('a brew whose initiator is unknown is redacted', () => {
    const { publisher, hooks } = publisherFor({ visible: true });
    publisher.publishCraftRun({ actor: ACTOR, run: alchemyRun({ userId: 'nobody' }) });
    assert.deepEqual(redactedFields(payloadsOf(hooks)[0]), REDACTED);
  });

  it('a brew whose recipe no longer exists is redacted, whatever access answers', () => {
    const { publisher, hooks } = publisherFor({ visible: true });
    publisher.publishCraftRun({ actor: ACTOR, run: alchemyRun({ recipeId: 'deleted' }) });
    assert.deepEqual(redactedFields(payloadsOf(hooks)[0]), REDACTED);
  });

  it('a brew whose access cannot be judged is redacted', () => {
    const { publisher, hooks } = publisherFor({ visible: true });
    publisher.recipeAccess = () => undefined;
    publisher.publishCraftRun({ actor: ACTOR, run: alchemyRun() });
    assert.deepEqual(redactedFields(payloadsOf(hooks)[0]), REDACTED);
  });

  it('a failed craft outside alchemy keeps its recipe and failure awards', () => {
    const { publisher, hooks } = publisherFor({ visible: false });
    const run = craftRun({ status: 'failed' });
    run.steps[1].status = 'failed';
    publisher.publishCraftRun({ actor: ACTOR, run });
    assert.equal(payloadsOf(hooks)[0].recipeId, RECIPE.id);
    assert.equal(payloadsOf(hooks)[0].createdItems.length, 2);
  });

  it('a run whose initiator cannot see its recipe had secret checks: marked on a GM client, redacted on a player client', () => {
    const gm = publisherFor({ viewer: GM, visible: false });
    gm.publisher.publishCraftRun({ actor: ACTOR, run: craftRun() });
    const [kept] = payloadsOf(gm.hooks);
    assert.equal(kept.secretCheck, true);
    assert.equal(kept.outcomeId, 'tier-fine');
    assert.equal(kept.recipeId, RECIPE.id);
    const player = publisherFor({ viewer: PLAYER, visible: false });
    player.publisher.publishCraftRun({ actor: ACTOR, run: craftRun() });
    const [hidden] = payloadsOf(player.hooks);
    assert.equal(hidden.secretCheck, true);
    assert.deepEqual(redactedFields(hidden), REDACTED);
  });

  it('a run a GM started is never secret, and a recorded result field does not make it so', () => {
    const run = craftRun({ userId: GM.id });
    Object.assign(run.steps[1].lastCheckResult, { secret: true, visibility: { secret: true } });
    const { publisher, hooks } = publisherFor({ viewer: PLAYER, visible: false });
    publisher.publishCraftRun({ actor: ACTOR, run });
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.secretCheck, false);
    assert.equal(payload.outcomeId, 'tier-fine');
  });

  it('judges the initiator with the crafting actor and the run’s component sources', () => {
    const sources = { 'Actor.chest': { id: 'chest' }, 'Actor.gone': null };
    const seen = [];
    const { publisher } = publisherFor();
    publisher.getActor = (uuid) => sources[uuid] ?? null;
    publisher.recipeAccess = (args) => {
      seen.push(args);
      return { visible: true };
    };
    const run = craftRun({ componentSourceActorUuids: ['Actor.chest', 'Actor.gone'] });
    publisher.publishCraftRun({ actor: ACTOR, run });
    assert.deepEqual(seen, [
      {
        recipe: RECIPE,
        viewer: PLAYER,
        craftingActor: ACTOR,
        componentSourceActors: [sources['Actor.chest']],
      },
    ]);
  });
});

describe('containment', () => {
  it('a throwing subscriber and a throwing collaborator never reach the caller', () => {
    const warn = console.warn;
    const warnings = [];
    console.warn = (...args) => {
      warnings.push(args);
    };
    try {
      const hooks = {
        callAll: () => {
          throw new Error('subscriber failed');
        },
      };
      const { publisher } = publisherFor({ hooks });
      assert.doesNotThrow(() => publisher.publishCraftRun({ actor: ACTOR, run: craftRun() }));
      publisher.getSystem = () => {
        throw new Error('system lookup failed');
      };
      assert.doesNotThrow(() =>
        publisher.publishCraftRun({ actor: ACTOR, run: craftRun({ id: 'run-2' }) })
      );
      assert.doesNotThrow(() => publisher.publishSalvageRun({ status: 'succeeded', run: {} }));
      assert.equal(warnings.length, 3, 'each contained failure is reported once');
    } finally {
      console.warn = warn;
    }
  });
});

describe('a salvage payload', () => {
  const salvage = (publisher, overrides = {}) =>
    publisher.publishSalvageRun({
      actor: ACTOR,
      run: { id: 'salvage-1', userId: PLAYER.id },
      status: 'succeeded',
      craftingSystemId: SYSTEM.id,
      componentId: 'ore',
      sourceItemUuid: 'Item.ore',
      resolutionMode: 'routed',
      createdResults: [created('Item.shard', 'shard', 2)],
      checkResult: { success: true, data: { outcomeId: 'tier-fine' } },
      ...overrides,
    });

  it('carries every field, with no recipe and its salvaged source', () => {
    const { publisher, hooks } = publisherFor();
    salvage(publisher);
    assert.deepEqual(payloadsOf(hooks), [
      {
        schemaVersion: 1,
        kind: 'salvage',
        resolutionMode: 'routed',
        status: 'succeeded',
        initiatedBy: 'immediate',
        userId: PLAYER.id,
        viewerId: GM.id,
        actorId: ACTOR.id,
        actorUuid: ACTOR.uuid,
        craftingSystemId: SYSTEM.id,
        recipeId: null,
        recipeName: null,
        sourceComponentId: 'ore',
        sourceItemUuid: 'Item.ore',
        outcomeId: 'tier-fine',
        secretCheck: false,
        createdItems: [{ itemUuid: 'Item.shard', componentId: 'shard', quantity: 2 }],
        runId: 'salvage-1',
        worldTime: 50,
      },
    ]);
  });

  it('a salvage with no run record names the publishing user as its initiator', () => {
    const { publisher, hooks } = publisherFor();
    salvage(publisher, { run: null });
    salvage(publisher, { run: null });
    assert.deepEqual(
      payloadsOf(hooks).map((entry) => [entry.userId, entry.runId]),
      [
        [GM.id, null],
        [GM.id, null],
      ]
    );
  });

  it('announces nothing for a status that is not terminal, and each salvage run once', () => {
    const { publisher, hooks } = publisherFor();
    salvage(publisher, { status: 'cancelled', run: { id: 'salvage-cancelled' } });
    salvage(publisher);
    salvage(publisher);
    assert.equal(payloadsOf(hooks).length, 1);
  });

  it('a salvage check is never secret, so a player client sees its outcome and awards', () => {
    const { publisher, hooks } = publisherFor({ viewer: PLAYER, visible: false });
    salvage(publisher);
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.secretCheck, false);
    assert.equal(payload.outcomeId, 'tier-fine');
    assert.equal(payload.createdItems.length, 1);
  });

  it('remembers a bounded number of announced runs, forgetting the oldest first', () => {
    const { publisher, hooks } = publisherFor();
    const announce = (id) => salvage(publisher, { run: { id, userId: PLAYER.id } });
    for (let index = 0; index <= 500; index += 1) announce(`run-${index}`);
    assert.equal(payloadsOf(hooks).length, 501);
    announce('run-500');
    announce('run-2');
    assert.equal(payloadsOf(hooks).length, 501, 'every run but the oldest is still remembered');
    announce('run-0');
    assert.equal(payloadsOf(hooks).length, 502, 'the oldest was forgotten');
  });
});

/** Run-completing commands over a run store, each moving the stored run as the engine would. */
function commandWorld(run) {
  const store = { run };
  const { publisher, hooks } = publisherFor();
  const move = (next) => async () => {
    store.run = { ...store.run, ...next };
    return { success: true, runId: store.run.id, status: store.run.status };
  };
  const base = {
    getRun: ({ runId }) => (store.run?.id === runId ? store.run : null),
    execute: move({ status: 'succeeded' }),
    takeAction: move({ status: 'failed' }),
    settleRest: move({ status: 'succeeded' }),
    beginStep: move({ status: 'inProgress' }),
    cancel: move({ status: 'cancelled' }),
  };
  return { store, hooks, publisher, base };
}

describe('the versioned command wrapper', () => {
  const command = (store, extra = {}) => ({ actor: ACTOR, run: store.run, payload: {}, ...extra });

  it('announces a run an execute carried to its terminal, immediate unless world time sent it', async () => {
    for (const [payload, initiatedBy] of [
      [{}, 'immediate'],
      [{ trigger: 'worldTime' }, 'timed'],
    ]) {
      const world = commandWorld(craftRun({ status: 'inProgress' }));
      const ops = withCraftingRunPublication(world.base, () => world.publisher);
      const result = await ops.execute(command(world.store, { payload }));
      assert.equal(result.success, true);
      assert.deepEqual(
        payloadsOf(world.hooks).map((entry) => [entry.status, entry.initiatedBy]),
        [['succeeded', initiatedBy]]
      );
    }
  });

  it('a world-time trigger on a command other than execute is not timed', async () => {
    const world = commandWorld(craftRun({ status: 'inProgress' }));
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await ops.takeAction(command(world.store, { payload: { trigger: 'worldTime' } }));
    assert.equal(payloadsOf(world.hooks)[0].initiatedBy, 'immediate');
  });

  it('a reply that names no run announces the run the command carried', async () => {
    const world = commandWorld(craftRun({ status: 'inProgress' }));
    world.base.execute = async () => {
      world.store.run = { ...world.store.run, status: 'succeeded' };
      return { success: true };
    };
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await ops.execute(command(world.store));
    assert.deepEqual(
      payloadsOf(world.hooks).map((payload) => payload.runId),
      ['run-1']
    );
  });

  it('a settled rest is timed and an iterative attempt that ends the run is immediate', async () => {
    const rest = commandWorld(craftRun({ status: 'inProgress' }));
    await withCraftingRunPublication(rest.base, () => rest.publisher).settleRest(
      command(rest.store)
    );
    assert.equal(payloadsOf(rest.hooks)[0].initiatedBy, 'timed');
    const attempt = commandWorld(craftRun({ status: 'inProgress' }));
    await withCraftingRunPublication(attempt.base, () => attempt.publisher).takeAction(
      command(attempt.store)
    );
    assert.deepEqual(
      payloadsOf(attempt.hooks).map((entry) => [entry.status, entry.initiatedBy]),
      [['failed', 'immediate']]
    );
  });

  it('a stage that leaves the run in progress, and a cancel, announce nothing', async () => {
    const world = commandWorld(craftRun({ status: 'inProgress' }));
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await ops.beginStep(command(world.store));
    await ops.cancel(command(world.store));
    assert.equal(world.store.run.status, 'cancelled');
    assert.equal(payloadsOf(world.hooks).length, 0);
  });

  it('a command on a run that had already announced does not announce it again', async () => {
    const world = commandWorld(craftRun());
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await ops.execute(command(world.store));
    assert.equal(payloadsOf(world.hooks).length, 0);
  });

  it('a refused command leaves the run as it was and announces nothing', async () => {
    const world = commandWorld(craftRun({ status: 'inProgress' }));
    world.base.execute = async () => ({ success: false, code: 'STALE_RUN_REVISION' });
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await ops.execute(command(world.store));
    assert.equal(payloadsOf(world.hooks).length, 0);
  });

  it('a command that throws rethrows and announces nothing', async () => {
    const world = commandWorld(craftRun({ status: 'inProgress' }));
    const failure = Object.assign(new Error('effect failed'), { code: 'RECOVERY_REQUIRED' });
    world.base.execute = async () => {
      world.store.run = { ...world.store.run, status: 'succeeded' };
      throw failure;
    };
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await assert.rejects(ops.execute(command(world.store)), (error) => error === failure);
    assert.equal(payloadsOf(world.hooks).length, 0);
  });

  it('a fizzle with no prior run announces the run it recorded', async () => {
    const world = commandWorld(null);
    world.base.executeAlchemyFizzle = async () => {
      world.store.run = {
        id: 'fizzle-1',
        userId: PLAYER.id,
        craftingSystemId: ALCHEMY.id,
        recipeId: null,
        isFizzle: true,
        status: 'failed',
        steps: [],
      };
      return { success: false, runId: 'fizzle-1', disposition: 'no-match' };
    };
    const ops = withCraftingRunPublication(world.base, () => world.publisher);
    await ops.executeAlchemyFizzle({ actor: ACTOR, run: null, payload: {} });
    assert.deepEqual(
      payloadsOf(world.hooks).map((entry) => [entry.runId, entry.status]),
      [['fizzle-1', 'failed']]
    );
  });

  it('a failing run lookup never reaches the caller, and other members pass through', async () => {
    const world = commandWorld(craftRun({ status: 'inProgress' }));
    world.base.getRun = () => {
      throw new Error('lookup failed');
    };
    world.base.describeCheck = () => 'described';
    const warn = console.warn;
    console.warn = () => {};
    try {
      const ops = withCraftingRunPublication(world.base, () => world.publisher);
      const result = await ops.execute(command(world.store));
      assert.equal(result.success, true);
      assert.equal(ops.describeCheck, world.base.describeCheck);
      assert.equal(ops.cancel, world.base.cancel);
    } finally {
      console.warn = warn;
    }
  });
});

describe('the client each versioned command publishes on', () => {
  it('a player command executes on the GM, which announces once, and the player never does', async () => {
    let run = { id: 'run-1', lifecycleVersion: 1, runRevision: 1, status: 'inProgress', steps: [] };
    const gm = publisherFor({ viewer: { id: 'gm', isGM: true } });
    const player = publisherFor({ viewer: { id: 'player', isGM: false } });
    const realms = bootstrapJournalRealms({
      startVersionedRun: async () => ({ success: false }),
      gm: {
        craftingHookPublisher: gm.publisher,
        craftingEngine: {
          describeVersionedStageCheck: async () => ({ required: false }),
          executeVersionedStage: async () => {
            run = { ...run, status: 'succeeded', runRevision: 2, currentStepIndex: null };
            return { success: true, runId: run.id, status: run.status, runRevision: 2 };
          },
        },
        craftingRunManager: { getRun: () => run, invalidateCache: () => {} },
      },
      player: { craftingHookPublisher: player.publisher },
    });
    try {
      const reply = await realms.send({
        runId: 'run-1',
        expectedRevision: 1,
        action: 'execute',
        payload: {},
      });
      await realms.handled();
      assert.equal(reply.success, true);
      assert.deepEqual(
        payloadsOf(gm.hooks).map((entry) => [entry.runId, entry.viewerId]),
        [['run-1', 'gm']]
      );
      assert.equal(payloadsOf(player.hooks).length, 0);
    } finally {
      realms.restore();
    }
  });
});
