/**
 * Pins every refusal the iterative runtime mints: its code, its reply shape and which keys the
 * reply holds, so the refusals can move to one home without a wire byte changing. Each port-shaped
 * stub is one helper per leg, and every expectation is a literal.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveAttemptMaterials } from '../src/systems/iterative/attemptMaterialEffects.js';
import { chooseMaterialOptions } from '../src/systems/iterative/attemptMaterials.js';
import {
  describeIterativeAttemptCheck,
  inspectIterativeAttempt,
} from '../src/systems/iterative/iterativeAttemptCheck.js';
import {
  claimedRun,
  takeIterativeAttempt,
  underConsumedGrant,
} from '../src/systems/iterative/IterativeAttemptExecutor.js';
import { iterativeStartRefusal } from '../src/systems/iterative/iterativeCraftGate.js';
import { withIterativeOperations } from '../src/systems/iterative/iterativeJournalOperation.js';
import { refuse } from '../src/systems/iterative/iterativeRefusals.js';
import { createIterativeRestScan } from '../src/systems/iterative/iterativeRestScan.js';
import { settleRestedStep } from '../src/systems/iterative/iterativeRestSettlement.js';
import { prepareIterativeStepStart } from '../src/systems/iterative/iterativeStepStart.js';
import { settleJournalledAttempt } from '../src/systems/iterative/iterativeTerminalOperation.js';
import { preflightAttempt } from '../src/systems/iterative/preflightAttempt.js';
import {
  adjustPatch,
  readSupplyPolicy,
  spendFlagPatch,
  spendPatch,
} from '../src/systems/iterative/sessionSupply.js';
import { describePreparedJournalCheck } from '../src/systems/journalPreparedCheck.js';
import { ITERATIVE_LIBRARY_VERSION } from '../src/systems/normalize/iterativeLibrary.js';
import { RunLifecycleError } from '../src/systems/runLifecycleState.js';

import {
  action as attemptAction,
  library as stepTermsFixture,
  state as stepState,
} from './helpers/iterativeAttemptFixtures.js';
import {
  COOLING,
  COOLING_READY_AT,
  forgeLibrary,
  iterativeCommandWorld,
} from './helpers/iterativeCommandWorld.js';

const SUPPLY_FLAG_PATH = 'flags.fabricate.fabricate.sessionSupply.forge';

/** A reply with its message reduced to its type, so the shape is pinned and not the wording. */
const withMessage = (reply) => ({ ...reply, message: typeof reply.message });
const INACTIVE = { success: false, reason: 'lifecycle-refused', message: 'string' };
/** The claim leg's own inactive refusal, which the executor must answer unchanged. */
const INACTIVE_REFUSAL = claimedRun(
  { runs: { invalidate() {}, active: () => null } },
  { actor: { id: 'a' }, runId: 'r' }
).refusal;
const thrower = (error) => async () => {
  throw error;
};

const worldOf = async (options = {}) => {
  const world = iterativeCommandWorld(options);
  assert.equal((await world.start()).success, true);
  return world;
};

/** The one port seam the world-backed legs share: every grant attests as `trusted`. */
function grantAs(world, trusted = {}) {
  world.overridePort({ executionGrants: { consume: () => async () => trusted } });
}

function takeRequest(world, extra = {}) {
  return {
    actor: world.actor,
    componentSourceActors: [world.actor],
    runId: world.runId,
    expectedRevision: world.revision(),
    requestId: 'request-1',
    executionGrant: 'grant',
    actionId: 'idle',
    attemptId: 'attempt-1',
    recipeVisibility: world.visibility,
    ...extra,
  };
}

/** `takeIterativeAttempt` under a grant attesting `trusted`, settling through `settleJournalled`. */
function executorLeg(world, { trusted = {}, settleJournalled = () => 'settled', ...extra } = {}) {
  grantAs(world, trusted);
  return takeIterativeAttempt(world.port(world.engine), takeRequest(world, extra), {
    settleJournalled,
  });
}

const withDiceAction = () => {
  const library = forgeLibrary();
  library.actions.push({
    id: 'dicey',
    label: 'Dicey',
    categories: [],
    usesSession: false,
    availability: { combine: 'all', rules: [] },
    costs: [],
    check: 'none',
    effects: [
      {
        id: 'burst',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'add',
        amount: '1d6',
      },
    ],
  });
  return library;
};

