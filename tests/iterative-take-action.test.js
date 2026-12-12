/** The `takeAction` journal command: one Iterative Attempt per command, replay, and refusals. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createJournalCommandsForFabricate } from '../src/bootstrap/journalOperations.js';
import { Recipe } from '../src/models/Recipe.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { ITERATIVE_STEP_STATE_VERSION } from '../src/systems/iterative/preflightAttempt.js';
import { settlePromptedCheck } from '../src/systems/journalCheckPrompt.js';

import { countEvaluation } from './helpers/countFixtures.js';
import {
  forgeLibrary,
  forgeRecipe,
  iterativeCommandWorld,
  RELATIVE_ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';
import { armGate } from './helpers/iterativeGate.js';
import { pf2eRollData, TRAINED } from './helpers/pf2eRollData.js';
import { sharedAuthorityWorld } from './helpers/sharedAuthorityWorld.js';

async function startedWorld(options = {}) {
  const world = iterativeCommandWorld(options);
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  return world;
}

const heat = (world) => world.stepState().counters.find((row) => row.counterId === 'heat').value;

const option = (id) => ({ id, quantity: 1, match: { type: 'component', componentId: id } });
const COAL = option('coal');
const CHARCOAL = option('charcoal');

/** One raw request through the GM's handler, as a socket delivery would carry it. */
let raw = 0;
function request(world, action, payload, extra = {}) {
  raw += 1;
  return {
    requestId: `raw-${raw}`,
    sessionId: 'raw-session',
    actorUuid: world.actor.uuid,
    runType: 'crafting',
    runId: world.runId,
    expectedRevision: world.revision(),
    action,
    payload,
    ...extra,
  };
}

/** What `act` answered, asserting the run flag, every Item quantity and the purse unchanged. */
async function unchangedBy(world, act) {
  const before = { flag: world.flag(), holdings: world.holdings() };
  const reply = await act();
  assert.deepEqual(world.holdings(), before.holdings, `the refusal ${reply?.reason} spent nothing`);
  assert.deepEqual(world.flag(), before.flag, `the refusal ${reply?.reason} wrote nothing`);
  return reply;
}

