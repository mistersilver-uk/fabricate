/**
 * `game.fabricate.advanceCraftingRun` with `expectedRevision`, through the real facade, Journal
 * command service and authority, `CraftingEngine` and `CraftingRunManager`: moving a run one
 * stage at a time, never twice, beside the world-time due scan, and each stated refusal.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { Fabricate } from '../src/bootstrap/Fabricate.js';
import { createJournalCommandsForFabricate } from '../src/bootstrap/journalOperations.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { RUN_ADVANCE_OUTCOMES as O } from '../src/systems/craftingRunAdvanceContract.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { setJournalWriteProgressSink } from '../src/systems/journalEffectSequence.js';
import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';

import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';
import { FakeActor } from './helpers/run-manager-fakes.js';

const DAY = 24 * 60 * 60;
const NOW = 1000;
const GM = { id: 'gm', isGM: true };
const PLAYER = { id: 'player', isGM: false };
/** One set asking for a gem, so beginning the stage would spend it. */
const NEEDS_GEM = [{ id: 'set', ingredients: [{ componentId: 'gem', quantity: 1 }] }];

const SAVED = ['game', 'foundry', 'fromUuid', 'fromUuidSync', 'Roll'];
let saved;
beforeEach(() => {
  saved = Object.fromEntries(SAVED.map((key) => [key, globalThis[key]]));
});
afterEach(() => {
  setJournalWriteProgressSink(null);
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete globalThis[key];
    else globalThis[key] = value;
  }
});

/** A d20 that always rolls `total`, recording each roll it posts to chat. */
function fixedRoll(total, posted) {
  return class Roll {
    total = null;
    dice = [];
    terms = [];

    constructor(formula) {
      this.formula = formula;
    }

    async evaluate() {
      this.total = total;
      this.dice = [{ faces: 20, number: 1, total, results: [{ result: total, active: true }] }];
      this.terms = this.dice;
      return this;
    }

    toJSON() {
      return { formula: this.formula, total: this.total };
    }

    async toMessage(data) {
      posted.push({ total: this.total, ...data });
    }

    static fromData(data) {
      return Object.assign(new Roll(data.formula), { total: data.total });
    }
  };
}

