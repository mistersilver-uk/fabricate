/**
 * A crafting run resolves in the stage order its player sent, held on the run, wherever it is
 * resolved (#3906). The world has a player's client and the active GM's client with different
 * stored orders; every award resolves on the GM's.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { setJournalWriteProgressSink } from '../src/systems/journalEffectSequence.js';
import { definiteEffectRefusal } from '../src/systems/runHistoryEvidence.js';
import { resolveRunRecipe } from '../src/systems/runTerms.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

import { GM, orderWorld, OTHER, PLAYER, SAVED_GLOBALS } from './helpers/craftingOrderWorld.js';

const DAY = 24 * 60 * 60;
const AUTHORED = ['r-a', 'r-b'];
const PLAYERS = ['r-c', 'r-b', 'r-a'];

let saved;
beforeEach(() => {
  saved = Object.fromEntries(SAVED_GLOBALS.map((key) => [key, globalThis[key]]));
});
afterEach(() => {
  setJournalWriteProgressSink(null);
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
});

/** Each request's action and whether it carried an order, and which. */
const sent = (world) =>
  world.deliveries.requests.map(({ action, payload }) => [
    action,
    Object.hasOwn(payload, 'resultOrder') ? payload.resultOrder : 'none',
  ]);

/** A run begun by the player's craft and waiting a day, its stage resolved by a continue. */
async function waitingRun(orders, options = {}) {
  const world = orderWorld({ orders, timed: true, ...options });
  const started = await world.craft(PLAYER);
  assert.equal(started.success, true, started.message);
  assert.equal(world.read().status, 'waitingTime');
  game.time.worldTime += DAY;
  return world;
}

describe('the craft button, with a GM connected', () => {
  it("awards the player's order on the GM's client, whatever the GM's own order", async () => {
    const world = orderWorld({ orders: { player: PLAYERS, gm: ['r-b', 'r-a'] } });
    const result = await world.craft(PLAYER);
    assert.equal(result.success, true, result.message);
    assert.equal(world.read().status, 'succeeded');
    assert.deepEqual(world.deliveries.awards.at(-1), { by: GM.id, ids: ['r-c', 'r-b'] });
    assert.deepEqual(world.read().resultOrder, PLAYERS);
  });

  it('sends the order with the start only: the one-call execute leg sends none', async () => {
    const world = orderWorld({ orders: { player: PLAYERS } });
    await world.craft(PLAYER);
    const [start, ...rest] = sent(world);
    assert.deepEqual(start, ['start', PLAYERS]);
    assert.ok(
      rest.some(([action]) => action === 'execute'),
      'the execute leg was sent'
    );
    assert.deepEqual(
      rest.filter(([, order]) => order !== 'none'),
      []
    );
  });

  it("awards the authored order when the player never stored one, not the GM's", async () => {
    const world = orderWorld({ orders: { player: null, gm: ['r-c', 'r-b'] } });
    await world.craft(PLAYER);
    assert.deepEqual(world.lastAward(), AUTHORED);
    assert.equal(world.read().resultOrder ?? null, null);
  });
});

// A progressive stage never resolves by the world-time scan (automatic completion refuses a
// check), so a matured stage is resolved by a continue; the GM's keeps the player's order.
describe('a craft matured by the clock', () => {
  it('awards the order the run holds after the player has reset their own', async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    world.stored.player = [];
    const reply = await world.command(GM, 'execute', { trigger: 'manual' });
    assert.equal(reply.success, true, reply.message ?? reply.reason);
    assert.equal(world.read().status, 'succeeded');
    assert.deepEqual(world.lastAward(), ['r-c', 'r-b']);
  });

  it("awards a run that holds no order in the authored order, not the GM's", async () => {
    const world = await waitingRun({ player: null, gm: ['r-c', 'r-b'] });
    assert.equal(Object.hasOwn(world.read(), 'resultOrder'), false, 'as an older run');
    await world.command(GM, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.lastAward(), AUTHORED);
  });
});