describe('a non-terminal Iterative Attempt', () => {
  it('advances runRevision by exactly one per attempt and logs each attempt', async () => {
    const world = await startedWorld();
    for (let n = 1; n <= 3; n += 1) {
      const before = world.revision();
      const reply = await world.take('stoke', { attemptId: `stoke-${n}` });
      assert.equal(reply.success, true, JSON.stringify(reply));
      assert.equal(world.revision(), before + 1);
      assert.equal(reply.runRevision, before + 1);
      assert.deepEqual(reply.iterative, {
        attempt: world.stepState().log.at(-1),
        stepEnd: null,
        rest: null,
        replayed: false,
      });
      assert.equal(reply.iterative.attempt.requestId, `stoke-${n}`);
    }
    assert.equal(world.stepState().log.length, 3);
    assert.equal(heat(world), 3);
    assert.equal(world.stepState().attemptCount, 3);
  });

  it('takes an attempt on a version-1 run, writing its step state at this version', async () => {
    const world = await startedWorld();
    await world.take('stoke', { attemptId: 'first' });
    const flag = world.flag();
    const persisted = flag.active[world.runId];
    persisted.termsSnapshot.iterative.version = 1;
    const step = persisted.steps[persisted.currentStepIndex];
    step.iterative.version = 1;
    for (const entry of step.iterative.log) delete entry.used;
    world.actor._flags.fabricate['fabricate.craftingRuns'] = flag;
    assert.equal(world.stepState().version, 1, 'the premise: the run reads as version 1');

    const reply = await world.take('stoke', { attemptId: 'second' });
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(world.stepState().version, ITERATIVE_STEP_STATE_VERSION);
    assert.deepEqual(
      world.stepState().log.map((entry) => entry.used),
      [[], []]
    );
    assert.equal(world.run().termsSnapshot.iterative.version, 1, 'the begun terms are kept');
  });

  it('keeps a free action takeable on an active workpiece once the supply policy is unreadable', async () => {
    const world = await startedWorld();
    world.system.iterative.sessionSupply = { mode: 'time', every: 0 };
    const reply = await world.take('idle', { attemptId: 'free-1' });
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(world.stepState().attemptCount, 1);
  });

  it('refuses a Crafting Session on that same world as session-supply-unavailable', async () => {
    const world = await startedWorld();
    world.system.iterative.sessionSupply = { mode: 'time', every: 0 };
    const reply = await unchangedBy(world, () => world.take('stoke', { attemptId: 'session-1' }));
    assert.equal(reply.reason, 'session-supply-unavailable', JSON.stringify(reply));
    assert.equal(world.stepState().attemptCount, 0);
  });

  it('answers a replayed Attempt id from the log and changes nothing', async () => {
    const world = await startedWorld();
    await world.take('stoke', { attemptId: 'first' });
    const revision = world.revision();
    await world.take('stoke', { attemptId: 'second' });
    const replay = await unchangedBy(world, () =>
      world.take('stoke', { attemptId: 'first', expectedRevision: revision - 1 })
    );
    assert.equal(replay.success, true);
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.iterative, {
      attempt: world.stepState().log[0],
      stepEnd: null,
      rest: null,
      replayed: true,
    });
  });

  it('refuses a replay while an execution journal is planned, changing nothing', async () => {
    const world = await startedWorld();
    await world.take('stoke', { attemptId: 'first' });
    await world.manager.updateExecutionJournal(
      world.actor,
      world.runId,
      {
        type: 'plan',
        plan: {
          operationId: 'op-open',
          requestId: 'req-open',
          baseRunRevision: world.revision(),
          intent: { stepIndex: 0 },
          effects: [{ effectId: 'open', kind: 'open', planned: null }],
        },
      },
      { expectedRevision: world.revision(), journal: 'executionJournal' }
    );
    const reply = await unchangedBy(world, () => world.take('stoke', { attemptId: 'first' }));
    assert.equal(reply.reason, 'recoveryRequired');
    const fresh = await unchangedBy(world, () => world.take('stoke', { attemptId: 'fresh' }));
    assert.equal(fresh.reason, 'recoveryRequired');
  });

  it('refuses a stale revision before any describe or roll', async () => {
    const world = await startedWorld();
    await world.take('idle');
    let described = 0;
    const describe = world.engine.describeIterativeAttemptCheck.bind(world.engine);
    world.engine.describeIterativeAttemptCheck = (args) => {
      described += 1;
      return describe(args);
    };
    const reply = await unchangedBy(world, () =>
      world.take('hammer', { expectedRevision: world.revision() - 1 })
    );
    assert.equal(reply.reason, 'stale-run');
    assert.equal(described, 0);
  });

  it('keeps only the newest 25 replayable after 30 attempts, across a new session', async () => {
    const world = await startedWorld();
    const revisions = [];
    for (let n = 1; n <= 30; n += 1) {
      revisions.push(world.revision());
      await world.take('idle', { attemptId: `idle-${String(n).padStart(2, '0')}` });
    }
    assert.equal(world.stepState().log.length, 25);
    assert.equal(world.stepState().compacted.attempts, 5);
    const replay = await world.take('idle', {
      attemptId: 'idle-28',
      expectedRevision: revisions[27],
    });
    assert.equal(replay.replayed, true);
    assert.equal(replay.iterative.attempt.attempt, 28);
    const folded = await unchangedBy(world, () =>
      world.take('idle', { attemptId: 'idle-01', expectedRevision: revisions[0] })
    );
    assert.equal(folded.reason, 'stale-run');
    const session = createJournalCommandsForFabricate(world.fabricate, world.authority);
    const again = await session.executeJournalRunCommand(
      request(
        world,
        'takeAction',
        { actionId: 'idle', attemptId: 'idle-28' },
        {
          expectedRevision: revisions[27],
        }
      ),
      { interactive: false }
    );
    assert.equal(again.replayed, true);
  });

  it('refuses a malformed takeAction as invalid-command and accepts a well-formed one', async () => {
    const world = await startedWorld();
    for (const payload of [
      { actionId: 'idle', attemptId: '' },
      { actionId: 'idle', attemptId: 'x'.repeat(65) },
      { actionId: 'idle' },
      { attemptId: 'no-action' },
      { actionId: 'idle', attemptId: 5 },
    ]) {
      const reply = await unchangedBy(world, () =>
        world.service.handleRequest(request(world, 'takeAction', payload), 'gm')
      );
      assert.equal(reply.reason, 'invalid-command', JSON.stringify(payload));
    }
    const longest = await world.service.handleRequest(
      request(world, 'takeAction', { actionId: 'idle', attemptId: 'x'.repeat(64) }),
      'gm'
    );
    assert.equal(longest.success, true, JSON.stringify(longest));
  });

  it('refuses ill-formed materialChoices as invalid-command before any describe', async () => {
    const world = await startedWorld();
    const choice = (materialId, optionId = 'coal') => ({ materialId, optionId });
    const many = (count) => Array.from({ length: count }, (_, n) => choice(`m${n}`));
    for (const materialChoices of [
      [choice('fuel'), choice('fuel', 'charcoal')],
      many(33),
      [{ materialId: 5, optionId: 'coal' }],
      [{ materialId: 'fuel', optionId: null }],
      [choice('Fuel')],
      'coal',
      null,
    ]) {
      const payload = { actionId: 'idle', attemptId: 'choices', materialChoices };
      const reply = await unchangedBy(world, () =>
        world.service.handleRequest(request(world, 'takeAction', payload), 'gm')
      );
      assert.equal(reply.reason, 'invalid-command', JSON.stringify(materialChoices));
    }
    const payload = { actionId: 'idle', attemptId: 'choices', materialChoices: many(32) };
    const named = await unchangedBy(world, () =>
      world.service.handleRequest(request(world, 'takeAction', payload), 'gm')
    );
    assert.equal(named.reason, 'material-choice-invalid', 'well-formed, naming no material');
  });

  it('refuses a takeAction for any run type but crafting before any describe', async () => {
    const world = await startedWorld();
    const reply = await unchangedBy(world, () =>
      world.service.handleRequest(
        request(
          world,
          'takeAction',
          { actionId: 'hammer', attemptId: 'gather' },
          {
            runType: 'gathering',
          }
        ),
        'gm'
      )
    );
    assert.equal(reply.reason, 'invalid-command');
    assert.deepEqual(world.messages, []);
  });

  it('checks the actor owner before it answers a replay', async () => {
    const world = await startedWorld();
    const sent = request(world, 'takeAction', { actionId: 'stoke', attemptId: 'mine' });
    assert.equal((await world.service.handleRequest(sent, 'player')).success, true);
    const reply = await unchangedBy(world, () =>
      world.service.handleRequest({ ...sent, requestId: 'observer-replay' }, 'observer')
    );
    assert.equal(reply.reason, 'owner-required');
    assert.equal(Object.hasOwn(reply, 'iterative'), false);
  });
});

describe('a refused Iterative Attempt changes nothing', () => {
  const unreachable = (world) => {
    world.system.iterative.actions[2].availability.rules = [
      { source: 'counter', counterId: 'heat', op: '>=', value: 9 },
    ];
  };
  const cases = {
    'action-not-found': { act: (world) => world.take('nope') },
    'action-unavailable': { arrange: unreachable, act: (world) => world.take('idle') },
    'cost-unaffordable': { options: { fuel: 3 }, act: (world) => world.take('heave') },
    'step-time-pending': { gated: true, act: (world) => world.take('idle') },
  };
  for (const [reason, { options = {}, arrange, gated, act }] of Object.entries(cases)) {
    it(`refuses ${reason}`, async () => {
      const world = iterativeCommandWorld(options);
      arrange?.(world);
      assert.equal((await world.start()).success, true);
      if (gated) await armGate(world);
      const reply = await unchangedBy(world, () => act(world));
      assert.equal(reply.success, false);
      assert.equal(reply.reason, reason);
      assert.equal(Object.hasOwn(reply, 'check'), false);
      assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    });
  }

  it('carries the resolver detail verbatim', async () => {
    const world = await startedWorld({ fuel: 3 });
    const reply = await world.take('heave');
    assert.deepEqual(reply.detail, { entryId: 'lift', counterId: 'fuel', amount: 5, value: 3 });
  });

  it('resolves a matured gate armed by an older run, nothing consumed again, resuming it', async () => {
    const world = await startedWorld();
    await armGate(world);
    const before = world.revision();
    assert.equal((await world.take('idle')).reason, 'step-time-pending');
    assert.equal(world.revision(), before);
    globalThis.game.time.worldTime += 3600;
    const ores = world.actor.items.length;
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(world.actor.items.length, ores);
    assert.equal(world.run().status, 'inProgress');
    assert.equal(world.run().steps[0].status, 'inProgress');
  });
});