describe('the executor leg', () => {
  it('answers a landing that resolves no check as roll-unavailable, with no detail key', async () => {
    const library = forgeLibrary();
    library.check = { enabled: false, landingOutcomeId: null };
    const world = await worldOf({ library });
    world.editTerms((terms) => {
      terms.iterative.check = { enabled: false, landingOutcomeId: 'nope' };
    });
    const reply = await executorLeg(world, { actionId: 'hammer' });
    assert.deepStrictEqual(reply, { success: false, reason: 'roll-unavailable' });
  });

  it('answers a prepared check that is not the action’s own as check-mismatch', async () => {
    const world = await worldOf();
    const reply = await executorLeg(world, { actionId: 'hammer' });
    assert.deepStrictEqual(reply, {
      success: false,
      reason: 'check-mismatch',
      detail: { actionId: 'hammer' },
    });
  });

  it('forwards the resolver’s refusal detail', async () => {
    const world = await worldOf({ library: withDiceAction() });
    world.engine.rollDie = () => {
      throw new Error('no die');
    };
    const reply = await executorLeg(world, { actionId: 'dicey' });
    assert.deepStrictEqual(reply, {
      success: false,
      reason: 'roll-unavailable',
      detail: { entryId: 'burst' },
    });
  });

  it('hands a terminal attempt to the settling leg and answers what it answers', async () => {
    const world = await worldOf();
    assert.equal((await world.take('blast')).success, true);
    const seen = [];
    const reply = await executorLeg(world, {
      actionId: 'stoke',
      settleJournalled: (_port, request) => {
        seen.push(Object.keys(request).includes('next'));
        return { success: true, settled: true };
      },
    });
    assert.deepStrictEqual(reply, { success: true, settled: true });
    assert.deepStrictEqual(seen, [true]);
  });

  it('answers a run write refused for an unknown code as lifecycle-refused, with no message key', async () => {
    const world = await worldOf();
    world.manager.updateRun = thrower(new RunLifecycleError('stale', 'UNKNOWN'));
    const reply = await executorLeg(world);
    assert.deepStrictEqual(reply, { success: false, reason: 'lifecycle-refused' });
  });

  it('answers a run write refused for an empty session as session-supply-empty, with no message key', async () => {
    const world = await worldOf();
    world.manager.updateRun = thrower(new RunLifecycleError('empty', 'SESSION_SUPPLY_EMPTY'));
    const reply = await executorLeg(world);
    assert.deepStrictEqual(reply, { success: false, reason: 'session-supply-empty' });
  });

  it('answers a run that is not active as lifecycle-refused with its message', async () => {
    const world = await worldOf();
    const reply = await executorLeg(world, { runId: 'gone' });
    assert.deepStrictEqual(reply, INACTIVE_REFUSAL);
  });

  it('answers a take on a completed run as lifecycle-refused with its message', async () => {
    const world = await worldOf({ steps: 1 });
    assert.equal((await world.take('blast')).success, true);
    assert.equal((await world.take('stoke')).success, true);
    assert.equal(world.historyRun().status, 'succeeded');
    const reply = await executorLeg(world);
    assert.deepStrictEqual(reply, INACTIVE_REFUSAL);
  });

  it('answers a run with an open execution journal as recoveryRequired', async () => {
    const world = await worldOf();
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
    const reply = await executorLeg(world);
    assert.deepStrictEqual(reply, { success: false, reason: 'recoveryRequired' });
  });
});

describe('the claim leg', () => {
  it('answers a missing run as inactive with a lifecycle-refused refusal', () => {
    const port = { runs: { invalidate: () => {}, active: () => null } };
    const claimed = claimedRun(port, { actor: { id: 'a' }, runId: 'r', expectedRevision: 1 });
    const { refusal, ...rest } = claimed;
    assert.deepStrictEqual([withMessage(refusal), rest], [INACTIVE, { inactive: true }]);
  });
});

describe('every refusal a throw before a plan answers', () => {
  const grantPort = () => ({ executionGrants: { consume: async () => ({}) } });
  const drive = (error) => underConsumedGrant(grantPort(), {}, 'takeAction', thrower(error));

  const LIFECYCLE = [
    'RUN_PAUSED',
    'RUN_NOT_FOUND',
    'STALE_RUN_STAGE',
    'PLAN_MISMATCH',
    'LEGACY_RUN',
    'LIFECYCLE_OPERATION_UNAVAILABLE',
    'UNSUPPORTED_RUN',
  ];
  const OTHERS = [
    ['STALE_RUN_REVISION', { success: false, reason: 'stale-run' }],
    ['EXECUTION_IN_PROGRESS', { success: false, reason: 'executionInProgress' }],
    ['EXECUTION_RECOVERY_REQUIRED', { success: false, reason: 'recoveryRequired' }],
    ['SESSION_SUPPLY_EMPTY', { success: false, reason: 'session-supply-empty' }],
    ['SESSION_SUPPLY_UNAVAILABLE', { success: false, reason: 'session-supply-unavailable' }],
  ];

  for (const code of LIFECYCLE) {
    it(`answers ${code} as lifecycle-refused, its message an own key`, async () => {
      assert.deepStrictEqual(await drive({ code }), {
        success: false,
        reason: 'lifecycle-refused',
        message: undefined,
      });
      assert.deepStrictEqual(await drive({ code, message: 'm' }), {
        success: false,
        reason: 'lifecycle-refused',
        message: 'm',
      });
    });
  }

  for (const [code, expected] of OTHERS) {
    it(`answers ${code} with no message key, even when the error has one`, async () => {
      assert.deepStrictEqual(await drive({ code }), expected);
      assert.deepStrictEqual(await drive({ code, message: 'm' }), expected);
    });
  }

  it('rethrows a code it does not know', async () => {
    await assert.rejects(drive({ code: 'UNKNOWN', message: 'boom' }), { code: 'UNKNOWN' });
  });
});