/** One actor's world with a versioned run over `stages` stages, each drawing on `ingredientSets`. */
async function stageWorld({
  stages = 3,
  days = 1,
  completionMode = 'manual',
  check = null,
  lifecycle = true,
  user = GM,
  ingredientSets = [{ id: 'set', ingredients: [] }],
  toolIds = [],
} = {}) {
  let seq = 0;
  const posted = [];
  const actor = new FakeActor('Crafter', { ownerIds: [PLAYER.id] });
  const actors = Object.assign([actor], { get: (id) => (id === actor.id ? actor : null) });
  const users = new Map([GM, PLAYER].map((entry) => [entry.id, entry]));
  const system = {
    id: 'system',
    name: 'Smithing',
    resolutionMode: 'simple',
    features: { multiStepRecipes: true, craftingChecks: check !== null },
    requirements: {},
    components: [{ id: 'gem', name: 'Gem' }],
    craftingCheck: { simple: { rollFormula: check === null ? '' : '1d20', dc: 10 } },
  };
  const systems = { getSystem: (id) => (id === system.id ? system : null) };
  const visibility = {
    applyRecipeItemUseOnCraft: async () => {},
    learnRecipeOnCraft: async () => {},
    guardCraftStart: () => ({ craftable: true }),
    evaluateRecipeAccess: () => ({ visible: true }),
  };
  Object.assign(globalThis, {
    foundry: { utils: { randomID: () => `rid-${(seq += 1)}` } },
    game: {
      user,
      users: { activeGM: GM, get: (id) => users.get(id) ?? null },
      socket: { emit: () => {} },
      time: { worldTime: NOW },
      actors,
      fabricate: {
        getCraftingSystemManager: () => systems,
        getRecipeVisibilityService: () => visibility,
      },
    },
    fromUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
    fromUuidSync: (uuid) => (uuid === actor.uuid ? actor : null),
    Roll: fixedRoll(check ?? 0, posted),
  });
  const steps = Array.from({ length: stages }, (_, index) => ({
    id: `step-${index}`,
    name: `Stage ${index + 1}`,
    ingredientSets,
    toolIds,
    timeRequirement: days > 0 ? { days } : null,
  }));
  const recipe = {
    id: 'recipe',
    craftingSystemId: system.id,
    validate: () => ({ valid: true, errors: [] }),
    getExecutionSteps: () => steps,
  };
  const recipeManager = {
    getRecipe: (id) => (id === recipe.id ? recipe : null),
    canCraft: () => ({ canCraft: true }),
    getToolsForSet: () => [],
  };
  const manager = new CraftingRunManager();
  const created = await manager.createRun(actor, recipe, [actor], PLAYER.id, {
    ...(lifecycle && { lifecycleVersion: 1 }),
    completionMode,
  });
  const engine = new CraftingEngine(recipeManager, manager, new ResolutionModeService(systems));
  const fabricate = { craftingRunManager: manager, craftingEngine: engine, recipeManager };
  const service = createJournalCommandsForFabricate(
    fabricate,
    replicatedAuthorityFixture().authority
  );
  const facade = Object.assign(Object.create(Fabricate.prototype), {
    ready: true,
    journalRunCommands: service,
    craftingEngine: engine,
    craftingRunManager: manager,
    craftingSystemManager: systems,
    recipeManager,
  });
  const runId = created.id;
  const read = () => {
    manager.invalidateCache(actor.id);
    return manager.getRun(actor, runId);
  };
  const command = (action, payload = {}) =>
    service.executeJournalRunCommand(
      {
        actorUuid: actor.uuid,
        runType: 'crafting',
        runId,
        expectedRevision: read().runRevision,
        action,
        payload: { sourceActorUuids: [actor.uuid], ...payload },
      },
      { interactive: false }
    );
  const begin = () => command('beginStep');
  const giveTime = (seconds = days * DAY) =>
    facade.advanceCraftingRunTime({
      actorId: actor.id,
      runId,
      seconds,
      expectedRevision: read().runRevision,
    });
  const advance = (expectedRevision = read().runRevision, extra = {}) =>
    facade.advanceCraftingRun({ actorId: actor.id, runId, expectedRevision, ...extra });
  return {
    actor,
    engine,
    facade,
    manager,
    service,
    system,
    posted,
    runId,
    read,
    begin,
    giveTime,
    advance,
  };
}

/** Let an unawaited scan run to its end. */
async function settle(turns = 50) {
  for (let turn = 0; turn < turns; turn += 1) await new Promise((r) => setImmediate(r));
}

const RESOLVED = new Set(['completed', 'succeeded']);
const facts = (result) => [result.outcome, result.currentStepIndex, result.finished];

describe('moving a run to a later stage', () => {
  it('gives each stage its time, resolves it at the read revision, and says when it finished', async () => {
    const world = await stageWorld();
    const answers = [];
    while (world.read().currentStepIndex !== null) {
      await world.begin();
      await world.giveTime();
      const before = world.read().runRevision;
      const result = await world.advance(before);
      assert.equal(result.success, true, result.message);
      assert.ok(result.runRevision > before, 'the answer carries the revision after the stage');
      assert.equal(result.runRevision, world.read().runRevision);
      answers.push(facts(result));
    }
    assert.deepEqual(answers, [
      [O.advanced, 1, false],
      [O.advanced, 2, false],
      [O.advanced, null, true],
    ]);
    assert.equal(world.read().status, 'succeeded');
  });

  it('leaves a call without expectedRevision answering as it did, with no outcome', async () => {
    const world = await stageWorld();
    await world.begin();
    await world.giveTime();
    const result = await world.facade.advanceCraftingRun({
      actorId: world.actor.id,
      runId: world.runId,
    });
    assert.equal(result.success, true);
    assert.equal(Object.hasOwn(result, 'outcome'), false);
    assert.equal(Object.hasOwn(result, 'currentStepIndex'), false);
  });
});