describe('a checked Iterative Attempt', () => {
  it('rolls the routed check for its action and promotes the step evidence to check', async () => {
    const world = await startedWorld();
    world.nextTotal = 15;
    const reply = await world.take('hammer');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.deepEqual(reply.iterative.attempt.check, { success: true, outcomeId: 'hit', value: 15 });
    assert.equal(heat(world), 1);
    assert.deepEqual(world.run().steps[0].resolutionSnapshot, { kind: 'check', mode: 'iterative' });
    world.nextTotal = 3;
    const missed = await world.take('hammer');
    assert.deepEqual(missed.iterative.attempt.check, {
      success: false,
      outcomeId: 'miss',
      value: 3,
    });
    assert.equal(heat(world), 1, 'a failed check is an outcome, not a refusal');
  });

  it('refuses a roll leg for another action as check-mismatch and posts no roll', async () => {
    const world = await startedWorld();
    const described = await world.service.handleRequest(
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'leg' }),
      'gm'
    );
    assert.equal(described.checkRequired, true, JSON.stringify(described));
    const reply = await unchangedBy(world, () =>
      world.service.handleRequest(
        request(world, 'takeAction', {
          actionId: 'stoke',
          attemptId: 'leg',
          prepareToken: described.prepareToken,
          rollDecision: {},
        }),
        'gm'
      )
    );
    assert.equal(reply.reason, 'check-mismatch');
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    assert.equal(Object.hasOwn(reply, 'check'), false);
  });

  it('releases a takeAction prepare token, and the prompt names what it releases', async () => {
    const world = await startedWorld();
    const first = await world.service.handleRequest(
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'held' }),
      'gm'
    );
    const release = () =>
      world.service.handleRequest(
        request(world, 'releaseCheck', {
          prepareToken: first.prepareToken,
          releases: 'takeAction',
        }),
        'gm'
      );
    assert.deepEqual(await release(), { success: true, cancelled: true });
    assert.equal((await release()).reason, 'prepare-token-invalid', 'a token releases once');
    const sent = [];
    await settlePromptedCheck(
      { action: 'takeAction', payload: { actionId: 'hammer' } },
      { prepareToken: 'token', promptDescriptor: {} },
      {
        sendCommand: async (command) => {
          sent.push(command);
        },
        promptCheck: async () => null,
      }
    );
    assert.deepEqual(sent[0].payload, { prepareToken: 'token', releases: 'takeAction' });
  });

  it('binds a prepare token to its operation, for a settle and for a release', async () => {
    const world = await startedWorld();
    const leg = (extra = {}) =>
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'bound', ...extra });
    const described = await world.service.handleRequest(leg(), 'gm');
    const { prepareToken } = described;
    const execute = await unchangedBy(world, () =>
      world.service.handleRequest(
        request(world, 'execute', { prepareToken, rollDecision: {} }),
        'gm'
      )
    );
    assert.equal(execute.reason, 'prepare-token-invalid', JSON.stringify(execute));
    assert.deepEqual(world.messages, [], 'an execute leg rolls nothing on a takeAction token');
    const wrongRelease = await world.service.handleRequest(
      request(world, 'releaseCheck', { prepareToken, releases: 'execute' }),
      'gm'
    );
    assert.equal(wrongRelease.reason, 'prepare-token-invalid');
    const rolled = await world.service.handleRequest(leg({ prepareToken, rollDecision: {} }), 'gm');
    assert.equal(rolled.success, true, JSON.stringify(rolled));
    assert.equal(rolled.iterative.attempt.actionId, 'hammer');
  });

  it('refuses stale-run when another manager moves the run at persist, posting no roll', async () => {
    const world = await startedWorld();
    const update = world.manager.updateRun.bind(world.manager);
    let bumped = false;
    world.manager.updateRun = async (actor, run, options) => {
      if (!bumped) {
        bumped = true;
        const other = new CraftingRunManager();
        const current = other.getActiveRun(actor, run.id);
        await other.updateRun(actor, current, { expectedRevision: current.runRevision });
      }
      return update(actor, run, options);
    };
    const reply = await world.take('hammer');
    world.manager.updateRun = update;
    assert.equal(bumped, true);
    assert.equal(reply.reason, 'stale-run', JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'check'), false);
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    assert.equal(world.stepState().log.length, 0);
    assert.deepEqual(world.messages, []);
  });

  it('keeps a secret check GM-only and posts no player roll when it is then refused', async () => {
    const world = await startedWorld();
    world.visibility.getVisibleRecipes = ({ viewer }) =>
      viewer?.isGM ? [{ recipe: world.recipe }] : [];
    const described = await world.service.handleRequest(
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'secret' }),
      'player'
    );
    assert.equal(described.checkRequired, true, JSON.stringify(described));
    const update = world.manager.updateRun.bind(world.manager);
    world.manager.updateRun = async (actor, run, options) => {
      const other = new CraftingRunManager();
      const current = other.getActiveRun(actor, run.id);
      await other.updateRun(actor, current, { expectedRevision: current.runRevision });
      world.manager.updateRun = update;
      return update(actor, run, options);
    };
    const reply = await world.service.handleRequest(
      request(world, 'takeAction', {
        actionId: 'hammer',
        attemptId: 'secret',
        prepareToken: described.prepareToken,
        rollDecision: {},
      }),
      'player'
    );
    assert.equal(reply.success, false);
    assert.equal(world.messages.length, 1, 'only the GM roll posted at evaluation');
    assert.ok(world.messages[0].rolls?.length > 0, 'it is the roll message');
    assert.equal(world.messages[0].rollOptions?.rollMode, 'gmroll');
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    assert.equal(world.stepState().log.length, 0);
  });
});