describe('the Session Supply refusals', () => {
  const gm = (fields = {}) =>
    readSupplyPolicy(
      {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [],
        actions: [],
        sessionSupply: { mode: 'gm', ...fields },
      },
      () => 3600
    );
  const timed = () =>
    readSupplyPolicy(
      {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [],
        actions: [],
        sessionSupply: { mode: 'time', start: 3, every: 8, unit: 'hours' },
      },
      () => 28_800
    );
  const unreadable = () =>
    readSupplyPolicy(
      { version: ITERATIVE_LIBRARY_VERSION, sessionSupply: { mode: 'time', every: 0 } },
      () => 0
    );
  const none = () =>
    readSupplyPolicy(
      { version: ITERATIVE_LIBRARY_VERSION, sessionSupply: { mode: 'none' } },
      () => 0
    );
  const flagActor = (entry) => ({
    getFlag: (_namespace, key) =>
      String(key).includes('sessionSupply') ? { forge: entry } : undefined,
  });
  const spend = { now: 500, systemId: 'forge' };

  it('refuses a spend as empty or unavailable with an empty detail', () => {
    assert.deepStrictEqual(spendPatch({ available: 0, accruedThrough: null }, gm(), 0, 'forge'), {
      ok: false,
      reason: 'session-supply-empty',
      detail: {},
    });
    assert.deepStrictEqual(spendPatch(undefined, unreadable(), 0, 'forge'), {
      ok: false,
      reason: 'session-supply-unavailable',
      detail: {},
    });
    assert.deepStrictEqual(spendPatch(undefined, gm(), 0, 'a.b'), {
      ok: false,
      reason: 'session-supply-unavailable',
      detail: {},
    });
  });

  it('refuses an adjustment that no mode grants or no delta names', () => {
    assert.deepStrictEqual(adjustPatch(undefined, timed(), 0, 'forge', 1), {
      ok: false,
      reason: 'session-grants-off',
      detail: {},
    });
    assert.deepStrictEqual(adjustPatch(undefined, gm(), 0, 'forge', 0), {
      ok: false,
      reason: 'session-grant-invalid',
      detail: {},
    });
    assert.deepStrictEqual(adjustPatch(undefined, unreadable(), 0, 'forge', 1), {
      ok: false,
      reason: 'session-supply-unavailable',
      detail: {},
    });
  });

  it('throws an empty session as SESSION_SUPPLY_EMPTY', () => {
    const patch = spendFlagPatch(() => gm(), spend);
    assert.throws(() => patch(flagActor({ available: 0, accruedThrough: null })), {
      code: 'SESSION_SUPPLY_EMPTY',
      message: /session-supply-empty$/,
    });
  });

  it('throws an unavailable session as SESSION_SUPPLY_UNAVAILABLE', () => {
    const patch = spendFlagPatch(() => unreadable(), spend);
    assert.throws(() => patch(flagActor(undefined)), {
      code: 'SESSION_SUPPLY_UNAVAILABLE',
      message: /session-supply-unavailable$/,
    });
  });

  it('writes nothing for no limit, and the entry for a spend', () => {
    assert.strictEqual(spendFlagPatch(() => none(), spend)(flagActor(undefined)), null);
    const written = spendFlagPatch(
      () => gm(),
      spend
    )(flagActor({ available: 2, accruedThrough: null }));
    assert.deepStrictEqual(written, { [SUPPLY_FLAG_PATH]: { available: 1, accruedThrough: 500 } });
  });

  it('answers each thrown spend refusal as its reason through the grant', async () => {
    const port = { executionGrants: { consume: async () => ({}) } };
    const empty = spendFlagPatch(() => gm(), spend);
    const unavailable = spendFlagPatch(() => unreadable(), spend);
    const emptyReply = await underConsumedGrant(port, {}, 'takeAction', async () =>
      empty(flagActor({ available: 0, accruedThrough: null }))
    );
    const unavailableReply = await underConsumedGrant(port, {}, 'takeAction', async () =>
      unavailable(flagActor(undefined))
    );
    assert.deepStrictEqual(emptyReply, { success: false, reason: 'session-supply-empty' });
    assert.deepStrictEqual(unavailableReply, {
      success: false,
      reason: 'session-supply-unavailable',
    });
  });
});