describe("a Journal continue and the run's order", () => {
  it('replaces the order with the one it sends, in the same write as the stage plan', async () => {
    const world = await waitingRun({ player: PLAYERS });
    const before = world.read().runRevision;
    world.stored.player = ['r-b', 'r-a'];
    const reply = await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.equal(reply.success, true, reply.message ?? reply.reason);
    assert.deepEqual(world.lastAward(), ['r-b', 'r-a']);
    assert.deepEqual(world.read().resultOrder, ['r-b', 'r-a']);
    const unchanged = await waitingRun({ player: PLAYERS });
    await unchanged.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.equal(
      world.read().runRevision - before,
      unchanged.read().runRevision - before,
      'sending a new order costs no revision of its own'
    );
  });

  it('resets to the authored order when the player sends [] ("Use GM\'s order")', async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-c', 'r-b'] });
    world.stored.player = [];
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.lastAward(), AUTHORED);
    assert.equal(world.read().resultOrder ?? null, null);
  });

  it('keeps the held order when the continue carries none', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.stored.player = null;
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.deepEqual(sent(world).at(-1), ['execute', 'none']);
    assert.deepEqual(world.lastAward(), ['r-c', 'r-b']);
  });

  it('keeps the held order when every id sent is unknown to the recipe', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.stored.player = ['gone', 'also-gone'];
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.lastAward(), ['r-c', 'r-b']);
    assert.deepEqual(world.read().resultOrder, PLAYERS);
  });

  it("never replaces a player's order with a GM's continue, even one that names an order", async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    await world.command(GM, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.deliveries.received.at(-1), ['executeVersionedStage', undefined]);
    assert.deepEqual(world.lastAward(), ['r-c', 'r-b']);
    const spoofed = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    await spoofed.command(GM, 'execute', { trigger: 'manual', resultOrder: ['r-b', 'r-a'] });
    assert.deepEqual(spoofed.lastAward(), ['r-c', 'r-b'], "the GM's side drops it");
  });

  it('lets a second owner of the actor replace the order', async () => {
    const world = await waitingRun({ player: PLAYERS, other: ['r-b', 'r-a'] });
    await world.command(OTHER, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.lastAward(), ['r-b', 'r-a']);
  });

  it('leaves the held order as it was when the continue is refused', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.stored.player = ['r-b', 'r-a'];
    const run = world.read();
    const reply = await world.as(PLAYER, (player) =>
      player.executeJournalRunCommand(
        {
          actorUuid: world.actor.uuid,
          runType: 'crafting',
          runId: run.id,
          expectedRevision: run.runRevision - 1,
          action: 'execute',
          payload: { trigger: 'manual', sourceActorUuids: [world.actor.uuid] },
        },
        { interactive: false }
      )
    );
    assert.notEqual(reply.success, true);
    assert.deepEqual(world.read().resultOrder, PLAYERS);
  });

  it('gives back the held order when the stage is refused after its plan was written', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.stored.player = ['r-b', 'r-a'];
    const engine = world.clients.gm.craftingEngine;
    const create = engine._createResultItems;
    let refusedWith;
    engine._createResultItems = async () => {
      refusedWith = world.read().resultOrder;
      throw definiteEffectRefusal('nothing was awarded');
    };
    const reply = await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.notEqual(reply.success, true);
    assert.deepEqual(refusedWith, ['r-b', 'r-a'], 'the plan was written first');
    assert.equal(world.read().executionJournal ?? null, null, 'the plan was discarded');
    assert.deepEqual(world.read().resultOrder, PLAYERS);
    engine._createResultItems = create;
  });

  it('stores no order field on a run that never held one', async () => {
    const world = await waitingRun({ player: null });
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.equal(world.read().status, 'succeeded');
    assert.equal(Object.hasOwn(world.read(), 'resultOrder'), false);
  });

  it('keeps a held order but awards the authored one while the recipe forbids re-ordering', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.recipe.allowPlayerResultReorder = false;
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.lastAward(), AUTHORED);
    assert.deepEqual(world.read().resultOrder, PLAYERS);
  });
});