describe('a secret checked Iterative Attempt', () => {
  /** A world whose recipe only the GM sees, so the player's checks are secret. */
  async function secretWorld() {
    const world = await startedWorld();
    world.visibility.getVisibleRecipes = ({ viewer }) =>
      viewer?.isGM ? [{ recipe: world.recipe }] : [];
    const leg = (extra = {}) =>
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'hidden', ...extra });
    const described = await world.service.handleRequest(leg(), 'player');
    assert.equal(described.checkRequired, true, JSON.stringify(described));
    const revision = world.revision();
    const reply = await world.service.handleRequest(
      leg({ prepareToken: described.prepareToken, rollDecision: {} }),
      'player'
    );
    return { world, leg, revision, reply };
  }

  it('answers its outcome with the check hidden', async () => {
    const { world, reply } = await secretWorld();
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(reply.secret, true);
    assert.equal(reply.iterative.attempt.actionId, 'hammer');
    assert.equal(reply.iterative.attempt.check, null);
    assert.equal(reply.iterative.stepEnd, null);
    assert.deepEqual(world.stepState().log[0].check, {
      success: true,
      outcomeId: 'hit',
      value: 15,
    });
  });

  it('replays it with the check hidden from the player and shown to the GM', async () => {
    const { world, leg, revision } = await secretWorld();
    const replay = (sender) =>
      unchangedBy(world, () =>
        world.service.handleRequest({ ...leg(), expectedRevision: revision }, sender)
      );
    const player = await replay('player');
    assert.equal(player.replayed, true, JSON.stringify(player));
    assert.equal(player.iterative.attempt.check, null);
    assert.equal(player.iterative.attempt.requestId, 'hidden');
    const gm = await replay('gm');
    assert.deepEqual(gm.iterative.attempt.check, { success: true, outcomeId: 'hit', value: 15 });
  });
});

describe('two command services over one ledger', () => {
  it('refuse the second roll of one revision stale, before it consumes its token', async () => {
    const world = await startedWorld();
    const ledger = sharedAuthorityWorld();
    const consumed = [];
    const serviceOver = (label) => {
      const authority = ledger.realm('gm');
      const run = authority.run.bind(authority);
      authority.run = (claimed, handler) =>
        run(claimed, (helpers) =>
          handler({
            ...helpers,
            consumePrepareToken: (...args) => {
              consumed.push(label);
              return helpers.consumePrepareToken(...args);
            },
          })
        );
      const manager = new CraftingRunManager();
      const engine = new CraftingEngine(
        world.recipeManager,
        manager,
        world.modes,
        null,
        null,
        null,
        {
          getCraftingSystem: (id) => world.systems.getSystem(id),
          rollDie: world.die.rollDie,
        }
      );
      const fabricate = { ...world.fabricate, craftingEngine: engine, craftingRunManager: manager };
      return createJournalCommandsForFabricate(fabricate, authority);
    };
    const [a, b] = [serviceOver('a'), serviceOver('b')];
    const revision = world.revision();
    const leg = (attemptId, extra = {}) =>
      request(
        world,
        'takeAction',
        { actionId: 'hammer', attemptId, ...extra },
        {
          expectedRevision: revision,
        }
      );
    const describedA = await a.handleRequest(leg('a'), 'gm');
    const describedB = await b.handleRequest(leg('b'), 'gm');
    assert.equal(describedA.checkRequired, true, JSON.stringify(describedA));
    assert.equal(describedB.checkRequired, true, JSON.stringify(describedB));
    const rolled = (prepareToken) => ({ rollDecision: {}, prepareToken });
    const rollA = await a.handleRequest(leg('a', rolled(describedA.prepareToken)), 'gm');
    assert.equal(rollA.success, true, JSON.stringify(rollA));
    const messages = world.messages.length;
    const before = world.flag();
    const rollB = await b.handleRequest(leg('b', rolled(describedB.prepareToken)), 'gm');
    assert.equal(rollB.reason, 'stale-run');
    assert.deepEqual(world.flag(), before);
    assert.equal(world.messages.length, messages);
    assert.deepEqual(consumed, ['a']);
  });
});