describe('the Action Material refusals', () => {
  const coal = { id: 'coal', quantity: 1, match: { type: 'component', componentId: 'coal' } };
  const iron = { id: 'iron', quantity: 1, match: { type: 'component', componentId: 'iron' } };
  const fuel = { id: 'fuel', options: [coal] };
  const work = (materials) => ({ id: 'work', materials });
  const covers = (held) => () => ({ covers: false, held });

  it('refuses a material no option of which is available', () => {
    const judge = { available: () => false, cover: covers(0) };
    assert.deepStrictEqual(chooseMaterialOptions(work([fuel]), [], judge), {
      ok: false,
      reason: 'material-unavailable',
      detail: { materialId: 'fuel' },
    });
    assert.deepStrictEqual(
      chooseMaterialOptions(work([fuel]), [{ materialId: 'fuel', optionId: 'coal' }], judge),
      {
        ok: false,
        reason: 'material-unavailable',
        detail: { materialId: 'fuel', optionId: 'coal' },
      }
    );
  });

  it('refuses a choice naming no material, or an option the material lacks', () => {
    const judge = { available: () => true, cover: covers(0) };
    assert.deepStrictEqual(
      chooseMaterialOptions(work([fuel]), [{ materialId: 'ghost', optionId: 'x' }], judge),
      {
        ok: false,
        reason: 'material-choice-invalid',
        detail: { materialId: 'ghost', optionId: 'x' },
      }
    );
    assert.deepStrictEqual(
      chooseMaterialOptions(work([fuel]), [{ materialId: 'fuel', optionId: 'zinc' }], judge),
      {
        ok: false,
        reason: 'material-choice-invalid',
        detail: { materialId: 'fuel', optionId: 'zinc' },
      }
    );
  });

  it('refuses a chosen option the sources cannot cover while another option can', () => {
    const judge = {
      available: () => true,
      cover: (_material, option) => ({ covers: option.id === 'iron', held: 0 }),
    };
    const material = { id: 'fuel', options: [coal, iron] };
    assert.deepStrictEqual(
      chooseMaterialOptions(work([material]), [{ materialId: 'fuel', optionId: 'coal' }], judge),
      {
        ok: false,
        reason: 'material-choice-invalid',
        detail: { materialId: 'fuel', optionId: 'coal' },
      }
    );
  });

  it('refuses a material nothing covers as short, with what each option holds', () => {
    const judge = { available: () => true, cover: covers(1) };
    assert.deepStrictEqual(chooseMaterialOptions(work([fuel]), [], judge), {
      ok: false,
      reason: 'material-short',
      detail: { materialId: 'fuel', held: [{ optionId: 'coal', held: 1 }] },
    });
  });

  /** The port `resolveAttemptMaterials` reads: no source covers, no currency is configured. */
  const materialsPort = () => ({
    materials: {
      currencySeams: () => ({}),
      select: () => ({
        missingGroups: [{ group: { id: 'fuel' }, have: 0 }],
        currencySpends: [],
      }),
    },
    recipes: { system: () => ({}) },
  });
  const resolveLeg = (materialChoices) =>
    resolveAttemptMaterials(materialsPort(), {
      action: work([fuel]),
      materialChoices,
      componentSourceActors: [],
      actor: {},
      recipe: {},
      prepared: { executionRecipe: {}, resolveComponent: () => null },
      tools: [],
    });

  it('wraps a short material as a reply with exactly success, reason and detail', async () => {
    assert.deepStrictEqual(await resolveLeg(undefined), {
      refusal: {
        success: false,
        reason: 'material-short',
        detail: { materialId: 'fuel', held: [{ optionId: 'coal', held: 0 }] },
      },
    });
  });

  it('wraps a choice refusal the same way', async () => {
    assert.deepStrictEqual(await resolveLeg([{ materialId: 'ghost', optionId: 'x' }]), {
      refusal: {
        success: false,
        reason: 'material-choice-invalid',
        detail: { materialId: 'ghost', optionId: 'x' },
      },
    });
  });
});

describe('the preflight refusals', () => {
  const library = stepTermsFixture();
  it('refuses with ok false, a reason and a detail', () => {
    const ended = stepState({ terminal: { kind: 'success', attempt: 1 } });
    assert.deepStrictEqual(
      preflightAttempt({ state: ended, action: attemptAction(), stepTerms: library, rollData: {} }),
      { ok: false, reason: 'step-ended', detail: {} }
    );
    const only = stepTermsFixture({
      step: { ...library.step, actions: { mode: 'only', actionIds: ['x'] } },
    });
    assert.deepStrictEqual(
      preflightAttempt({
        state: stepState(),
        action: attemptAction(),
        stepTerms: only,
        rollData: {},
      }),
      { ok: false, reason: 'action-not-allowed', detail: { actionId: 'work' } }
    );
  });

  it('keeps a given detail, an empty one by default, and a null one as null', () => {
    assert.deepStrictEqual(refuse('x', { a: 1 }), { ok: false, reason: 'x', detail: { a: 1 } });
    assert.deepStrictEqual(refuse('x'), { ok: false, reason: 'x', detail: {} });
    assert.deepStrictEqual(refuse('x', undefined), { ok: false, reason: 'x', detail: {} });
    assert.deepStrictEqual(refuse('x', null), { ok: false, reason: 'x', detail: null });
  });
});

