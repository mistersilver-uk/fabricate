/**
 * A run record's crafting system is the live recipe's. A begun run's accepted terms live on an
 * actor flag the owning player can write, so `termsSnapshot.recipe.craftingSystemId` must not pick
 * which live crafting system's gates govern the award: each bypass is driven end to end with the id
 * forged to a system whose gate is on, while the live recipe's system has it off
 * (`recipes-and-steps § A begun run keeps its accepted terms, req 7`).
 */
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { AwardChoiceSettler } from '../src/systems/awardChoiceSettle.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { resolveRunRecipe } from '../src/systems/runTerms.js';

import { CHOOSE, pickGroup } from './helpers/choiceGroupWorld.js';
import { rewardableCrafter } from './helpers/companionRewardWorld.js';
import {
  COOLING,
  COOLING_READY_AT,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';
import { createPersistedCraftingHistory } from './helpers/journal-fixtures.js';

const FORGED = 'forged-system';

/** Every run record object on the actor's crafting-runs flag. */
function runRecords(value, found = []) {
  if (!value || typeof value !== 'object') return found;
  if (typeof value.id === 'string' && Array.isArray(value.steps)) found.push(value);
  else for (const entry of Object.values(value)) runRecords(entry, found);
  return found;
}

/** Forge every persisted run's accepted-terms recipe to name `systemId`. */
function forgeTermsSystem(actor, systemId) {
  const records = runRecords((actor.flags ?? actor._flags).fabricate['fabricate.craftingRuns']);
  assert.ok(records.length > 0, 'the forge found a run to rewrite');
  for (const run of records) run.termsSnapshot.recipe.craftingSystemId = systemId;
}

/**
 * A one-stage run whose live system `live` and forged system `forged` are two different objects
 * the system manager answers by id. `prepare` edits the world before the run starts, `tamper` after
 * it has begun and before the execute.
 */
function runWithForgedSystem({
  prepare,
  tamper = () => {},
  forge = true,
  around = null,
  stageCount = 1,
}) {
  return createPersistedCraftingHistory({
    stageCount,
    recipeModel: true,
    prepare: ({ system, steps, actor }) => {
      rewardableCrafter(actor);
      prepare({ system, steps, actor });
    },
    drive: async (context) => {
      const { engine, actor, sources, gm, runId, manager, system } = context;
      const forged = structuredClone(system);
      forged.id = FORGED;
      const systems = { [system.id]: system, [FORGED]: forged };
      game.fabricate.getCraftingSystemManager = () => ({ getSystem: (id) => systems[id] ?? null });
      await tamper({ ...context, forged, systems });
      if (forge) forgeTermsSystem(actor, FORGED);
      manager().invalidateCache(actor.id);
      game.time.worldTime += 60;
      const request = (requestId) => ({
        viewer: gm,
        actor,
        componentSourceActors: sources,
        runId,
        expectedRevision: manager().getRun(actor, runId).runRevision,
        requestId,
        executionGrant: 'grant',
      });
      const execute = (id = 'execute') => engine.executeVersionedStage(request(id));
      const begin = (id = 'begin') => engine.beginVersionedStage(request(id));
      const attempt = () => execute().catch((error) => ({ success: false, error }));
      const executed = around
        ? await around({ ...context, forged, execute, begin })
        : await attempt();
      return {
        executed,
        forged,
        gold: actor._source.system.currency.gp,
        items: actor.items.length,
      };
    },
  });
}

const coin = { id: 'coin', kind: 'currency', unit: 'gp', quantity: 2 };

/** Add a reward row to the first stage's first result group. */
function withReward(steps, row) {
  steps[0].resultGroups[0].results.push(row);
}

test('B2: a forged terms system id cannot credit currency the live system has switched off', async () => {
  const { executed, gold, record } = await runWithForgedSystem({
    prepare: ({ steps }) => withReward(steps, coin),
    tamper: ({ system, forged }) => {
      system.requirements.currency.enabled = false;
      forged.requirements.currency.enabled = true;
    },
  });
  assert.equal(gold, 1, 'no credit landed');
  assert.equal(executed.error?.code, 'RECOVERY_REQUIRED');
  assert.ok(executed.error.message.includes('"award-rewards"'), 'it names the stalled effect');
  assert.notEqual(record.status, 'succeeded');
});

test('B2 control: the same run credits when the live system has currency on', async () => {
  const { gold, record } = await runWithForgedSystem({
    prepare: ({ steps }) => withReward(steps, coin),
  });
  assert.equal(record.status, 'succeeded');
  assert.equal(gold, 3);
});

const lore = { id: 'lore', kind: 'knowledge', recipeId: 'taught', quantity: 1 };

/** Forge a knowledge reward into every persisted run's second stage terms. */
function forgeKnowledgeRow(actor) {
  for (const run of runRecords(actor.flags.fabricate['fabricate.craftingRuns'])) {
    run.termsSnapshot.recipe.steps[1].resultGroups[0].results.push(lore);
  }
}

test('B3: a forged terms system id cannot teach a recipe of another crafting system', async () => {
  const { executed, record } = await runWithForgedSystem({
    stageCount: 2,
    prepare: () => {},
    tamper: ({ actor, engine, recipe, forged }) => {
      forgeKnowledgeRow(actor);
      const taught = { id: 'taught', name: 'Taught', craftingSystemId: FORGED };
      const getRecipe = (id) => (id === 'taught' ? taught : recipe);
      engine.recipeManager.getRecipe = getRecipe;
      const visibility = game.fabricate.getRecipeVisibilityService();
      game.fabricate.getRecipeVisibilityService = () => ({
        ...visibility,
        isLearnedKnowledgeObservable: () => true,
      });
      assert.equal(forged.id, FORGED);
    },
    around: async ({ execute, begin }) => {
      await execute('first');
      return begin().catch((error) => ({ success: false, error }));
    },
  });
  assert.notEqual(executed.success, true, 'the second stage did not begin');
  assert.ok((executed.message ?? executed.error?.message ?? '').includes('"taught"'));
  assert.equal(record.steps[1].preparedConsumption ?? null, null);
});

test('B3 control: a knowledge reward teaches when the live system matches the taught recipe', async () => {
  const { executed, record } = await runWithForgedSystem({
    stageCount: 2,
    prepare: () => {},
    forge: false,
    tamper: ({ actor, engine, recipe }) => {
      forgeKnowledgeRow(actor);
      const taught = { id: 'taught', name: 'Taught', craftingSystemId: recipe.craftingSystemId };
      engine.recipeManager.getRecipe = (id) => (id === 'taught' ? taught : recipe);
      const visibility = game.fabricate.getRecipeVisibilityService();
      game.fabricate.getRecipeVisibilityService = () => ({
        ...visibility,
        isLearnedKnowledgeObservable: () => true,
      });
    },
    around: async ({ execute, begin }) => {
      await execute('first');
      return begin().catch((error) => ({ success: false, error }));
    },
  });
  assert.notEqual(
    executed.error?.message ?? '',
    'Knowledge reward recipe "taught" is not in this crafting system'
  );
  assert.equal(executed.success, true, String(executed.error?.message ?? executed.message));
  assert.ok(record.steps[1].preparedConsumption, 'the second stage began');
});

/** Give each item the crafter's `createEmbeddedDocuments` creates a recorder for its effects. */
function recordEffects(actor) {
  const effects = [];
  const create = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (...args) => {
    const items = await create(...args);
    for (const item of items) {
      item.createEmbeddedDocuments = async (_type, data) => {
        effects.push(...data);
        return data;
      };
    }
    return items;
  };
  return effects;
}

/** A run whose result carries the essences of a source item with an effect `Glow`. */
function effectRun({ liveTransfers }) {
  let effects = [];
  const previous = globalThis.fromUuid;
  const glow = { effects: [{ toObject: () => ({ name: 'Glow' }) }] };
  return runWithForgedSystem({
    prepare: ({ system, actor }) => {
      effects = recordEffects(actor);
      system.essenceDefinitions[0].sourceItemUuid = 'Item.sun';
      system.features.effectTransfer = true;
      Object.assign(globalThis, { fromUuid: async (uuid) => (uuid === 'Item.sun' ? glow : null) });
    },
    tamper: ({ actor, system, forged }) => {
      for (const run of runRecords(actor.flags.fabricate['fabricate.craftingRuns'])) {
        run.termsSnapshot.recipe.transferEffects = true;
      }
      system.features.effectTransfer = liveTransfers;
      forged.features.effectTransfer = true;
      effects.length = 0;
    },
  })
    .then((outcome) => ({ ...outcome, effects: effects.map((effect) => effect.name) }))
    .finally(() => {
      Object.assign(globalThis, { fromUuid: previous });
    });
}

test('B1 control: effects transfer when the live system has effect transfer on', async () => {
  const { record, effects } = await effectRun({ liveTransfers: true });
  assert.equal(record.status, 'succeeded');
  assert.ok(effects.length > 0, 'the harness transfers effects at all');
});

test('B1: a forged terms system id cannot transfer effects the live system has switched off', async () => {
  const { record, effects } = await effectRun({ liveTransfers: false });
  assert.equal(record.status, 'succeeded');
  assert.deepEqual(effects, []);
});

test('a deleted live recipe still awards under the system its terms name', async () => {
  const { executed, record, items } = await runWithForgedSystem({
    prepare: () => {},
    forge: false,
    tamper: ({ engine }) => {
      engine.recipeManager.getRecipe = () => null;
    },
  });
  assert.equal(executed.success, true, String(executed.error?.message));
  assert.equal(record.status, 'succeeded');
  assert.equal(items, 1, 'the component resolved against the system the run began under');
});

test('a live recipe re-homed to another system mid-run awards nothing and needs recovery', async () => {
  const { executed, record, items } = await runWithForgedSystem({
    prepare: () => {},
    forge: false,
    tamper: ({ recipe, systems }) => {
      systems['other-system'] = { id: 'other-system', features: {}, components: [] };
      recipe.craftingSystemId = 'other-system';
    },
  });
  assert.equal(executed.error?.code, 'RECOVERY_REQUIRED');
  assert.ok(executed.error.message.includes('"award-results"'), 'it names the stalled effect');
  assert.equal(items, 0, 'nothing was awarded');
  assert.equal(record.executionJournal.status, 'recoveryRequired');
});

test('an iterative take reads the live system, not the system its forged terms name', async () => {
  const world = iterativeCommandWorld();
  assert.equal((await world.start()).success, true);
  const live = world.system;
  live.iterative.sessionSupply = { mode: 'time', every: 0 };
  const forged = structuredClone(live);
  forged.id = FORGED;
  delete forged.iterative.sessionSupply;
  world.systems.getSystem = (id) => ({ [live.id]: live, [FORGED]: forged })[id] ?? null;
  forgeTermsSystem(world.actor, FORGED);
  world.manager.invalidateCache(world.actor.id);
  const reply = await world.take('stoke', { attemptId: 'forged-1' });
  assert.equal(reply.reason, 'session-supply-unavailable', JSON.stringify(reply));
  assert.equal(world.stepState().attemptCount, 0, 'the take never ran');
});

/** A run whose terms name `forged` and whose live recipe, if kept, names `live`. */
function termsRun(keepLive = true) {
  const liveRecipe = new Recipe({ id: 'dye', name: 'Dye', craftingSystemId: 'live' });
  const run = {
    recipeId: 'dye',
    craftingSystemId: FORGED,
    termsSnapshot: { recipe: { ...liveRecipe.toJSON(), craftingSystemId: FORGED } },
  };
  return { run, recipes: { getRecipe: () => (keepLive ? liveRecipe : null) } };
}

test('resolveRunRecipe pins the terms recipe to the live recipe system', () => {
  const { run, recipes } = termsRun();
  assert.equal(resolveRunRecipe(run, recipes).craftingSystemId, 'live');
});

test('resolveRunRecipe keeps the terms system only when the live recipe is gone', () => {
  const { run, recipes } = termsRun(false);
  assert.equal(resolveRunRecipe(run, recipes).craftingSystemId, FORGED);
});

test('an iterative take spends the live system supply, not the one its forged run names', async () => {
  const world = iterativeCommandWorld();
  assert.equal((await world.start()).success, true);
  world.system.iterative.sessionSupply = { mode: 'gm' };
  world.setSupply({ available: 3, accruedThrough: null });
  forgeTermsSystem(world.actor, FORGED);
  for (const run of runRecords(world.actor._flags.fabricate['fabricate.craftingRuns'])) {
    run.craftingSystemId = FORGED;
  }
  world.manager.invalidateCache(world.actor.id);
  const reply = await world.take('stoke', { attemptId: 'supply-1' });
  assert.equal(reply.success, true, JSON.stringify(reply));
  assert.equal(world.supply().available, 2, 'the live system supply paid for the session');
});

/** The `game` global `refundEngine` replaced, put back after each test. */
let savedGame = null;
afterEach(() => {
  if (savedGame) Object.assign(globalThis, { game: savedGame.value });
  savedGame = null;
});

/** An engine whose live recipe `dye` is in `live` (refund off) and whose forged system refunds. */
function refundEngine({ keepLive = true } = {}) {
  const systems = {
    live: { id: 'live', features: { refundOnPlayerCancel: false } },
    [FORGED]: { id: FORGED, features: { refundOnPlayerCancel: true } },
  };
  savedGame = { value: globalThis.game };
  Object.assign(globalThis, {
    game: { fabricate: { getCraftingSystemManager: () => ({ getSystem: (id) => systems[id] }) } },
  });
  const { run, recipes } = termsRun(keepLive);
  return { engine: new CraftingEngine(recipes, null, null), run };
}

test('a player cancel refunds by the live recipe system, not the one the run names', () => {
  const { engine, run } = refundEngine();
  assert.equal(engine._shouldRefundOnCancel(run), false, 'the terms and the run name it');
  delete run.termsSnapshot;
  assert.equal(engine._shouldRefundOnCancel(run), false, 'a terms-less run reads the live recipe');
});

test('a player cancel falls back to the run system only when its recipe is gone', () => {
  const { engine, run } = refundEngine({ keepLive: false });
  assert.equal(engine._shouldRefundOnCancel(run), true);
});

test('an award choice resolves its recipe from the live recipe, whatever system the run names', () => {
  const { run, recipes } = termsRun();
  const settler = (live) =>
    new AwardChoiceSettler({ getRecipe: () => (live ? recipes.getRecipe() : null) });
  assert.equal(settler(true)._recipeOf(run).craftingSystemId, 'live');
  assert.equal(
    settler(false)._recipeOf(run).craftingSystemId,
    FORGED,
    'a deleted recipe keeps the system the run began under'
  );
});

const choiceCoin = { id: 'coin', kind: 'currency', unit: 'gp', quantity: 3 };

/**
 * A stage that credits a plain coin and offers a pick of coins, whose accepted terms name a system
 * with currency `forgedCurrency` while the live system's is `liveCurrency`; the plain coin is
 * awarded by the stage and the pick settled after it.
 */
function settledChoice({ forge, forgedCurrency }) {
  const pick = pickGroup({ alternatives: [choiceCoin, { ...choiceCoin, id: 'coin2' }] });
  return runWithForgedSystem({
    forge,
    prepare: ({ steps }) => {
      withReward(steps, { ...choiceCoin, id: 'plain' });
      withReward(steps, pick);
    },
    tamper: ({ forged }) => {
      forged.requirements.currency.enabled = forgedCurrency;
    },
    around: async ({ execute, engine, actor, runId, manager }) => {
      const executed = await execute();
      const settled = await engine
        .settleAwardChoice({
          actor,
          runId,
          expectedRevision: manager().getRun(actor, runId).runRevision,
          requestId: 'choose',
          executionGrant: CHOOSE,
          choiceId: 'pick',
          picks: ['coin'],
        })
        .catch((error) => ({ success: false, error }));
      return { executed, settled };
    },
  });
}

test('B2 award choice control: a stage and its pending choice credit under the live system', async () => {
  const { executed, gold } = await settledChoice({ forge: false, forgedCurrency: true });
  assert.equal(executed.settled.success, true, executed.settled.message);
  assert.equal(gold, 7, 'the plain coin and the picked coin both landed');
});

test('B2 award choice: a forged terms system with currency off cannot block the live system', async () => {
  const { executed, gold } = await settledChoice({ forge: true, forgedCurrency: false });
  assert.equal(executed.executed.success, true, JSON.stringify(executed.executed));
  assert.equal(executed.settled.success, true, executed.settled.message);
  assert.equal(gold, 7, 'the pending choice settled under the live system gate');
});

test('a settle whose commit is refused after the award landed is not reported as a no-change refusal', async () => {
  const outcome = await runWithForgedSystem({
    forge: false,
    prepare: ({ steps }) => {
      withReward(steps, { ...choiceCoin, id: 'plain' });
      withReward(steps, pickGroup({ alternatives: [choiceCoin, { ...choiceCoin, id: 'coin2' }] }));
    },
    around: async ({ execute, engine, actor, runId, manager }) => {
      await execute();
      const live = manager();
      const updateExecutionJournal = live.updateExecutionJournal.bind(live);
      live.updateExecutionJournal = (actorArg, id, transition, options) => {
        const transitions = Array.isArray(transition) ? transition : [transition];
        if (transitions.some((entry) => entry?.type === 'commit')) {
          throw Object.assign(new Error('The run revision is stale'), {
            code: 'STALE_RUN_REVISION',
          });
        }
        return updateExecutionJournal(actorArg, id, transition, options);
      };
      return engine
        .settleAwardChoice({
          actor,
          runId,
          expectedRevision: live.getRun(actor, runId).runRevision,
          requestId: 'choose',
          executionGrant: CHOOSE,
          choiceId: 'pick',
          picks: ['coin'],
        })
        .then(
          (result) => ({ result }),
          (error) => ({ error })
        );
    },
  });
  const { result, error } = outcome.executed;
  assert.ok(
    error,
    `a refusal after an applied award must propagate, not report no change: ${JSON.stringify(result)}`
  );
  assert.equal(error.code, 'STALE_RUN_REVISION');
  assert.equal(outcome.gold, 7, 'the award landed before the commit was refused');
});

test('a settle after an earlier committed settle still answers a pre-write stale refusal as no change', async () => {
  const outcome = await runWithForgedSystem({
    forge: false,
    prepare: ({ steps }) => {
      withReward(
        steps,
        pickGroup({ id: 'pick', alternatives: [choiceCoin, { ...choiceCoin, id: 'coin2' }] })
      );
      withReward(
        steps,
        pickGroup({
          id: 'pick2',
          alternatives: [
            { ...choiceCoin, id: 'c3' },
            { ...choiceCoin, id: 'c4' },
          ],
        })
      );
    },
    around: async ({ execute, engine, actor, runId, manager }) => {
      await execute();
      const first = await engine.settleAwardChoice({
        actor,
        runId,
        expectedRevision: manager().getRun(actor, runId).runRevision,
        requestId: 'choose-1',
        executionGrant: CHOOSE,
        choiceId: 'pick',
        picks: ['coin'],
      });
      assert.equal(first.success, true);
      assert.equal(manager().getRun(actor, runId).awardChoiceJournal?.status, 'committed');
      const live = manager();
      const updateExecutionJournal = live.updateExecutionJournal.bind(live);
      live.updateExecutionJournal = (actorArg, id, transition, options) => {
        const transitions = Array.isArray(transition) ? transition : [transition];
        if (transitions.some((entry) => entry?.type === 'plan')) {
          throw Object.assign(new Error('The run revision is stale'), {
            code: 'STALE_RUN_REVISION',
          });
        }
        return updateExecutionJournal(actorArg, id, transition, options);
      };
      return engine
        .settleAwardChoice({
          actor,
          runId,
          expectedRevision: live.getRun(actor, runId).runRevision,
          requestId: 'choose-2',
          executionGrant: CHOOSE,
          choiceId: 'pick2',
          picks: ['c3'],
        })
        .then(
          (result) => ({ result }),
          (error) => ({ error })
        );
    },
  });
  const { result, error } = outcome.executed;
  assert.equal(error, undefined, `a refusal before any write must not throw: ${error?.code}`);
  assert.equal(result.success, false);
  assert.equal(outcome.gold, 4, 'only the first settle credited');
});

/** A resting iterative run whose coin award is gated by the live currency toggle, terms forged. */
async function restSettled({ liveCurrency }) {
  const world = iterativeCommandWorld({ steps: 1, rest: COOLING, currency: true });
  for (const step of world.recipe.getExecutionSteps()) {
    for (const [index, group] of step.resultGroups.entries()) {
      const id = `rest-coin-${step.id}-${index}`;
      group.results.push(new group.results[0].constructor({ ...choiceCoin, id }));
    }
  }
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  world.system.requirements = { ...world.system.requirements, currency: { enabled: liveCurrency } };
  assert.equal((await world.take('blast')).success, true);
  const finished = await world.take('stoke');
  assert.equal(finished.iterative?.stepEnd?.kind, 'success', JSON.stringify(finished));
  const live = world.system;
  const forged = structuredClone(live);
  forged.id = FORGED;
  forged.requirements.currency = { enabled: true };
  world.systems.getSystem = (id) => ({ [live.id]: live, [FORGED]: forged })[id] ?? null;
  forgeTermsSystem(world.actor, FORGED);
  world.manager.invalidateCache(world.actor.id);
  world.setWorldTime(COOLING_READY_AT);
  const before = world.actor._source.system.currency.gp;
  const reply = await world.settle();
  return { world, reply, credited: world.actor._source.system.currency.gp - before };
}

test('a rest settled by world time credits when the live system has currency on', async () => {
  const { reply, credited } = await restSettled({ liveCurrency: true });
  assert.equal(reply.success, true, JSON.stringify(reply));
  assert.equal(credited, 3);
});

test('a rest settled by world time awards under the live system, not the forged terms id', async () => {
  const { reply, credited } = await restSettled({ liveCurrency: false });
  assert.equal(reply.recoveryRequired, true, JSON.stringify(reply));
  assert.ok(reply.message.includes('"award-rewards"'), 'it names the stalled effect');
  assert.equal(credited, 0, 'no credit landed');
});