describe('Fabricate#takeCraftingAction', () => {
  /** The crafting facade bound to the world, as the composition root binds it. */
  async function facadeWorld(options = {}) {
    const { craftingFacade } = await import('../src/bootstrap/craftingFacade.js');
    const world = await startedWorld(options);
    globalThis.game.actors = Object.assign([world.actor], {
      get: (id) => (id === world.actor.id ? world.actor : undefined),
    });
    const facade = Object.assign(Object.create(craftingFacade), {
      _requireReady() {},
      craftingRunManager: world.manager,
      executeJournalRunCommand: (command, commandOptions) =>
        world.service.executeJournalRunCommand(command, commandOptions),
    });
    const take = (actionId, extra = {}) =>
      facade.takeCraftingAction({
        actorId: world.actor.id,
        runId: world.runId,
        actionId,
        ...extra,
      });
    return { world, facade, take };
  }

  it('posts a checked non-terminal attempt roll itself, exactly once', async () => {
    const { world, take } = await facadeWorld();
    const reply = await take('hammer');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(typeof reply.attemptId, 'string');
    assert.equal(world.messages.length, 1);
    assert.equal(world.messages[0].rolls[0].total, 15, 'the check roll');
  });

  it('lets the craft card of a public checked terminal attempt claim its roll', async () => {
    const { world, take } = await facadeWorld({ steps: 1 });
    for (const actionId of ['stoke', 'stoke', 'stoke']) await take(actionId);
    world.messages.length = 0;
    const leg = (extra) =>
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'public', ...extra });
    const described = await world.service.handleRequest(leg({}), 'gm');
    const reply = await world.service.handleRequest(
      leg({ prepareToken: described.prepareToken, rollDecision: { rollMode: 'publicroll' } }),
      'gm'
    );
    assert.equal(reply.iterative.stepEnd.kind, 'success', JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false, 'the card claimed the roll');
    assert.equal(world.messages.length, 1, 'one card and no second roll message');
    assert.ok(String(world.messages[0].content).includes('fabricate-craft-chat'));
    assert.equal(world.messages[0].rolls?.[0]?.total, 15);
  });

  it('posts a default checked terminal attempt roll as its own self roll beside the card', async () => {
    const { world, take } = await facadeWorld({ steps: 1 });
    for (const actionId of ['stoke', 'stoke', 'stoke']) await take(actionId);
    world.messages.length = 0;
    const reply = await take('hammer');
    assert.equal(reply.iterative.stepEnd.kind, 'success', JSON.stringify(reply));
    assert.equal(world.messages.length, 2, 'the card and one roll message');
    const card = world.messages.find((message) =>
      String(message.content ?? '').includes('fabricate-craft-chat')
    );
    assert.ok(card, 'the craft card posted');
    assert.equal(card.rolls?.length ?? 0, 0, 'a self roll cannot ride the public card');
    const rolls = world.messages.filter((message) => message !== card);
    assert.equal(rolls.length, 1);
    assert.equal(rolls[0].rollOptions?.rollMode, 'selfroll');
    assert.equal(rolls[0].rolls[0].total, 15);
  });

  it('answers a retried attemptId from the log, charging once', async () => {
    const { world, take } = await facadeWorld();
    const fuel = () => world.stepState().counters.find((row) => row.counterId === 'fuel').value;
    const expectedRevision = world.revision();
    const first = await take('stoke', { attemptId: 'retry-1', expectedRevision });
    assert.equal(first.success, true, JSON.stringify(first));
    const spent = fuel();
    const again = await take('stoke', { attemptId: 'retry-1', expectedRevision });
    assert.equal(again.replayed, true, JSON.stringify(again));
    assert.equal(again.attemptId, 'retry-1');
    assert.equal(again.runRevision, expectedRevision + 1);
    assert.equal(world.revision(), expectedRevision + 1);
    assert.equal(fuel(), spent, 'the retry paid nothing');
  });

  it('forwards materialChoices, so the named option is the one used up', async () => {
    const library = forgeLibrary();
    library.actions.find((action) => action.id === 'idle').materials = [
      { id: 'fuel', options: [CHARCOAL, COAL] },
    ];
    const { take } = await facadeWorld({ library, stocks: { charcoal: 2, coal: 2 } });
    const materialChoices = [{ materialId: 'fuel', optionId: 'coal' }];
    const reply = await take('idle', { materialChoices });
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(reply.iterative.attempt.used[0].optionId, 'coal');
  });

  it('refuses a supplied attemptId without its revision, and an ill-formed one', async () => {
    const { world, take } = await facadeWorld();
    for (let n = 0; n < 30; n += 1)
      await take('idle', { attemptId: `facade-${n}`, expectedRevision: world.revision() });
    const before = world.flag();
    assert.equal((await take('idle', { attemptId: 'facade-0' })).reason, 'invalid-command');
    assert.equal(
      (await take('idle', { attemptId: '', expectedRevision: 1 })).reason,
      'invalid-command'
    );
    assert.deepEqual(world.flag(), before);
  });

  it('answers a non-owner with the NeedsOwner message and a missing run with NoRun', async () => {
    const { world, facade, take } = await facadeWorld();
    globalThis.game.user = { id: 'observer', isGM: false };
    assert.equal((await take('idle')).message, 'FABRICATE.App.Journal.Actions.NeedsOwner');
    globalThis.game.user = { id: 'gm', isGM: true };
    const missing = await facade.takeCraftingAction({
      actorId: world.actor.id,
      runId: 'gone',
      actionId: 'idle',
    });
    assert.equal(missing.message, 'FABRICATE.App.Journal.Actions.NoRun');
  });
});

/** A relative-check world whose `hammer` picks `pick`, and whose recipe sets `recipe` fields. */
async function difficultyWorld({ pick, recipe = {}, routed = RELATIVE_ROUTED_CHECK } = {}) {
  const library = forgeLibrary();
  if (pick) library.actions[1].difficulty = pick;
  const base = forgeRecipe().toJSON();
  const authored = new Recipe({
    ...base,
    ...recipe,
    iterative: { ...base.iterative, ...recipe.iterative },
  });
  return startedWorld({ library, routed, recipe: authored });
}

const override = (difficulty) => ({
  iterative: { actionDifficulty: [{ actionId: 'hammer', difficulty }] },
});
const preparedPolicy = (world) => world.described.at(-1).privateEvaluation.decisionPolicy;