describe('the inspection leg', () => {
  const inspect = (world, { run = structuredClone(world.run()), actionId = 'stoke' } = {}) =>
    inspectIterativeAttempt(world.port(world.engine), {
      actor: world.actor,
      componentSourceActors: [world.actor],
      run,
      actionId,
    });

  it('refuses a run with no iterative terms as unsupported-operation', async () => {
    const world = await worldOf();
    assert.deepStrictEqual(await inspect(world, { run: {} }), {
      refusal: { success: false, reason: 'unsupported-operation', detail: {} },
    });
  });

  it('refuses a missing step state as step-not-started with an empty detail', async () => {
    const world = await worldOf();
    const run = structuredClone(world.run());
    run.currentStepIndex = 5;
    assert.deepStrictEqual(await inspect(world, { run }), {
      refusal: { success: false, reason: 'step-not-started', detail: {} },
    });
  });

  it('refuses a newer step state as version-unsupported naming its version', async () => {
    const world = await worldOf();
    const run = structuredClone(world.run());
    run.steps[0].iterative.version = 99;
    assert.deepStrictEqual(await inspect(world, { run }), {
      refusal: { success: false, reason: 'version-unsupported', detail: { stateVersion: 99 } },
    });
  });

  it('refuses a step whose time has not elapsed as step-time-pending', async () => {
    const world = await worldOf();
    world.overridePort({ runs: { gateReady: () => () => false } });
    assert.deepStrictEqual(await inspect(world), {
      refusal: { success: false, reason: 'step-time-pending', detail: {} },
    });
  });

  it('refuses an unknown action as action-not-found naming it', async () => {
    const world = await worldOf();
    assert.deepStrictEqual(await inspect(world, { actionId: 'ghost' }), {
      refusal: { success: false, reason: 'action-not-found', detail: { actionId: 'ghost' } },
    });
  });

  it('refuses Tools that cannot be reconstructed as tools-unavailable', async () => {
    const world = await worldOf();
    world.overridePort({ runs: { reconstructStage: () => async () => ({ valid: false }) } });
    assert.deepStrictEqual(await inspect(world), {
      refusal: { success: false, reason: 'tools-unavailable', detail: {} },
    });
  });

  it('refuses a Crafting Session the supply cannot give', async () => {
    const empty = await worldOf();
    empty.system.iterative.sessionSupply = { mode: 'gm' };
    empty.setSupply({ available: 0, accruedThrough: null });
    assert.deepStrictEqual(await inspect(empty), {
      refusal: { success: false, reason: 'session-supply-empty', detail: {} },
    });
    const unavailable = await worldOf();
    unavailable.system.iterative.sessionSupply = { mode: 'time', every: 0 };
    assert.deepStrictEqual(await inspect(unavailable), {
      refusal: { success: false, reason: 'session-supply-unavailable', detail: {} },
    });
  });

  it('puts a preflight refusal ahead of the supply one', async () => {
    const world = await worldOf();
    world.system.iterative.sessionSupply = { mode: 'time', every: 0 };
    const run = structuredClone(world.run());
    run.steps[0].iterative.terminal = { kind: 'success', attempt: 1 };
    assert.deepStrictEqual(await inspect(world, { run }), {
      refusal: { success: false, reason: 'step-ended', detail: {} },
    });
  });
});

describe('the describe leg', () => {
  const describeLeg = (world, { actionId = 'stoke', expectedRevision } = {}) => {
    grantAs(world);
    return () =>
      describeIterativeAttemptCheck(world.port(world.engine), {
        actor: world.actor,
        componentSourceActors: [world.actor],
        runId: world.runId,
        actionId,
        preparationGrant: 'grant',
        requestId: 'describe-1',
        expectedRevision,
      });
  };
  const flat = async (describeCheck) => {
    const reply = await describePreparedJournalCheck({
      request: { payload: {}, requestId: 'describe-1', action: 'takeAction' },
      context: { actor: {}, operation: { describeCheck }, run: {}, sender: {} },
      helpers: { createExecutionGrant: () => 'grant', issuePrepareToken: () => 'token' },
      binding: {},
      now: () => 0,
    });
    return reply.response;
  };

  it('describes a stale run as blocked with its current revision under detail', async () => {
    const world = await worldOf();
    const revision = world.revision();
    const describeCheck = describeLeg(world, { expectedRevision: revision - 1 });
    assert.deepStrictEqual(await describeCheck(), {
      required: false,
      blocked: 'stale-run',
      detail: { currentRevision: revision },
    });
  });

  it('describes an inspection refusal with its detail nested one level down', async () => {
    const world = await worldOf();
    const describeCheck = describeLeg(world, { actionId: 'ghost' });
    assert.deepStrictEqual(await describeCheck(), {
      required: false,
      blocked: 'action-not-found',
      detail: { detail: { actionId: 'ghost' } },
    });
  });

  it('replies to a stale describe flat, with no detail key', async () => {
    const world = await worldOf();
    const revision = world.revision();
    const reply = await flat(describeLeg(world, { expectedRevision: revision - 1 }));
    assert.deepStrictEqual(reply, {
      success: false,
      reason: 'stale-run',
      currentRevision: revision,
    });
  });

  it('replies to an inspection refusal with its detail', async () => {
    const world = await worldOf();
    const reply = await flat(describeLeg(world, { actionId: 'ghost' }));
    assert.deepStrictEqual(reply, {
      success: false,
      reason: 'action-not-found',
      detail: { actionId: 'ghost' },
    });
  });

  it('replies to an empty inspection detail with an empty detail', async () => {
    const world = await worldOf();
    world.overridePort({ runs: { reconstructStage: () => async () => ({ valid: false }) } });
    const reply = await flat(describeLeg(world));
    assert.deepStrictEqual(reply, { success: false, reason: 'tools-unavailable', detail: {} });
  });
});