describe('a start whose order names ids the recipe has not', () => {
  /** A start as a changed client would send it: the player's own, its order swapped on the wire. */
  const start = (world, resultOrder) => {
    const { emit } = game.socket;
    game.socket.emit = (event, message) => {
      if (message.action === 'start') message.payload.resultOrder = resultOrder;
      return emit(event, message);
    };
    return world.craft(PLAYER);
  };

  it('holds only the known ids, each once', async () => {
    const world = orderWorld({ timed: true });
    const reply = await start(world, ['r-c', 'gone', 'r-c', 7, 'r-a']);
    assert.equal(reply.success, true, reply.message);
    assert.deepEqual(world.read().resultOrder, ['r-c', 'r-a']);
  });

  it('holds none when it knows none', async () => {
    const world = orderWorld({ timed: true });
    const reply = await start(world, ['gone']);
    assert.equal(reply.success, true, reply.message ?? reply.reason);
    assert.equal(Object.hasOwn(world.read(), 'resultOrder'), false);
  });
});

describe('a continue whose actor does not resolve', () => {
  it("answers the service's refusal rather than throwing", async () => {
    const world = await waitingRun({ player: PLAYERS });
    const reply = await world.as(PLAYER, (player) =>
      player.executeJournalRunCommand(
        {
          actorUuid: 'Actor.gone',
          runType: 'crafting',
          runId: world.read().id,
          expectedRevision: 1,
          action: 'execute',
          payload: { trigger: 'manual' },
        },
        { interactive: false }
      )
    );
    assert.equal(reply?.success, false);
  });
});

describe('the other manual entry points', () => {
  it('holds the order a Journal stage begin sends', async () => {
    const world = await waitingRun({ player: PLAYERS }, { lead: true, timed: true });
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.equal(world.read().currentStepIndex, 1);
    world.stored.player = ['r-b', 'r-a'];
    const begun = await world.command(PLAYER, 'beginStep');
    assert.equal(begun.success, true, begun.message ?? begun.reason);
    assert.deepEqual(world.read().resultOrder, ['r-b', 'r-a']);
    world.stored.player = null;
    game.time.worldTime += DAY;
    await world.command(PLAYER, 'execute', { trigger: 'manual' });
    assert.deepEqual(world.lastAward(), ['r-b', 'r-a']);
  });

  it('sends the order with the pinned advanceCraftingRun', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.stored.player = ['r-b', 'r-a'];
    const run = world.read();
    const reply = await world.as(PLAYER, (player) =>
      player.advanceCraftingRun({
        actorId: world.actor.id,
        runId: run.id,
        expectedRevision: run.runRevision,
      })
    );
    assert.equal(reply.success, true, reply.message);
    assert.deepEqual(sent(world).at(-1)[1], ['r-b', 'r-a']);
    assert.deepEqual(world.lastAward(), ['r-b', 'r-a']);
  });

  it('sends the order with the unpinned advanceCraftingRun', async () => {
    const world = await waitingRun({ player: PLAYERS });
    world.stored.player = ['r-b', 'r-a'];
    const reply = await world.as(PLAYER, (player) =>
      player.advanceCraftingRun({ actorId: world.actor.id, runId: world.read().id })
    );
    assert.equal(reply.success, true, reply.message);
    assert.deepEqual(world.lastAward(), ['r-b', 'r-a']);
  });
});

describe('a resumed stage', () => {
  it('resolves in the order it was planned with, not one a resumed call sends', async () => {
    const world = await waitingRun({ player: PLAYERS });
    const gm = world.clients.gm;
    const engine = gm.craftingEngine;
    const manager = gm.craftingRunManager;
    engine.installVersionedRunAuthority({
      consumeExecutionGrant: async (_grant, context) => ({
        operationId: `operation-${context.requestId}`,
        resolvedCheckResult: { success: true, value: 2, data: {} },
      }),
    });
    // The plan lands and the craft stops before its first effect: a resumable planned journal.
    const update = manager.updateExecutionJournal.bind(manager);
    manager.updateExecutionJournal = async (actor, runId, transition, options) => {
      const plan = [transition].flat()[0];
      if (plan?.type !== 'plan') return update(actor, runId, transition, options);
      await update(actor, runId, plan, options);
      throw new Error('interrupted after the plan');
    };
    const stage = (resultOrder) => {
      manager.invalidateCache(world.actor.id);
      const run = manager.getRun(world.actor, world.read().id);
      return engine.executeVersionedStage({
        viewer: PLAYER,
        actor: world.actor,
        componentSourceActors: [world.actor],
        runId: run.id,
        expectedRevision: run.runRevision,
        requestId: 'request-resumed',
        executionGrant: 'grant',
        resultOrder,
      });
    };
    await stage(['r-a', 'r-c']).catch(() => null);
    assert.equal(world.read().executionJournal?.status, 'planned');
    assert.deepEqual(world.read().resultOrder, ['r-a', 'r-c'], 'held with the plan');
    manager.updateExecutionJournal = update;
    await stage(['r-b', 'r-a']);
    assert.deepEqual(world.lastAward(), ['r-a', 'r-c']);
    assert.deepEqual(world.read().resultOrder, ['r-a', 'r-c']);
  });
});