describe("an action's difficulty on its prepared check", () => {
  const CASES = [
    ['the default', {}, 10, 'great'],
    ['a tier pick', { pick: { tierId: 'tier-hard' } }, 18, 'miss'],
    ['a custom pick', { pick: { dc: 14 } }, 14, 'hit'],
    [
      'a recipe override over a tier pick',
      { pick: { tierId: 'tier-hard' }, recipe: override({ tierId: 'tier-easy' }) },
      8,
      'great',
    ],
    [
      'a custom recipe override over a custom pick',
      { pick: { dc: 3 }, recipe: override({ dc: 16 }) },
      16,
      'miss',
    ],
    ['an empty override over a pick', { pick: { dc: 3 }, recipe: override({}) }, 10, 'great'],
  ];
  for (const [name, options, target, outcomeId] of CASES) {
    it(`prepares and grades ${name} at ${target}`, async () => {
      const world = await difficultyWorld(options);
      world.nextTotal = 15;
      const reply = await world.take('hammer');
      assert.equal(reply.success, true, JSON.stringify(reply));
      assert.equal(preparedPolicy(world).target, target);
      assert.equal(reply.iterative.attempt.check.outcomeId, outcomeId);
    });
  }

  it('moves the prepared count.required under a count check', async () => {
    const routed = {
      ...RELATIVE_ROUTED_CHECK,
      rollFormula: '',
      evaluation: countEvaluation(),
      tiers: [{ id: 'tier-many', name: 'Many', successes: 2 }],
    };
    const required = async (options) => {
      const world = await difficultyWorld({ routed, ...options });
      const described = await world.service.handleRequest(
        request(world, 'takeAction', { actionId: 'hammer', attemptId: 'count' }),
        'gm'
      );
      assert.equal(described.checkRequired, true, JSON.stringify(described));
      return preparedPolicy(world).count.required;
    };
    assert.equal(await required({}), 1);
    assert.equal(await required({ pick: { tierId: 'tier-many' } }), 2);
    assert.equal(await required({ pick: { successes: 3 } }), 3);
    assert.equal(await required({ pick: { successes: 3 }, recipe: override({ successes: 4 }) }), 4);
  });

  it('moves a character-value target by a custom adjustment pick', async () => {
    const routed = {
      ...RELATIVE_ROUTED_CHECK,
      evaluation: {
        product: 'sum',
        direction: 'over',
        target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add' },
      },
    };
    const world = await difficultyWorld({ routed, pick: { adjustment: 2 } });
    await world.take('hammer');
    assert.equal(preparedPolicy(world).target, 3 + 2);
  });

  it("ignores the recipe's Check tier for an action with its own pick, and rolls one without", async () => {
    const recipe = { checkTierId: 'tier-easy' };
    const own = await difficultyWorld({ pick: { tierId: 'tier-hard' }, recipe });
    await own.take('hammer');
    assert.equal(preparedPolicy(own).target, 18);
    const none = await difficultyWorld({ recipe });
    await none.take('hammer');
    assert.equal(preparedPolicy(none).target, 8);
  });

  it('grades the take against the difficulty described, never one edited before the take', async () => {
    const world = await difficultyWorld({ pick: { tierId: 'tier-easy' } });
    world.afterDescribe(() => {
      world.editTerms((terms) => {
        terms.craftingCheck.routed.tiers[0].dc = 18;
      });
      world.system.craftingCheck.routed.tiers[0].dc = 18;
    });
    world.nextTotal = 9;
    const reply = await world.take('hammer');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(world.run().termsSnapshot.craftingCheck.routed.tiers[0].dc, 18, 'the edit held');
    assert.deepEqual(reply.iterative.attempt.check, { success: true, outcomeId: 'hit', value: 9 });
  });
});

describe('an Iterative Attempt while the check is off', () => {
  const OFF = Object.freeze({ enabled: false, landingOutcomeId: null });
  const offWorld = (check = OFF, options = {}) => {
    const library = forgeLibrary();
    library.check = { ...check };
    return startedWorld({ library, routed: RELATIVE_ROUTED_CHECK, ...options });
  };
  const rolled = (world) => world.messages.filter((message) => message.rolls?.length > 0);

  it('lands a rolling action with no roll, no prepare token and no Tool latch', async () => {
    const shatter = {
      id: 'shatter',
      breakTools: true,
      condition: { type: 'outcomeTier', tierIds: ['hit'] },
    };
    const world = await offWorld(OFF, {
      steps: 1,
      tools: ['tongs'],
      toolBreakage: { authority: 'checkDriven' },
      routed: { ...RELATIVE_ROUTED_CHECK, checkBreakage: { triggers: [shatter] } },
    });
    const reply = await world.service.handleRequest(
      request(world, 'takeAction', { actionId: 'hammer', attemptId: 'landed' }),
      'gm'
    );
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(Object.hasOwn(reply, 'prepareToken'), false);
    assert.equal(Object.hasOwn(reply, 'checkRequired'), false);
    assert.deepEqual(world.described, [{ required: false }]);
    const landed = { success: true, outcomeId: 'hit', value: null, landed: true };
    assert.deepEqual(reply.iterative.attempt.check, landed);
    assert.deepEqual(world.stepState().log[0].check, landed);
    assert.equal(heat(world), 1, 'a success effect applies on the Landing Outcome');
    assert.deepEqual(rolled(world), []);
    assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    assert.equal(world.stepState().toolBreakOwed, null);
    assert.equal(world.run().steps[0].resolutionSnapshot.kind, 'none');
  });

  it('never applies a Modifier reading @check on a landed attempt', async () => {
    const library = forgeLibrary();
    library.check = { ...OFF };
    library.actionAdjustments = [
      {
        id: 'skill',
        name: 'Skill',
        op: 'add',
        target: 'increase',
        counterId: 'heat',
        from: { kind: 'action', actionId: 'hammer' },
        amount: '@check.value',
        when: { combine: 'all', rules: [] },
      },
    ];
    const world = await startedWorld({ library, routed: RELATIVE_ROUTED_CHECK });
    const reply = await world.take('hammer');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(reply.iterative.attempt.check.landed, true);
    assert.equal(heat(world), 1, 'the strike applies unadjusted');
    assert.equal(world.stepState().log[0].adjustments, undefined);
  });

  it('lands on the named Landing Outcome', async () => {
    const world = await offWorld({ enabled: false, landingOutcomeId: 'great' });
    const reply = await world.take('hammer');
    assert.equal(reply.iterative.attempt.check.outcomeId, 'great');
  });

  it('leaves a check: none action unchecked', async () => {
    const world = await offWorld();
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.equal(reply.iterative.attempt.check, null);
  });

  it('refuses an unresolvable landing as roll-unavailable with nothing spent', async () => {
    const world = await offWorld();
    world.editTerms((terms) => {
      terms.iterative.check = { enabled: false, landingOutcomeId: 'nope' };
    });
    const revision = world.revision();
    const supply = world.supply();
    const reply = await unchangedBy(world, () => world.take('hammer'));
    assert.equal(reply.reason, 'roll-unavailable', JSON.stringify(reply));
    assert.equal(world.revision(), revision);
    assert.deepEqual(world.stepState().log, []);
    assert.deepEqual(world.supply(), supply);
    assert.deepEqual(rolled(world), []);
  });

  it('still refuses a stale revision as stale-run', async () => {
    const world = await offWorld();
    await world.take('idle');
    const reply = await unchangedBy(world, () =>
      world.take('hammer', { expectedRevision: world.revision() - 1 })
    );
    assert.equal(reply.reason, 'stale-run');
  });

  it('keeps rolling a run begun with the check on after the live check is turned off', async () => {
    const world = await startedWorld();
    world.system.iterative.check = { ...OFF };
    world.nextTotal = 15;
    const reply = await world.take('hammer');
    assert.equal(world.described.at(-1).required, true);
    assert.deepEqual(reply.iterative.attempt.check, { success: true, outcomeId: 'hit', value: 15 });
    assert.equal(Object.hasOwn(world.stepState().log[0].check, 'landed'), false);
    assert.ok(reply.rollHandoff, 'the rolled check hands its roll off');
  });
});