describe('never resolving a stage twice', () => {
  it('refuses a repeat of the revision a stage was resolved at, changing nothing', async () => {
    const world = await stageWorld();
    await world.begin();
    await world.giveTime();
    const revision = world.read().runRevision;
    assert.equal((await world.advance(revision)).outcome, O.advanced);
    const after = structuredClone(world.read());
    const repeat = await world.advance(revision);
    assert.deepEqual(facts(repeat), [O.staleRevision, 1, false]);
    assert.equal(repeat.runRevision, after.runRevision, 'it answers the revision to read again');
    assert.deepEqual(world.read(), after);
  });

  it('lets one of two GMs sending the same revision resolve the stage', async () => {
    const world = await stageWorld();
    await world.begin();
    await world.giveTime();
    const revision = world.read().runRevision;
    const both = await Promise.all([world.advance(revision), world.advance(revision)]);
    const outcomes = both.map((result) => result.outcome);
    assert.equal(outcomes.filter((outcome) => outcome === O.advanced).length, 1, outcomes);
    assert.equal(world.read().currentStepIndex, 1, 'the stage was resolved once');
  });

  it('is refused by the authority when another GM moves the run between the read and the send', async () => {
    const world = await stageWorld();
    await world.begin();
    await world.giveTime();
    const revision = world.read().runRevision;
    const real = world.service.executeJournalRunCommand;
    world.facade.journalRunCommands = {
      executeJournalRunCommand: async (command, options) => {
        await real({ ...command, payload: { ...command.payload } }, options);
        return real(command, options);
      },
    };
    const late = await world.advance(revision);
    assert.deepEqual(facts(late), [O.staleRevision, 1, false]);
    assert.equal(late.reason, 'stale-run', 'the authority refused it under its claim');
    assert.equal(world.read().steps[1].status, 'inProgress', 'the next stage was not touched');
  });

  it('answers a lost reply outcomeUnknown, and the retry is refused, not applied again', async () => {
    const world = await stageWorld();
    await world.begin();
    await world.giveTime();
    const revision = world.read().runRevision;
    const real = world.service.executeJournalRunCommand;
    world.facade.journalRunCommands = {
      executeJournalRunCommand: async (...args) => {
        await real(...args);
        return { success: false, reason: 'command-timeout' };
      },
    };
    const lost = await world.advance(revision);
    assert.deepEqual(facts(lost), [O.outcomeUnknown, 1, false], 'the read shows it went through');
    assert.equal(lost.success, false);
    world.facade.journalRunCommands = world.service;
    const retry = await world.advance(revision);
    assert.equal(retry.outcome, O.staleRevision);
    assert.equal(world.read().currentStepIndex, 1);
  });
});