describe('every other read of a run', () => {
  it('fires complications in the order the run holds', async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    const engine = world.clients.gm.craftingEngine;
    const fired = [];
    engine._createResultItems = async () => ({
      items: [],
      resolutionMeta: { awardedResultIds: ['r-c', 'r-b'] },
    });
    engine._fireComponentComplications = async ({ stages }) => {
      fired.push(stages.map((stage) => stage.resultId));
      return null;
    };
    await world.command(GM, 'execute', { trigger: 'manual' });
    assert.deepEqual(fired, [PLAYERS]);
  });

  it("draws the Journal's stages in the order the run holds, on the GM's client", async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    const gm = world.clients.gm;
    const drawn = (run) => {
      const builder = new RunJournalBuilder({
        craftingRunManager: { getActiveRuns: () => [run], getRunHistory: () => [] },
        recipeManager: gm.recipeManager,
        resolutionModeService: gm.resolutionModeService,
        recipeVisibility: { evaluateRecipeAccess: () => ({ visible: true }) },
        getSystem: () => world.system,
      });
      const [model] = builder.buildListing({ actor: world.actor, viewer: GM }).activeRuns;
      return model.steps[0].craftingYield.progressive.stages.map((stage) => stage.id);
    };
    const run = world.read();
    assert.deepEqual(drawn(run), PLAYERS);
    assert.deepEqual(drawn({ ...run, resultOrder: null }), ['r-a', 'r-b', 'r-c']);
  });

  it("previews a run's stages in the order it holds, on any client", async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    const gm = world.clients.gm;
    const occurrences = (run) =>
      gm.resolutionModeService
        .progressiveStageOccurrences({
          recipe: resolveRunRecipe(run, gm.recipeManager),
          step: world.recipe.steps[0],
        })
        .map((stage) => stage.resultId);
    assert.deepEqual(occurrences(world.read()), PLAYERS);
    const older = { ...world.read() };
    delete older.resultOrder;
    assert.deepEqual(
      occurrences(older),
      ['r-a', 'r-b', 'r-c'],
      'an older run, as the clock awards'
    );
  });

  it("reads the resolving client's own order for a legacy run that holds terms", async () => {
    const world = await waitingRun({ player: PLAYERS, gm: ['r-b', 'r-a'] });
    const { lifecycleVersion, ...legacy } = world.read();
    assert.ok(lifecycleVersion && legacy.termsSnapshot, 'the same run, as a legacy one');
    const gm = world.clients.gm;
    const occurrences = gm.resolutionModeService.progressiveStageOccurrences({
      recipe: resolveRunRecipe(legacy, gm.recipeManager),
      step: world.recipe.steps[0],
    });
    assert.deepEqual(
      occurrences.map((stage) => stage.resultId),
      ['r-b', 'r-a', 'r-c']
    );
  });

  it("leaves a legacy craft reading the resolving client's own order", async () => {
    const world = orderWorld({ orders: { player: PLAYERS, gm: ['r-b', 'r-a'] } });
    await world.as(PLAYER, (player) =>
      player.craftingEngine.craft(world.actor, [world.actor], world.recipe, 'set', {})
    );
    assert.deepEqual(world.lastAward(), ['r-c', 'r-b']);
  });
});