describe('the step start leg', () => {
  const twoStep = async () => {
    const world = await worldOf({ steps: 2 });
    const start = (run, extra = {}) =>
      prepareIterativeStepStart({
        run,
        stepIndex: 1,
        actor: world.actor,
        rollDie: world.die.rollDie,
        ...extra,
      });
    return { world, start };
  };

  it('answers a missing previous state as invalid-entry naming state', async () => {
    const { world, start } = await twoStep();
    const run = structuredClone(world.run());
    delete run.steps[0].iterative;
    assert.deepStrictEqual(start(run), {
      refusal: { success: false, reason: 'invalid-entry', detail: { kind: 'state' } },
    });
  });

  it('answers a newer previous state as version-unsupported with an empty detail', async () => {
    const { world, start } = await twoStep();
    const run = structuredClone(world.run());
    run.steps[0].iterative.version = 99;
    assert.deepStrictEqual(start(run), {
      refusal: { success: false, reason: 'version-unsupported', detail: {} },
    });
  });

  it('answers a run without iterative terms with nothing', async () => {
    const { start } = await twoStep();
    assert.strictEqual(start({}), null);
  });

  it('signs a contribution that evaluates negative, and refuses one that is not finite', async () => {
    const world = await worldOf();
    const contribute = (amount) => {
      world.editTerms((terms) => {
        terms.iterative.componentRules = [
          {
            componentId: 'ore',
            rules: [{ id: 'glow', counterId: 'heat', op: 'add', amount, per: 'unit' }],
          },
        ];
      });
      return prepareIterativeStepStart({
        run: world.run(),
        stepIndex: 0,
        actor: world.actor,
        rollDie: world.die.rollDie,
        consumed: [{ componentId: 'ore', units: 2, override: null }],
      });
    };
    const signed = contribute('1 - 3');
    assert.equal(signed.refusal, undefined, 'a negative amount is no fault');
    assert.deepStrictEqual(contribute('1e308'), {
      refusal: {
        success: false,
        reason: 'expression-invalid',
        detail: { entryId: 'glow', expressionReason: 'non-finite' },
      },
    });
  });

  it('refuses a start whose contribution is not finite through the start command', async () => {
    const library = forgeLibrary();
    library.componentRules = [
      {
        componentId: 'ore',
        rules: [{ id: 'glow', counterId: 'heat', op: 'add', amount: '1e308 * 10', per: 'unit' }],
      },
    ];
    const world = iterativeCommandWorld({ library });
    const reply = await world.start();
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'expression-invalid');
    assert.deepStrictEqual(reply.detail, { entryId: 'glow', expressionReason: 'non-finite' });
  });
});

describe('the rest leg', () => {
  const restWorld = async () => {
    const world = await worldOf({ steps: 1, rest: COOLING });
    assert.equal((await world.take('blast')).success, true);
    const goal = await world.take('stoke');
    assert.deepStrictEqual(goal.iterative.rest, { readyAt: COOLING_READY_AT });
    return world;
  };
  const settleLeg = (world, extra = {}) => {
    grantAs(world);
    return settleRestedStep(world.port(world.engine), takeRequest(world, extra));
  };

  it('refuses a rest that has not begun, or a run that is not active, as rest-not-pending', async () => {
    const world = await worldOf({ steps: 1, rest: COOLING });
    assert.deepStrictEqual(await settleLeg(world), { success: false, reason: 'rest-not-pending' });
    assert.deepStrictEqual(await settleLeg(world, { runId: 'gone' }), {
      success: false,
      reason: 'rest-not-pending',
    });
  });

  it('refuses a due rest on a run archived as completed as rest-not-pending', async () => {
    const world = await restWorld();
    const runs = world.actor._flags.fabricate['fabricate.craftingRuns'];
    runs.history.unshift({ ...runs.active[world.runId], status: 'succeeded' });
    delete runs.active[world.runId];
    world.setWorldTime(COOLING_READY_AT);
    assert.deepStrictEqual(world.historyRun().steps[0].iterative.rest, {
      readyAt: COOLING_READY_AT,
    });
    assert.deepStrictEqual(await settleLeg(world), { success: false, reason: 'rest-not-pending' });
  });

  it('refuses a rest before readyAt as rest-not-due naming readyAt', async () => {
    const world = await restWorld();
    world.setWorldTime(COOLING_READY_AT - 1);
    assert.deepStrictEqual(await settleLeg(world), {
      success: false,
      reason: 'rest-not-due',
      detail: { readyAt: COOLING_READY_AT },
    });
  });

  it('passes the claim’s refusal through while a journal is open', async () => {
    const world = await restWorld();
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
    assert.deepStrictEqual(await settleLeg(world), { success: false, reason: 'recoveryRequired' });
  });
});

