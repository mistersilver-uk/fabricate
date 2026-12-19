/**
 * `fabricate.crafting.runCompleted` from the real engine: a versioned run and its award choice, a
 * legacy craft and brew on the calling client, and a salvage, timed salvage and bulk salvage.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CraftingHookPublisher,
  withCraftingRunPublication,
} from '../src/systems/CraftingHookPublisher.js';

import { craftWithGroup, pickGroup } from './helpers/choiceGroupWorld.js';
import { payloadsOf, recordingHooks } from './helpers/craftingHookRecorder.js';
import { craftProbe, probeResolutionService } from './helpers/craftPipelineProbe.js';
import { stubRoll } from './helpers/routedCheckEngine.js';
import { salvageRunProbe } from './helpers/salvagePipelineProbe.js';

describe('a real versioned run', () => {
  const recordingPublisher = (world) => {
    const hooks = recordingHooks();
    const publisher = new CraftingHookPublisher({
      hooks,
      currentUser: () => world.gm,
      getUser: () => world.gm,
      getSystem: () => world.system,
      getRecipe: (id) => world.engine.recipeManager.getRecipe(id),
      recipeAccess: () => ({ visible: true }),
    });
    return { hooks, publisher };
  };
  const operations = (world, publisher) =>
    withCraftingRunPublication(
      {
        getRun: ({ actor, runId }) => world.manager().getRun(actor, runId),
        execute: () => world.execute(),
        chooseAward: () => world.settle(['gem']),
      },
      () => publisher
    );

  it('announces after the award choice settles, never at the stage that left it owed', async () => {
    let observed;
    await craftWithGroup(pickGroup(), {
      act: async (world) => {
        const { hooks, publisher } = recordingPublisher(world);
        const ops = operations(world, publisher);
        await ops.execute({ actor: world.actor, run: world.run(), payload: {} });
        const afterStage = payloadsOf(hooks).length;
        const madeAtStage = world.run().steps.flatMap((step) => step.createdResults ?? []).length;
        await ops.chooseAward({ actor: world.actor, run: world.run(), payload: {} });
        observed = { afterStage, madeAtStage, payloads: payloadsOf(hooks), runId: world.runId };
        return {};
      },
    });
    assert.equal(observed.afterStage, 0);
    assert.deepEqual(
      observed.payloads.map((entry) => [entry.runId, entry.status, entry.kind]),
      [[observed.runId, 'succeeded', 'craft']]
    );
    const { createdItems } = observed.payloads[0];
    assert.equal(createdItems.length, observed.madeAtStage + 1, 'the settled pick joins them');
    assert.deepEqual(
      { componentId: createdItems.at(-1).componentId, quantity: createdItems.at(-1).quantity },
      { componentId: 'award-stage-0', quantity: 2 }
    );
  });

  it('a stage the world-time sweep resolves announces once, as timed', async () => {
    let observed;
    await craftWithGroup(pickGroup(), {
      onSteps: [],
      stageCount: 2,
      checked: false,
      act: async (world) => {
        const { hooks, publisher } = recordingPublisher(world);
        const ops = withCraftingRunPublication(
          {
            getRun: ({ actor, runId }) => world.manager().getRun(actor, runId),
            execute: ({ payload }) =>
              world.engine.executeVersionedStage(
                world.request(`sweep-${world.run().runRevision}`, {
                  expectedRevision: world.run().runRevision,
                  trigger: payload.trigger,
                })
              ),
          },
          () => publisher
        );
        world.engine.versionedRunAuthority.requestExecute = (candidate) =>
          ops.execute({
            actor: world.actor,
            run: world.run(),
            payload: { trigger: candidate.trigger },
          });
        await world.execute();
        await world.manager().setCompletionMode(world.actor, world.run().id, 'worldTime', {
          expectedRevision: world.run().runRevision,
        });
        await world.begin();
        const beforeSweep = payloadsOf(hooks).length;
        globalThis.game.time.worldTime += 60;
        await world.engine.processVersionedWorldTime({ worldTime: globalThis.game.time.worldTime });
        await world.engine.processVersionedWorldTime({ worldTime: globalThis.game.time.worldTime });
        observed = { beforeSweep, payloads: payloadsOf(hooks), run: world.run() };
        return {};
      },
    });
    assert.equal(observed.beforeSweep, 0);
    assert.equal(observed.run.status, 'succeeded');
    assert.deepEqual(
      observed.payloads.map((entry) => [entry.runId, entry.status, entry.initiatedBy]),
      [[observed.run.id, 'succeeded', 'timed']]
    );
  });

  it('announces a stage that ends the run once', async () => {
    let observed;
    await craftWithGroup(pickGroup(), {
      onSteps: [],
      act: async (world) => {
        const { hooks, publisher } = recordingPublisher(world);
        const ops = operations(world, publisher);
        await ops.execute({ actor: world.actor, run: world.run(), payload: {} });
        observed = { payloads: payloadsOf(hooks), run: world.run() };
        return {};
      },
    });
    assert.deepEqual(
      observed.payloads.map((entry) => [entry.runId, entry.status, entry.recipeId]),
      [[observed.run.id, 'succeeded', observed.run.recipeId]]
    );
  });
});

/** A legacy craft world whose engine publishes on recorded hooks. */
function legacyCraft(spec = {}, { visible = true } = {}) {
  const world = craftProbe(spec);
  const hooks = recordingHooks();
  world.engine.hookPublisher = new CraftingHookPublisher({
    hooks,
    currentUser: () => globalThis.game.user,
    getUser: () => globalThis.game.user,
    getSystem: () => world.system,
    getRecipe: () => world.recipe,
    recipeAccess: () => ({ visible }),
  });
  return { world, hooks };
}