describe('an Iterative Attempt while the check is off, the gaps', () => {
  const OFF = Object.freeze({ enabled: false, landingOutcomeId: null });
  const landed = { success: true, outcomeId: 'hit', value: null, landed: true };

  it('refuses a roll prepared before the terms turned the check off as check-mismatch', async () => {
    const world = await startedWorld();
    world.afterDescribe(() =>
      world.editTerms((terms) => {
        terms.iterative.check = { ...OFF };
      })
    );
    world.nextTotal = 15;
    const reply = await world.take('hammer');
    assert.equal(reply.success, false, JSON.stringify(reply));
    assert.equal(reply.reason, 'check-mismatch', JSON.stringify(reply));
    assert.deepEqual(world.stepState().log, []);
  });

  it('answers a replayed landed Attempt id from the log, still landed and rolling nothing', async () => {
    const library = forgeLibrary();
    library.check = { ...OFF };
    const world = await startedWorld({ library, routed: RELATIVE_ROUTED_CHECK });
    await world.take('hammer', { attemptId: 'first' });
    const revision = world.revision();
    await world.take('stoke', { attemptId: 'second' });
    const replay = await unchangedBy(world, () =>
      world.take('hammer', { attemptId: 'first', expectedRevision: revision - 1 })
    );
    assert.equal(replay.success, true, JSON.stringify(replay));
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.iterative.attempt.check, landed);
    assert.deepEqual(
      world.messages.filter((message) => message.rolls?.length > 0),
      []
    );
  });
});

describe('an Iterative Attempt with statuses and every-session effects', () => {
  /** Stoke applies molten for 2 sessions while it is inactive; every session puts one fuel back. */
  function statusLibrary() {
    const library = forgeLibrary();
    library.statuses = [{ id: 'molten', label: 'Molten', maxStacks: 1 }];
    library.everySession = [
      {
        id: 'refill',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'fuel' },
        op: 'add',
        amount: '1',
      },
    ];
    library.actions[0].effects.push({
      id: 'melt',
      when: { combine: 'all', rules: [{ source: 'status', op: 'notIn', statusIds: ['molten'] }] },
      target: { kind: 'status', statusId: 'molten' },
      op: 'apply',
      amount: '2',
    });
    return library;
  }
  const REFILL = [{ everySessionId: 'refill', counterId: 'fuel', delta: 1, rolled: null }];

  it('persists three attempts and reads each back as resolved', async () => {
    const world = await startedWorld({ library: statusLibrary() });
    const expected = [
      [
        [{ statusId: 'molten', remaining: 2, stacks: 1 }],
        [{ statusId: 'molten', change: 'applied', remaining: 2, stacks: 1 }],
      ],
      [[{ statusId: 'molten', remaining: 1, stacks: 1 }], []],
      [[], [{ statusId: 'molten', change: 'ended', remaining: 1, stacks: 1 }]],
    ];
    for (const [index, [statuses, statusChanges]] of expected.entries()) {
      const reply = await world.take('stoke', { attemptId: `stoke-${index}` });
      assert.equal(reply.success, true, JSON.stringify(reply));
      const state = world.stepState();
      assert.deepEqual(state.statuses, statuses, `attempt ${index + 1}`);
      assert.deepEqual(state.log.at(-1).statusChanges, statusChanges);
      assert.deepEqual(state.log.at(-1).everySession, REFILL);
      assert.deepEqual(reply.iterative.attempt, state.log.at(-1));
    }
    assert.equal(world.stepState().counters.find((row) => row.counterId === 'fuel').value, 6);
  });

  it('replays a logged entry with its rows, charging nothing', async () => {
    const world = await startedWorld({ library: statusLibrary() });
    await world.take('stoke', { attemptId: 'first' });
    const revision = world.revision();
    await world.take('stoke', { attemptId: 'second' });
    const replay = await unchangedBy(world, () =>
      world.take('stoke', { attemptId: 'first', expectedRevision: revision - 1 })
    );
    assert.equal(replay.replayed, true);
    assert.deepEqual(replay.iterative.attempt.statusChanges, [
      { statusId: 'molten', change: 'applied', remaining: 2, stacks: 1 },
    ]);
    assert.deepEqual(replay.iterative.attempt.everySession, REFILL);
  });

  it('refuses a stale write with the statuses unchanged', async () => {
    const world = await startedWorld({ library: statusLibrary() });
    await world.take('stoke');
    const reply = await unchangedBy(world, () =>
      world.take('stoke', { expectedRevision: world.revision() - 1 })
    );
    assert.equal(reply.reason, 'stale-run');
    assert.deepEqual(world.stepState().statuses, [{ statusId: 'molten', remaining: 2, stacks: 1 }]);
  });

  it('folds a status entry past 25 and answers its replay by the shipped folded rule', async () => {
    const world = await startedWorld({ library: statusLibrary() });
    const first = world.revision();
    await world.take('stoke', { attemptId: 'stoke-01' });
    for (let n = 2; n <= 26; n += 1) await world.take('idle', { attemptId: `idle-${n}` });
    const state = world.stepState();
    assert.equal(state.log.length, 25);
    assert.deepEqual(state.compacted.everySession, [{ counterId: 'fuel', total: 1 }]);
    assert.deepEqual(state.statuses, [{ statusId: 'molten', remaining: 2, stacks: 1 }]);
    const folded = await unchangedBy(world, () =>
      world.take('stoke', { attemptId: 'stoke-01', expectedRevision: first })
    );
    assert.equal(folded.success, false);
    assert.equal(folded.reason, 'stale-run');
  });
});