describe('the rest scan', () => {
  const dueWorld = async () => {
    const world = await worldOf({ steps: 1, rest: COOLING });
    assert.equal((await world.take('blast')).success, true);
    assert.equal((await world.take('stoke')).success, true);
    world.setWorldTime(COOLING_READY_AT);
    return world;
  };
  const scanOnce = async (world, requestSettleRest) => {
    const scan = createIterativeRestScan({ isActiveGM: () => true, requestSettleRest });
    return scan({ actors: [world.actor], runManager: world.manager });
  };

  const THROWN = [
    [new Error('x'), 'x'],
    [{}, null],
    [null, null],
    // eslint-disable-next-line unicorn/error-message -- the empty message is the case
    [new Error(''), ''],
  ];
  for (const [error, message] of THROWN) {
    it(`answers a throw of ${String(error?.message ?? error)} as operation-failed with message ${JSON.stringify(message)}`, async () => {
      const world = await dueWorld();
      const [{ result }] = await scanOnce(world, thrower(error));
      assert.deepStrictEqual(result, { success: false, reason: 'operation-failed', message });
    });
  }

  it('requests a refusal again only when it is transient', async () => {
    const outcomes = [
      ['stale-run', 2],
      ['rest-not-due', 2],
      ['recovery-pending', 2],
      ['recoveryRequired', 1],
      ['operation-failed', 1],
    ];
    for (const [reason, requests] of outcomes) {
      const world = await dueWorld();
      let count = 0;
      const refuse = async () => {
        count += 1;
        return { success: false, reason };
      };
      const scan = createIterativeRestScan({ isActiveGM: () => true, requestSettleRest: refuse });
      await scan({ actors: [world.actor], runManager: world.manager });
      await scan({ actors: [world.actor], runManager: world.manager });
      assert.equal(count, requests, reason);
    }
  });
});

describe('the journal operation leg', () => {
  const operations = ({ engine = {}, resolveSourceActors = async () => [{}] } = {}) =>
    withIterativeOperations(
      { authorize: () => 'authorized' },
      { fabricate: { craftingEngine: engine, craftingRunManager: {} }, resolveSourceActors }
    );
  const command = { actor: { id: 'a' }, run: { id: 'run-1' }, payload: {}, expectedRevision: 1 };

  it('lets only a GM sender settle a rest', () => {
    const ops = operations();
    assert.deepStrictEqual(
      ops.authorize({ request: { action: 'settleRest' }, sender: { isGM: false } }),
      { success: false, reason: 'gm-required' }
    );
    assert.strictEqual(
      ops.authorize({ request: { action: 'settleRest' }, sender: { isGM: true } }),
      true
    );
    assert.strictEqual(
      ops.authorize({ request: { action: 'takeAction' }, sender: { isGM: false } }),
      'authorized'
    );
  });

  it('refuses a run whose source actors cannot resolve as source-actor-not-found', async () => {
    const ops = operations({ resolveSourceActors: async () => null });
    const expected = { success: false, reason: 'source-actor-not-found' };
    assert.deepStrictEqual(await ops.settleRest(command), expected);
    assert.deepStrictEqual(await ops.takeAction(command), expected);
  });

  it('refuses a take with no engine as unsupported-operation', async () => {
    const ops = operations({ engine: null });
    assert.deepStrictEqual(await ops.takeAction({ ...command, payload: { actionId: 'a' } }), {
      success: false,
      reason: 'unsupported-operation',
    });
  });

  it('refuses a replay while a journal is open as recoveryRequired', async () => {
    const run = {
      id: 'run-1',
      executionJournal: { status: 'planned' },
      steps: [{ iterative: { log: [{ requestId: 'attempt-1', attempt: 1 }] } }],
    };
    const ops = withIterativeOperations(
      {},
      {
        fabricate: { craftingRunManager: { invalidateCache() {}, getRun: () => run } },
        resolveSourceActors: async () => [],
      }
    );
    const reply = await ops.answerReplay({
      actor: { id: 'a' },
      sender: {},
      request: { action: 'takeAction', runId: 'run-1', payload: { attemptId: 'attempt-1' } },
    });
    assert.deepStrictEqual(reply, { success: false, reason: 'recoveryRequired' });
  });
});

