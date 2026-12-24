/**
 * `game.fabricate.advanceCraftingRunTime` through the real facade, the real Journal command
 * service and authority, and a real `CraftingRunManager`: who may give a run time, what a gate
 * keeps, which runs refuse, and that the matured stage is taken by the world-time due scan.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { Fabricate } from '../src/bootstrap/Fabricate.js';
import { createJournalCommandsForFabricate } from '../src/bootstrap/journalOperations.js';
import { COMPANION_MEMBERS, COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import {
  RUN_TIME_ADVANCE_MESSAGE_KEYS,
  RUN_TIME_ADVANCE_OUTCOMES,
  runTimeAdvanceReplyResult,
} from '../src/systems/companionRunTimeContract.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { setJournalWriteProgressSink } from '../src/systems/journalEffectSequence.js';
import { worldTimeDueStep } from '../src/systems/worldTimeDueStep.js';

import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';
import { FakeActor } from './helpers/run-manager-fakes.js';

const O = RUN_TIME_ADVANCE_OUTCOMES;
const DAY = 24 * 60 * 60;
const NOW = 1000;
const GM = { id: 'gm', isGM: true };
const PLAYER = { id: 'player', isGM: false };

const SAVED = ['game', 'foundry', 'fromUuid', 'fromUuidSync'];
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

/** One actor's world with a versioned run waiting `waitDays` on its only stage. */
async function waitingWorld({ waitDays = 2, user = GM, lifecycle = true, iterative = false } = {}) {
  let seq = 0;
  const actor = new FakeActor('Crafter', { ownerIds: [PLAYER.id] });
  const actors = Object.assign([actor], { get: (id) => (id === actor.id ? actor : null) });
  const users = new Map([GM, PLAYER].map((entry) => [entry.id, entry]));
  Object.assign(globalThis, {
    foundry: { utils: { randomID: () => `rid-${(seq += 1)}` } },
    game: {
      user,
      users: { activeGM: GM, get: (id) => users.get(id) ?? null },
      socket: { emit: () => {} },
      time: { worldTime: NOW },
      actors,
    },
    fromUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
  });
  const step = { id: 'step-1', name: 'Wait', ...(iterative && { iterative: {} }) };
  const recipe = {
    id: 'recipe-wait',
    craftingSystemId: 'system',
    validate: () => ({ valid: true, errors: [] }),
    getExecutionSteps: () => [step],
  };
  const manager = new CraftingRunManager();
  const created = await manager.createRun(actor, recipe, [actor], GM.id, {
    ...(lifecycle && { lifecycleVersion: 1 }),
    completionMode: 'worldTime',
  });
  const run = await manager.markStepWaitingForTime(actor, created, 0, { days: waitDays });
  if (iterative) {
    run.steps[0].iterative = {};
    await manager.updateRun(actor, run);
  }
  const engine = new CraftingEngine(
    { getRecipe: (id) => (id === recipe.id ? recipe : null) },
    manager
  );
  const fabricate = {
    craftingRunManager: manager,
    craftingEngine: engine,
    recipeManager: { getRecipe: () => recipe },
  };
  const service = createJournalCommandsForFabricate(
    fabricate,
    replicatedAuthorityFixture().authority
  );
  const facade = Object.assign(Object.create(Fabricate.prototype), {
    ready: true,
    journalRunCommands: service,
    craftingEngine: engine,
  });
  const read = () => {
    manager.invalidateCache(actor.id);
    return manager.getActiveRun(actor, run.id);
  };
  const advance = (seconds, expectedRevision = read().runRevision) =>
    facade.advanceCraftingRunTime({ actorId: actor.id, runId: run.id, seconds, expectedRevision });
  return { actor, engine, facade, manager, run, service, read, advance };
}

describe('the contract', () => {
  it('appends one stable facade member and declares its ten outcomes', () => {
    assert.deepEqual(
      [COMPANION_MEMBERS.at(-1).name, COMPANION_MEMBERS.at(-1).promise],
      ['advanceCraftingRunTime', 'stable']
    );
    assert.deepEqual(Object.keys(O), [
      'advanced',
      'alreadyDue',
      'runNotFound',
      'runNotWaiting',
      'runPaused',
      'iterativeStep',
      'legacyRun',
      'staleRevision',
      'invalidSeconds',
      'advanceFailed',
    ]);
    for (const token of Object.values(O)) assert.equal(COMPANION_OUTCOMES[token], token);
  });

  it('answers an unknown refusal as advanceFailed naming the reason, never a throw', () => {
    const result = runTimeAdvanceReplyResult({ success: false, reason: 'active-gm-missing' });
    assert.equal(result.outcome, O.advanceFailed);
    assert.deepEqual(result.messageData, { detail: 'active-gm-missing' });
    assert.equal(result.message, RUN_TIME_ADVANCE_MESSAGE_KEYS[O.advanceFailed]);
    assert.equal(runTimeAdvanceReplyResult(undefined).outcome, O.advanceFailed);
  });
});