describe('a Crafting Session in a circumstance', () => {
  /** Normal 1–50 and Good 51–100 on a d100, starting in Normal. */
  const circumstanceLibrary = () => ({
    ...forgeLibrary(),
    circumstances: {
      enabled: true,
      startId: 'normal',
      roll: '1d100',
      list: [
        {
          id: 'normal',
          label: 'Normal',
          tint: null,
          range: { min: 1, max: 50 },
          next: null,
          checkBonus: 0,
        },
        {
          id: 'good',
          label: 'Good',
          tint: null,
          range: { min: 51, max: 100 },
          next: null,
          checkBonus: 1,
        },
      ],
    },
  });

  it('writes the advanced circumstance and its entry in the attempt’s one run write, and replays it', async () => {
    const world = await startedWorld({ library: circumstanceLibrary(), rolls: [80] });
    assert.equal(world.stepState().circumstanceId, 'normal');
    const revision = world.revision();
    const reply = await world.take('stoke', { attemptId: 'circ-1' });
    assert.equal(reply.success, true, reply.reason);
    assert.equal(world.revision(), revision + 1, 'one run write');
    assert.equal(world.stepState().circumstanceId, 'good');
    const recorded = {
      id: 'normal',
      checkBonus: 0,
      rolls: [{ kind: 'roll', total: 80 }],
      nextId: 'good',
    };
    assert.deepEqual(world.stepState().log.at(-1).circumstance, recorded);
    const drawn = world.die.requested.length;
    const replay = await world.take('stoke', { attemptId: 'circ-1' });
    assert.equal(replay.iterative.replayed, true);
    assert.deepEqual(replay.iterative.attempt.circumstance, recorded);
    assert.equal(world.die.requested.length, drawn, 'a replay draws nothing');
  });

  it('carries the circumstance a journalled step end left into the next step', async () => {
    const world = await startedWorld({ steps: 2, library: circumstanceLibrary(), rolls: [80] });
    await world.take('stoke');
    const ended = await world.take('blast');
    assert.equal(ended.iterative.stepEnd.kind, 'success');
    assert.equal(ended.iterative.attempt.circumstance.nextId, null);
    const begun = await world.begin();
    assert.equal(begun.success, true, begun.reason);
    assert.equal(world.stepState(1).circumstanceId, 'good');
  });
});

describe('an Iterative Attempt gated by Character Prerequisites', () => {
  const SMITH = { id: 'smith', name: 'Smith', path: 'skill', op: 'gte', value: 5 };

  /** The forge with `ids` on stoke and hammer, the smith prerequisite in the system's legacy copy. */
  async function gatedWorld({ ids = ['smith'], value = 5, supply = null } = {}) {
    const library = forgeLibrary();
    for (const action of library.actions.slice(0, 2)) action.prerequisiteIds = ids;
    if (supply) library.sessionSupply = supply;
    const world = iterativeCommandWorld({ library });
    world.system.characterPrerequisites = [{ ...SMITH, value }];
    assert.equal((await world.start()).success, true);
    return world;
  }

  it('refuses prerequisite-unmet with nothing spent or written, and no check prepared', async () => {
    const world = await gatedWorld();
    for (const actionId of ['stoke', 'hammer']) {
      const reply = await unchangedBy(world, () => world.take(actionId));
      assert.equal(reply.reason, 'prerequisite-unmet', JSON.stringify(reply));
      assert.deepEqual(reply.detail, { actionId, prerequisiteIds: ['smith'] });
      assert.equal(Object.hasOwn(reply, 'check'), false);
      assert.equal(Object.hasOwn(reply, 'rollHandoff'), false);
    }
    assert.deepEqual(world.messages, [], 'no roll was posted');
    assert.ok(
      world.described.every((descriptor) => descriptor.required === false),
      'no check was described for the routed roll'
    );
  });

  it('takes the action once the live roll data meets it', async () => {
    const world = await gatedWorld({ value: 3 });
    const reply = await world.take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
  });

  it('refuses an id the accepted terms do not resolve, even after the world adds it', async () => {
    const world = await gatedWorld({ ids: ['smith', 'master'], value: 3 });
    world.system.characterPrerequisites.push({ ...SMITH, id: 'master', value: 1 });
    const reply = await unchangedBy(world, () => world.take('stoke'));
    assert.deepEqual(reply.detail, { actionId: 'stoke', prerequisiteIds: ['master'] });
  });

  it('judges a pf2e actor.-rooted path against the live roll data, which a clone fails', async () => {
    const pf2eWorld = async (getRollData) => {
      const library = forgeLibrary();
      library.actions[0].prerequisiteIds = ['trained'];
      const world = iterativeCommandWorld({ library });
      world.system.characterPrerequisites = [structuredClone(TRAINED)];
      world.actor.getRollData = getRollData;
      assert.equal((await world.start()).success, true);
      return world;
    };
    const live = pf2eRollData(2);
    const reply = await (await pf2eWorld(() => live)).take('stoke');
    assert.equal(reply.success, true, JSON.stringify(reply));
    const cloned = await pf2eWorld(() => structuredClone(live));
    assert.equal((await cloned.take('stoke')).reason, 'prerequisite-unmet', 'positive control');
  });

  it('refuses it before an empty Session Supply', async () => {
    const world = await gatedWorld({ supply: { mode: 'gm', start: 0 } });
    assert.equal((await world.take('stoke')).reason, 'prerequisite-unmet');
    const met = await gatedWorld({ value: 3, supply: { mode: 'gm', start: 0 } });
    assert.equal((await met.take('stoke')).reason, 'session-supply-empty', 'positive control');
  });
});