describe('the settling leg', () => {
  it('answers a definite effect refusal as material-short carrying its message', async () => {
    const library = forgeLibrary();
    library.actions.find((entry) => entry.id === 'idle').materials = [
      {
        id: 'fuel',
        options: [{ id: 'coal', quantity: 1, match: { type: 'component', componentId: 'coal' } }],
      },
    ];
    const world = await worldOf({ library, stocks: { coal: 3 } });
    const coal = world.actor.items.find((item) => item.componentId === 'coal');
    world.vetoWrites(coal);
    grantAs(world, { operationId: 'direct-1' });
    const reply = await takeIterativeAttempt(
      world.port(world.engine),
      takeRequest(world, { materialChoices: undefined }),
      { settleJournalled: settleJournalledAttempt }
    );
    assert.equal(reply.success, false);
    assert.equal(reply.reason, 'material-short');
    assert.deepStrictEqual(
      Object.keys(reply).sort((a, b) => a.localeCompare(b)),
      ['detail', 'reason', 'success']
    );
    assert.deepStrictEqual(Object.keys(reply.detail), ['message', 'code']);
    assert.equal(reply.detail.code, 'HISTORY_EFFECT_REFUSED');
    assert.ok(reply.detail.message.includes(coal.name), 'the message names the vetoed item');
  });
});

describe('the craft gate', () => {
  it('refuses a start the readiness check blocks as iterative-not-ready', async () => {
    const world = iterativeCommandWorld();
    const system = { ...world.system, iterative: undefined };
    const { detail, ...refusal } = iterativeStartRefusal(system, world.recipe, world.actor);
    assert.deepStrictEqual(refusal, { success: false, reason: 'iterative-not-ready' });
    assert.deepStrictEqual(withMessage(detail), {
      code: 'iterativeUnknownCounter',
      message: 'string',
    });
  });

  it('refuses a character who fails a recipe prerequisite, naming the ids', async () => {
    const world = iterativeCommandWorld();
    const json = world.recipe.toJSON();
    json.iterative.prerequisiteIds = ['ranked'];
    const recipe = new world.recipe.constructor(json);
    world.system.characterPrerequisites = [
      { id: 'ranked', name: 'Ranked', path: 'rank', op: 'gte', value: 2 },
    ];
    const actor = { id: 'smith', getRollData: () => ({ rank: 1 }) };
    assert.deepStrictEqual(iterativeStartRefusal(world.system, recipe, actor), {
      success: false,
      reason: 'recipe-prerequisite-unmet',
      detail: { prerequisiteIds: ['ranked'] },
    });
  });
});

describe('the detail a refusal forwards', () => {
  it('forwards a start formula that cannot roll, naming its entry', async () => {
    const world = await worldOf();
    world.editTerms((terms) => {
      terms.recipe.iterative.counters[0].startFormula = '1d4';
    });
    const reply = prepareIterativeStepStart({
      run: world.run(),
      stepIndex: 0,
      actor: world.actor,
      rollDie: () => {
        throw new Error('no die');
      },
    });
    assert.deepStrictEqual(reply, {
      refusal: { success: false, reason: 'roll-unavailable', detail: { entryId: 'heat' } },
    });
  });

  it('forwards a preflight refusal that follows the supply check', async () => {
    const world = await worldOf();
    const run = structuredClone(world.run());
    run.steps[0].iterative.counters.find((row) => row.counterId === 'fuel').value = 2;
    const reply = await inspectIterativeAttempt(world.port(world.engine), {
      actor: world.actor,
      componentSourceActors: [world.actor],
      run,
      actionId: 'heave',
    });
    assert.deepStrictEqual(reply, {
      refusal: {
        success: false,
        reason: 'cost-unaffordable',
        detail: { entryId: 'lift', counterId: 'fuel', amount: 5, value: 2 },
      },
    });
  });

  it('forwards a currency short the spender reports although the coins read affordable', async () => {
    const library = forgeLibrary();
    library.actions.find((entry) => entry.id === 'idle').materials = [
      {
        id: 'fee',
        options: [
          { id: 'silver', quantity: 1, match: { type: 'currency', unit: 'sp', amount: 2 } },
        ],
      },
    ];
    const world = await worldOf({ library, currency: true });
    world.engine.actorPropertyCoinSpender.check = () => ({ valid: false, message: 'Vetoed.' });
    const reply = await inspectIterativeAttempt(world.port(world.engine), {
      actor: world.actor,
      componentSourceActors: [world.actor],
      run: structuredClone(world.run()),
      actionId: 'idle',
    });
    assert.deepStrictEqual(reply, {
      refusal: {
        success: false,
        reason: 'material-short',
        detail: { materialId: 'fee', held: [{ optionId: 'silver', held: 2 }] },
      },
    });
  });
});