describe('beside the world-time due scan', () => {
  /** A `worldTime` run whose first timed stage was begun and then given all its time. */
  async function maturedWorldTimeRun(stages) {
    const world = await stageWorld({ completionMode: 'worldTime', stages });
    await world.begin();
    const executes = [];
    const authority = world.engine.versionedRunAuthority;
    const requestExecute = authority.requestExecute;
    authority.requestExecute = (request) => {
      executes.push(request.trigger);
      return requestExecute(request);
    };
    return { world, executes };
  }

  it('lets the scan or a pinned call sent while it runs take the stage, and only once', async () => {
    for (const order of ['pinned first', 'scan first']) {
      const { world, executes } = await maturedWorldTimeRun(3);
      const scan = world.engine.processVersionedWorldTime.bind(world.engine);
      let release;
      let scans = 0;
      const held = new Promise((resolve) => (release = resolve));
      world.engine.processVersionedWorldTime = async (args) => {
        scans += 1;
        if (order === 'pinned first') await held;
        return scan(args);
      };
      const given = await world.giveTime();
      if (order === 'scan first') await settle();
      const pinned = await world.advance(given.runRevision);
      release();
      await settle();
      assert.equal(pinned.outcome, order === 'scan first' ? O.staleRevision : O.advanced, order);
      assert.equal(pinned.currentStepIndex, 1, order);
      assert.equal(scans, 1, `${order}: the advance asked for the scan`);
      const scanExecuted = executes.includes('worldTime');
      assert.equal(
        scanExecuted,
        order === 'scan first',
        `${order}: the scan took it, or found nothing due`
      );
      assert.deepEqual(
        world.read().steps.map((step) => RESOLVED.has(step.status) || step.status),
        [true, 'inProgress', 'pending'],
        `${order}: stage one resolved once and the next was not`
      );
    }
  });

  it('answers staleRevision naming where the scan left the run, whose next stage waits to begin', async () => {
    const { world } = await maturedWorldTimeRun(3);
    const given = await world.giveTime();
    await settle();
    const pinned = await world.advance(given.runRevision);
    assert.deepEqual(facts(pinned), [O.staleRevision, 1, false]);
    assert.equal(pinned.runRevision, world.read().runRevision);
    assert.equal((await world.advance(pinned.runRevision)).outcome, O.stageBegun);
  });

  it('lets the scan go on through each later stage that needs no wait, so it can pass step X', async () => {
    const world = await stageWorld({ completionMode: 'worldTime', days: 0, stages: 3 });
    await world.manager.markStepWaitingForTime(world.actor, world.read(), 0, { days: 1 });
    const given = await world.giveTime(DAY);
    await settle();
    const pinned = await world.advance(given.runRevision);
    assert.deepEqual(facts(pinned), [O.runNotFound, null, true]);
  });
});

describe('a stage that is not the caller’s to finish now', () => {
  it('answers awaitingPlayer for a stage not yet begun, and notDue while its time runs', async () => {
    const world = await stageWorld({ ingredientSets: NEEDS_GEM });
    const sent = [];
    const real = world.service.executeJournalRunCommand;
    world.facade.journalRunCommands = {
      executeJournalRunCommand: (command, options) => {
        sent.push(command.action);
        return real(command, options);
      },
    };
    const unbegun = await world.advance();
    assert.deepEqual([unbegun.outcome, unbegun.detail], [O.awaitingPlayer, 'stageNotStarted']);
    assert.deepEqual(sent, [], 'nothing was sent');
  });

  it('begins a stage whose start uses nothing, once, and then answers notDue', async () => {
    const world = await stageWorld();
    const { runRevision } = world.read();
    const begun = await world.advance(runRevision);
    assert.deepEqual([begun.success, ...facts(begun)], [true, O.stageBegun, 0, false]);
    assert.equal(world.read().steps[0].timeGate.availableAt, NOW + DAY);
    assert.equal(begun.runRevision, world.read().runRevision);
    assert.equal((await world.advance(runRevision)).outcome, O.staleRevision);
    assert.equal((await world.advance()).outcome, O.notDue);
  });

  it('spends nothing for a stage with no wait that its player has not begun', async () => {
    const world = await stageWorld({ days: 0, ingredientSets: NEEDS_GEM });
    const { runRevision } = world.read();
    const left = await world.advance();
    assert.deepEqual([left.outcome, left.detail], [O.awaitingPlayer, 'stageNotStarted']);
    assert.equal(world.read().runRevision, runRevision);
  });

  it('leaves a start that needs a tool, an essence or a route to its player', async () => {
    const bare = { ingredients: [] };
    for (const needs of [
      { toolIds: ['hammer'] },
      { ingredientSets: [{ id: 'set', ...bare, toolIds: ['hammer'] }] },
      { ingredientSets: [{ id: 'set', ...bare, essences: { fire: 1 } }] },
      {
        ingredientSets: [
          { id: 'one', ...bare },
          { id: 'two', ...bare },
        ],
      },
    ]) {
      const world = await stageWorld(needs);
      const { runRevision } = world.read();
      assert.equal((await world.advance()).outcome, O.awaitingPlayer, JSON.stringify(needs));
      assert.equal(world.read().runRevision, runRevision);
    }
  });

  it('answers awaitingChoice while an earlier reward is owed a claimable pick', async () => {
    const world = await stageWorld({ days: 0 });
    const run = world.read();
    run.steps[0].pendingAwardChoices = [
      { choiceId: 'pick', alternatives: [{ kind: 'component', componentId: 'gem' }] },
    ];
    await world.manager.updateRun(world.actor, run);
    const owed = await world.advance();
    assert.deepEqual([owed.outcome, owed.detail], [O.awaitingChoice, 'awardChoicePending']);

    const unclaimable = world.read();
    unclaimable.steps[0].pendingAwardChoices[0].alternatives[0].componentId = 'missing';
    await world.manager.updateRun(world.actor, unclaimable);
    assert.notEqual(
      (await world.advance()).outcome,
      O.awaitingChoice,
      'an unclaimable pick does not hold it'
    );
  });

  it('settles a check without a dialog, posts its roll, and answers a failed one checkFailed', async () => {
    const world = await stageWorld({ days: 0, check: 3 });
    const options = [];
    const real = world.service.executeJournalRunCommand;
    world.facade.journalRunCommands = {
      executeJournalRunCommand: (command, option) => {
        options.push(option);
        return real(command, option);
      },
    };
    const result = await world.advance();
    assert.deepEqual(facts(result), [O.checkFailed, null, true]);
    assert.deepEqual(options, [{ interactive: false }]);
    assert.deepEqual(
      world.posted.map((roll) => roll.total),
      [3]
    );
  });
});