const PASS_FAIL = { rollFormula: '1d20', dc: 15, thresholdMode: 'meet' };
const INACTIVE_EVALUATION = { product: 'sum', direction: 'over' };
const TIERS = [
  { id: 't-fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
  { id: 't-botch', name: 'Botch', success: false, breakTools: false, dc: -10 },
];
const ROUTED = {
  evaluation: INACTIVE_EVALUATION,
  rollFormula: '1d20',
  dc: 15,
  thresholdMode: 'meet',
  dcMode: 'static',
  type: 'relative',
  relativeOutcomes: TIERS,
  fixedOutcomes: [],
  tiers: [],
  checkBreakage: { triggers: [] },
};

describe('a legacy craft publishes on the calling client', () => {
  it('a success announces its recipe and created items', async () => {
    const { world, hooks } = legacyCraft();
    await world.craft();
    const [payload] = payloadsOf(hooks);
    assert.equal(payloadsOf(hooks).length, 1);
    assert.equal(payload.kind, 'craft');
    assert.equal(payload.status, 'succeeded');
    assert.equal(payload.recipeId, world.recipe.id);
    assert.equal(payload.viewerId, globalThis.game.user.id);
    assert.equal(payload.actorId, world.craftingActor.id);
    assert.equal(payload.actorUuid, world.craftingActor.uuid);
    assert.deepEqual(
      payload.createdItems.map((entry) => entry.componentId),
      ['plank']
    );
  });

  it('a craft its player initiator cannot see marks its checks secret and hides the outcome from a player client', async () => {
    const player = { id: 'player-probe', isGM: false };
    const routed = (viewer) => {
      const { world, hooks } = legacyCraft(
        {
          resolutionMode: 'routedByCheck',
          craftingCheck: { enabled: true, routed: ROUTED, consumption: {} },
          resolutionService: probeResolutionService({ mode: 'routedByCheck' }),
        },
        { visible: false }
      );
      world.engine.hookPublisher.currentUser = () => viewer;
      world.engine.hookPublisher.getUser = () => player;
      return { world, hooks };
    };
    const onPlayer = routed(player);
    stubRoll(18, [{ number: 1, faces: 20, total: 18 }]);
    await onPlayer.world.craft();
    const [hidden] = payloadsOf(onPlayer.hooks);
    assert.equal(hidden.secretCheck, true);
    assert.equal(hidden.outcomeId, null);
    assert.equal(hidden.recipeId, null);
    const onGm = routed(globalThis.game.user);
    stubRoll(18, [{ number: 1, faces: 20, total: 18 }]);
    await onGm.world.craft();
    const [kept] = payloadsOf(onGm.hooks);
    assert.equal(kept.secretCheck, true);
    assert.equal(kept.outcomeId, 't-fine');
  });

  it('a failed check announces a failed run', async () => {
    const { world, hooks } = legacyCraft({
      craftingCheck: { enabled: true, simple: PASS_FAIL, consumption: {} },
    });
    stubRoll(5, [{ number: 1, faces: 20, total: 5 }]);
    await world.craft();
    assert.deepEqual(
      payloadsOf(hooks).map((entry) => entry.status),
      ['failed']
    );
  });

  it('a timed step announces only when it finishes', async () => {
    const steps = [
      {
        ingredients: [{ componentId: 'wood', quantity: 2 }],
        results: [{ componentId: 'plank', quantity: 1 }],
        timeRequirement: { hours: 1 },
      },
    ];
    const { world, hooks } = legacyCraft({ steps, worldTime: 1000 });
    await world.craft();
    const { id: runId } = world.runManager.getActiveRuns(world.craftingActor)[0];
    await world.craft(null, { runId });
    assert.equal(payloadsOf(hooks).length, 0);
    world.advanceClock(3600);
    await world.craft(null, { runId });
    assert.deepEqual(
      payloadsOf(hooks).map((entry) => [entry.runId, entry.status]),
      [[runId, 'succeeded']]
    );
  });

  it('a two-stage craft announces once, at its last stage, with both stages’ items', async () => {
    const steps = [
      { ingredients: [{ componentId: 'wood', quantity: 1 }], results: [{ componentId: 'plank' }] },
      { ingredients: [{ componentId: 'wood', quantity: 1 }], results: [{ componentId: 'beam' }] },
    ];
    const { world, hooks } = legacyCraft({ steps });
    await world.craft();
    const runs = world.runManager.getActiveRuns(world.craftingActor);
    if (runs.length > 0) await world.craft(null, { runId: runs[0].id });
    assert.equal(payloadsOf(hooks).length, 1);
    assert.deepEqual(
      payloadsOf(hooks)[0].createdItems.map((entry) => entry.componentId),
      ['plank', 'beam']
    );
  });

  it('a rejected, a misconfigured and a cancelled craft announce nothing', async () => {
    const rejected = legacyCraft({
      resolutionService: probeResolutionService({ validateCheckResult: false }),
    });
    await rejected.world.craft();
    const unrouted = legacyCraft({
      resolutionService: probeResolutionService({
        resolveResultGroups: () => ({ groups: [], meta: { disposition: 'unrouted-tier' } }),
      }),
    });
    await unrouted.world.craft();
    const misconfigured = legacyCraft({
      checkResult: { success: false, misconfigured: true, data: {} },
    });
    await misconfigured.world.craft();
    const cancelled = legacyCraft({ checkResult: { success: false, cancelled: true, data: {} } });
    await cancelled.world.craft(null, { interactive: true });
    for (const { hooks } of [rejected, unrouted, misconfigured, cancelled]) {
      assert.equal(payloadsOf(hooks).length, 0);
    }
  });

  it('a failed brew is redacted, and a discovered successful brew is not', async () => {
    const alchemy = (visible) =>
      legacyCraft(
        {
          resolutionMode: 'alchemy',
          alchemy: { checkMode: 'simple' },
          craftingCheck: { enabled: true, simple: PASS_FAIL, consumption: {} },
          resolutionService: probeResolutionService({ mode: 'alchemy' }),
        },
        { visible }
      );
    const failed = alchemy(true);
    stubRoll(4, [{ number: 1, faces: 20, total: 4 }]);
    await failed.world.craft(null, { isAlchemyAttempt: true });
    assert.equal(payloadsOf(failed.hooks)[0].recipeId, null);
    const brewed = alchemy(true);
    stubRoll(18, [{ number: 1, faces: 20, total: 18 }]);
    await brewed.world.craft(null, { isAlchemyAttempt: true });
    assert.equal(payloadsOf(brewed.hooks)[0].recipeId, brewed.world.recipe.id);
    const undiscovered = alchemy(false);
    stubRoll(18, [{ number: 1, faces: 20, total: 18 }]);
    await undiscovered.world.craft(null, { isAlchemyAttempt: true });
    assert.deepEqual(payloadsOf(undiscovered.hooks)[0].createdItems, []);
  });

  it('an unmatched brew announces its fizzle as a failed craft', async () => {
    const { world, hooks } = legacyCraft({ resolutionMode: 'alchemy', alchemy: {} });
    world.engine.recipeManager.getRecipes = () => [];
    const [wood] = world.stockItems;
    const result = await world.engine.craftAlchemy(
      world.craftingActor,
      [world.sourceActor],
      [{ item: wood, componentId: 'wood' }],
      { craftingSystemId: world.system.id }
    );
    assert.equal(result.disposition, 'no-match');
    assert.deepEqual(
      payloadsOf(hooks).map((entry) => [entry.runId, entry.status, entry.recipeId, entry.actorId]),
      [[result.runId, 'failed', null, world.craftingActor.id]]
    );
  });
});

/** A salvage world whose engine publishes on recorded hooks. */
function salvageWorld(spec = {}) {
  const world = salvageRunProbe({
    salvageCraftingCheck: { simple: { ...PASS_FAIL, dc: 10 }, consumption: {} },
    targets: [
      {
        id: 'ore',
        name: 'Iron Ore',
        quantity: 3,
        ingredientQuantity: 1,
        resultGroups: [
          { id: 'sg-1', results: [{ id: 'sr-1', componentId: 'shard', quantity: 2 }] },
        ],
        ...spec.target,
      },
    ],
    awards: [{ id: 'shard', name: 'Shard' }],
    ...spec.world,
  });
  const hooks = recordingHooks();
  world.engine.hookPublisher = new CraftingHookPublisher({
    hooks,
    currentUser: () => globalThis.game.user,
  });
  return { world, hooks };
}

describe('a salvage publishes when it resolves', () => {
  it('a success names its source and its awards', async () => {
    const { world, hooks } = salvageWorld();
    stubRoll(17, [{ number: 1, faces: 20, total: 17 }]);
    const result = await world.salvage();
    const [payload] = payloadsOf(hooks);
    assert.equal(payloadsOf(hooks).length, 1);
    assert.equal(payload.kind, 'salvage');
    assert.equal(payload.status, 'succeeded');
    assert.equal(payload.initiatedBy, 'immediate');
    assert.equal(payload.resolutionMode, 'simple');
    assert.equal(payload.sourceComponentId, 'ore');
    assert.equal(payload.sourceItemUuid, world.actor.items[0].uuid);
    assert.equal(payload.runId, result.salvageRun.id);
    assert.equal(payload.actorId, world.actor.id);
    assert.equal(payload.actorUuid, world.actor.uuid);
    assert.equal(payload.craftingSystemId, 'sys-salvage');
    assert.deepEqual(
      payload.createdItems.map((entry) => entry.componentId),
      ['shard']
    );
  });

  it('a routed failure names its outcome tier and its failure awards', async () => {
    const { world, hooks } = salvageWorld({
      world: {
        salvageResolutionMode: 'routed',
        salvageCraftingCheck: { routed: { ...ROUTED, dc: 10 } },
        targets: [
          {
            id: 'ore',
            name: 'Iron Ore',
            quantity: 3,
            ingredientQuantity: 1,
            resultGroups: [
              { id: 'sg-1', results: [{ id: 'sr-1', componentId: 'shard', quantity: 2 }] },
              { id: 'sg-fail', role: 'failure', results: [{ id: 'sf-1', componentId: 'slag' }] },
            ],
            outcomeRouting: { Fine: 'sg-1', Botch: 'sg-fail' },
          },
        ],
        awards: [
          { id: 'shard', name: 'Shard' },
          { id: 'slag', name: 'Slag' },
        ],
      },
    });
    stubRoll(3, [{ number: 1, faces: 20, total: 3 }]);
    await world.salvage();
    const [payload] = payloadsOf(hooks);
    assert.equal(payload.status, 'failed');
    assert.equal(payload.resolutionMode, 'routed');
    assert.equal(payload.outcomeId, 't-botch');
    assert.deepEqual(
      payload.createdItems.map((entry) => entry.componentId),
      ['slag']
    );
  });

  it('a salvage with no publisher announces nothing and warns nothing', async () => {
    const { world } = salvageWorld();
    world.engine.hookPublisher = null;
    const warn = console.warn;
    const warnings = [];
    console.warn = (...args) => {
      warnings.push(args);
    };
    try {
      stubRoll(17, [{ number: 1, faces: 20, total: 17 }]);
      assert.equal((await world.salvage()).success, true);
      assert.deepEqual(
        warnings.filter((args) => String(args[0]).includes('hook publication')),
        []
      );
    } finally {
      console.warn = warn;
    }
  });

  it('a throw building the announcement never reaches the salvage', async () => {
    const { world, hooks } = salvageWorld();
    world.engine.hookPublisher = {
      publishSalvageRun: () => {
        throw new Error('publisher failed');
      },
    };
    const warn = console.warn;
    const warnings = [];
    console.warn = (...args) => {
      warnings.push(args);
    };
    try {
      stubRoll(17, [{ number: 1, faces: 20, total: 17 }]);
      const result = await world.salvage();
      assert.equal(result.success, true);
      assert.equal(result.salvageRun.status, 'succeeded');
      assert.equal(warnings.length, 1);
      assert.equal(payloadsOf(hooks).length, 0);
    } finally {
      console.warn = warn;
    }
  });

  it('a failed check announces a failed salvage', async () => {
    const { world, hooks } = salvageWorld();
    stubRoll(2, [{ number: 1, faces: 20, total: 2 }]);
    await world.salvage();
    assert.deepEqual(
      payloadsOf(hooks).map((entry) => entry.status),
      ['failed']
    );
  });

  it('a salvage refused for stock announces nothing', async () => {
    const { world, hooks } = salvageWorld({ target: { quantity: 1, ingredientQuantity: 2 } });
    stubRoll(17, [{ number: 1, faces: 20, total: 17 }]);
    await world.salvage();
    assert.equal(payloadsOf(hooks).length, 0);
  });

  it('a timed salvage announces once, as timed, when world time resolves it', async () => {
    const { world, hooks } = salvageWorld({ target: { timeRequirement: { hours: 1 } } });
    stubRoll(17, [{ number: 1, faces: 20, total: 17 }]);
    await world.salvage();
    assert.equal(payloadsOf(hooks).length, 0);
    await world.processPendingSalvageRuns(3600);
    assert.deepEqual(
      payloadsOf(hooks).map((entry) => [entry.status, entry.initiatedBy]),
      [['succeeded', 'timed']]
    );
  });

  it('a bulk salvage announces once per salvaged item', async () => {
    const shards = [{ id: 'sg-1', results: [{ id: 'sr-1', componentId: 'shard', quantity: 1 }] }];
    const scrap = { id: 'scrap', name: 'Scrap', quantity: 2, ingredientQuantity: 1 };
    const { world, hooks } = salvageWorld({
      world: {
        targets: [
          { id: 'ore', name: 'Iron Ore', quantity: 2, ingredientQuantity: 1, resultGroups: shards },
          { ...scrap, resultGroups: shards },
        ],
      },
    });
    stubRoll(17, [{ number: 1, faces: 20, total: 17 }]);
    await world.bulkSalvage(['ore', 'scrap']);
    const payloads = payloadsOf(hooks);
    assert.deepEqual(
      payloads.map((entry) => entry.sourceComponentId),
      ['ore', 'scrap']
    );
    assert.equal(new Set(payloads.map((entry) => entry.runId)).size, 2);
  });
});