describe('a GM giving a waiting run time', () => {
  it('moves the gate by the seconds used, reports the rest unused, and the due scan matures it', async () => {
    const world = await waitingWorld({ waitDays: 2 });
    const before = structuredClone(world.read().steps[0].timeGate);
    assert.equal(worldTimeDueStep(world.read(), { worldTime: NOW }), null, 'not due before');
    const revision = world.read().runRevision;

    const result = await world.advance(3 * DAY);

    assert.equal(result.success, true, result.messageData?.detail);
    assert.equal(result.outcome, O.advanced);
    assert.deepEqual([result.usedSeconds, result.unusedSeconds], [2 * DAY, DAY]);
    assert.equal(result.runRevision, revision + 1);
    const gate = world.read().steps[0].timeGate;
    assert.equal(gate.availableAt, NOW, 'never moved past now');
    assert.equal(
      gate.initiatedAt,
      before.initiatedAt - 2 * DAY,
      'initiatedAt moves by the seconds used'
    );
    assert.equal(gate.requiredSeconds, before.requiredSeconds);
    assert.ok(worldTimeDueStep(world.read(), { worldTime: NOW }), 'the scan now takes the stage');
    assert.deepEqual(
      world.manager.listDueVersionedRuns(NOW).map((due) => due.runId),
      [world.run.id],
      'the world-time due scan lists the run'
    );
  });

  it('asks the due scan to run once the advance is written, and not for a gate it left alone', async () => {
    const world = await waitingWorld({ waitDays: 1 });
    const scans = [];
    world.engine.processVersionedWorldTime = async (args) => {
      scans.push(args);
    };
    await world.advance(DAY / 2);
    assert.deepEqual(scans, [{ worldTime: NOW }]);
    await world.advance(DAY / 2);
    await world.advance(60);
    assert.equal(scans.length, 2, 'an already-due gate requests no scan');
  });

  it('hands the matured stage to the authority through the real due scan the advance requests', async () => {
    const world = await waitingWorld({ waitDays: 1 });
    const executes = [];
    const authority = world.engine.versionedRunAuthority;
    const requestExecute = authority.requestExecute;
    authority.requestExecute = (request) => {
      executes.push([request.runId, request.trigger, request.expectedRevision]);
      return requestExecute(request);
    };
    assert.deepEqual(await world.facade._requestDueCraftingScan(), [], 'nothing is due yet');
    const { runRevision } = await world.advance(DAY);
    // The advance requests the scan itself, unawaited; wait for its execute to be sent.
    for (let turn = 0; turn < 50 && executes.length === 0; turn += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.deepEqual(executes, [[world.run.id, 'worldTime', runRevision]]);
  });

  it('rounds a fractional wait up to whole seconds and leaves the stage due, asking for the scan', async () => {
    const world = await waitingWorld({ waitDays: 1 });
    const run = world.read();
    Object.assign(run.steps[0].timeGate, { initiatedAt: 0.5, availableAt: 100.5 });
    await world.manager.updateRun(world.actor, run);
    globalThis.game.time.worldTime = 10;
    const scans = [];
    world.engine.processVersionedWorldTime = async (args) => {
      scans.push(args);
    };
    const result = await world.advance(500);
    assert.equal(result.outcome, O.advanced);
    assert.deepEqual([result.usedSeconds, result.unusedSeconds], [91, 409]);
    const gate = world.read().steps[0].timeGate;
    assert.deepEqual([gate.initiatedAt, gate.availableAt], [-90, 10], 'due now, never past it');
    assert.deepEqual(scans, [{ worldTime: 10 }]);
  });

  it('gives a remainder under a second with the seconds used, never leaving the stage short', async () => {
    const world = await waitingWorld({ waitDays: 1 });
    const run = world.read();
    Object.assign(run.steps[0].timeGate, { initiatedAt: 0.5, availableAt: 100.5 });
    await world.manager.updateRun(world.actor, run);
    globalThis.game.time.worldTime = 10;
    const partial = await world.advance(40);
    assert.deepEqual([partial.usedSeconds, world.read().steps[0].timeGate.availableAt], [40, 60.5]);
    const result = await world.advance(50);
    assert.deepEqual([result.usedSeconds, result.unusedSeconds], [50, 0]);
    assert.equal(world.read().steps[0].timeGate.availableAt, 10);
    assert.ok(worldTimeDueStep(world.read(), { worldTime: 10 }));
  });

  it('changes nothing for a gate already due: every second unused, no revision bump', async () => {
    const world = await waitingWorld({ waitDays: 1 });
    await world.advance(DAY);
    const revision = world.read().runRevision;
    const gate = structuredClone(world.read().steps[0].timeGate);
    const result = await world.advance(600);
    assert.equal(result.outcome, O.alreadyDue);
    assert.equal(result.success, true);
    assert.deepEqual([result.usedSeconds, result.unusedSeconds], [0, 600]);
    assert.equal(world.read().runRevision, revision);
    assert.deepEqual(world.read().steps[0].timeGate, gate);
  });

  it('applies two calls with fresh revisions and refuses a repeat of the same one', async () => {
    const world = await waitingWorld({ waitDays: 3 });
    const revision = world.read().runRevision;
    const availableAt = world.read().steps[0].timeGate.availableAt;
    assert.equal((await world.advance(DAY, revision)).outcome, O.advanced);
    const repeat = await world.advance(DAY, revision);
    assert.equal(repeat.outcome, O.staleRevision, 'a replay is not applied twice');
    assert.equal(repeat.usedSeconds, null);
    assert.equal(world.read().steps[0].timeGate.availableAt, availableAt - DAY);
    assert.equal((await world.advance(DAY, revision + 1)).outcome, O.advanced, 'not swallowed');
    assert.equal(world.read().steps[0].timeGate.availableAt, availableAt - 2 * DAY);
  });
});

describe('the refusals', () => {
  it('refuses a paused run, leaving the frozen remainder alone', async () => {
    const world = await waitingWorld({ waitDays: 2 });
    await world.manager.pauseRun(world.actor, world.run.id, {
      expectedRevision: world.read().runRevision,
    });
    const paused = structuredClone(world.read());
    const result = await world.advance(DAY);
    assert.equal(result.outcome, O.runPaused);
    assert.equal(result.success, false);
    assert.deepEqual(world.read(), paused);
  });

  it('refuses an iterative step, a run not waiting and a legacy run', async () => {
    const iterative = await waitingWorld({ iterative: true });
    assert.equal((await iterative.advance(DAY)).outcome, O.iterativeStep);

    const manual = await waitingWorld();
    const run = manual.read();
    run.status = 'inProgress';
    await manual.manager.updateRun(manual.actor, run);
    assert.equal((await manual.advance(DAY)).outcome, O.runNotWaiting);

    const legacy = await waitingWorld({ lifecycle: false });
    assert.equal((await legacy.advance(DAY, 0)).outcome, O.legacyRun);
  });

  it('refuses a malformed request before anything is sent', async () => {
    const world = await waitingWorld();
    const sent = [];
    world.facade.journalRunCommands = {
      executeJournalRunCommand: async (command) => {
        sent.push(command);
      },
    };
    for (const seconds of [0, -1, 1.5, '60', null]) {
      assert.equal((await world.advance(seconds)).outcome, O.invalidSeconds);
    }
    assert.equal((await world.advance(60, -1)).outcome, O.staleRevision);
    const unknown = await world.facade.advanceCraftingRunTime({
      actorId: world.actor.id,
      runId: '',
      seconds: 60,
      expectedRevision: 0,
    });
    assert.equal(unknown.outcome, O.runNotFound);
    assert.deepEqual(sent, []);
  });

  it('answers a player gmOnly at the facade, and refuses a player sender at the authority', async () => {
    const world = await waitingWorld({ user: PLAYER });
    assert.equal((await world.advance(DAY)).outcome, COMPANION_OUTCOMES.gmOnly);

    globalThis.game.user = GM;
    const gate = structuredClone(world.read().steps[0].timeGate);
    const reply = await world.service.handleRequest(
      {
        requestId: 'request-player',
        sessionId: 'session-player',
        actorUuid: world.actor.uuid,
        runType: 'crafting',
        runId: world.run.id,
        expectedRevision: world.read().runRevision,
        action: 'advanceTime',
        payload: { seconds: DAY },
      },
      PLAYER.id
    );
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'gm-required');
    assert.equal(runTimeAdvanceReplyResult(reply).outcome, COMPANION_OUTCOMES.gmOnly);
    assert.deepEqual(world.read().steps[0].timeGate, gate);
  });
});