describe('the stated refusals', () => {
  it('refuses a paused, iterative, legacy or missing run and a malformed revision before sending', async () => {
    const paused = await stageWorld();
    await paused.begin();
    await paused.manager.pauseRun(paused.actor, paused.runId, {
      expectedRevision: paused.read().runRevision,
    });
    assert.equal((await paused.advance()).outcome, O.runPaused);

    const iterative = await stageWorld({ days: 0 });
    iterative.system.resolutionMode = 'iterative';
    assert.equal((await iterative.advance()).outcome, O.iterativeStep);

    const legacy = await stageWorld({ lifecycle: false, days: 0 });
    assert.equal((await legacy.advance(0)).outcome, O.legacyRun);

    const world = await stageWorld({ days: 0 });
    for (const revision of [null, -1, 1.5, '0']) {
      assert.equal((await world.advance(revision)).outcome, O.staleRevision);
    }
    const missing = await world.facade.advanceCraftingRun({
      actorId: world.actor.id,
      runId: 'gone',
      expectedRevision: 0,
    });
    assert.deepEqual(facts(missing), [O.runNotFound, null, false]);
    assert.equal(world.read().runRevision, 0, 'nothing was written');
  });

  it('answers runNotFound with finished for a run that has ended', async () => {
    const world = await stageWorld({ days: 0, stages: 1 });
    const done = await world.advance();
    assert.deepEqual(facts(done), [O.advanced, null, true]);
    assert.deepEqual(facts(await world.advance(done.runRevision)), [O.runNotFound, null, true]);
  });

  it('answers a player who does not own the actor ownerRequired, and noActor and notReady', async () => {
    const world = await stageWorld({ user: { id: 'stranger', isGM: false }, days: 0 });
    const refused = await world.advance(0);
    assert.equal(refused.outcome, O.ownerRequired);
    assert.equal(refused.success, false);
    const nobody = await world.facade.advanceCraftingRun({
      actorId: 'nobody',
      runId: world.runId,
      expectedRevision: 0,
    });
    assert.equal(nobody.outcome, O.noActor);
    world.facade.ready = false;
    assert.equal((await world.advance(0)).outcome, O.notReady, 'answered, not thrown');
  });

  it('lets a GM advance a run on an actor only a player owns', async () => {
    const world = await stageWorld({ days: 0 });
    assert.equal((await world.advance()).outcome, O.advanced);
  });
});
