/**
 * Companion recovery across browsers over one hooked world: two tabs of the same elected GM, an
 * election handoff while a write is out, and the answers a browser that lost keeps to itself.
 * Every ledger and page event wakes each browser's check, as hooks.js wires it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  COMPANION_OPERATION_SOCKET_KIND,
  createCompanionOperationAuthority,
} from '../src/systems/companionOperationAuthority.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import {
  createCompanionOperationRecord,
  observeCompanionOperationRecord,
} from '../src/systems/companionOperationRecord.js';
import { createCompanionOperationStore } from '../src/systems/companionOperationStore.js';
import { JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS as LIVE } from '../src/systems/journalRunAuthority.js';

import { evidenceOf } from './helpers/companionEffectEvidence.js';
import {
  CLAIM,
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';
import { withSynchronousHooks } from './helpers/replicatedJournalAuthority.js';

const SYSTEM = Object.freeze({ id: 'sys-1', name: 'Test System' });
const award = (systemId = SYSTEM.id, componentId = 'iron') => [
  'e0',
  'componentAward',
  { systemId, recipients: [{ actorId: 'hero', awards: [{ componentId, quantity: 2 }] }] },
];
const ids = (prefix, count) => Array.from({ length: count }, (_, n) => `${prefix}${10 + n}`);

/**
 * Browsers of `userIds` over one world; `settle()` waits until no check is left running. A runaway
 * loses the election after 400 checks, so it ends and fails its test's count instead of hanging.
 */
function tabsWorld(userIds) {
  const world = rewardWorld();
  const hero = makeWorldActor('hero');
  const executor = createCompanionOperationEffectExecutor({
    resolveActor: (id) => (id === hero.id ? hero : null),
    resolveSystem: (id) => {
      if (id !== SYSTEM.id) throw new Error('system manager unavailable');
      return SYSTEM;
    },
    resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
    findComponentItems: async (actor, { name }) => actor.items.filter((item) => item.name === name),
    resolveSourceItem: async () => null,
    clock: world.clock,
  });
  const tabs = userIds.map((userId) => world.realm(userId, { executor }));
  const triggered = [];
  const fixture = { world, hero, tabs, triggered, armed: false };
  withSynchronousHooks(world, () => {
    if (triggered.length > 400) world.elect(null);
    if (fixture.armed) triggered.push(...tabs.map((tab) => tab.companion.recover()));
  });
  fixture.settle = async () => {
    for (let seen = -1, rounds = 0; seen !== triggered.length; rounds += 1) {
      assert.ok(rounds < 50, 'the checks settle');
      seen = triggered.length;
      await Promise.all(triggered);
    }
  };
  return fixture;
}

async function accept(world, operationId, effects = [award()]) {
  const answer = await world.store().accept({ operationId, plan: rewardPlan(effects) });
  assert.equal(answer.status, 'accepted');
}

/** A resumed award whose plan throws on every attempt, so it never makes progress. */
function storeStuck(world, operationId) {
  const plan = rewardPlan([award('gone')]);
  const effectStates = [
    { effectId: 'e0', phase: 'applying', evidence: evidenceOf(['pending']), waiver: null },
  ];
  const initial = createCompanionOperationRecord({ operationId, plan }, 400);
  const record = { ...initial, state: 'pending', revision: 1, updatedAt: 450, effectStates };
  const flags = {
    fabricate: { companionOperationRecord: observeCompanionOperationRecord(record) },
  };
  world.pages.set(operationId, { id: operationId, _id: operationId, flags });
}

/** Retain a claim through `tab`'s run whose handler returned `recoveryRequired`. */
async function retain(world, tab, requestId = 'retained') {
  const request = { requestId, operationId: OPERATION_ID, senderId: 'gm', sessionId: 's' };
  await tab.authority.run(request, async () => ({ status: 'stopped', recoveryRequired: true }));
  return world.pages.get(CLAIM).flags.fabricate.journalRunClaimId;
}

const statuses = (world) => Object.values(world.ledger.state.requests).map(({ status }) => status);

describe('companion recovery across browsers', () => {
  it('settles each record once with two tabs of one GM, attempting a stuck record once per tab', async () => {
    const fixture = tabsWorld(['gm', 'gm']);
    const { world, hero, tabs, triggered } = fixture;
    const [first, second] = tabs;
    await retain(world, first);
    await first.companion.recover();
    await second.companion.recover();
    assert.equal(world.ledger.state.reconciliations.length, 1, 'a sequential release logs once');
    const accepted = ids('TabsOperation0', 3);
    for (const operationId of accepted) {
      await accept(world, operationId, [award(SYSTEM.id, operationId)]);
    }
    storeStuck(world, 'StuckOperation01');
    fixture.armed = true;
    await Promise.all(tabs.map((tab) => tab.companion.recover()));
    await fixture.settle();

    assert.deepEqual(
      accepted.map((id) => world.record(id).state),
      ['completed', 'completed', 'completed']
    );
    assert.equal(hero.createCalls.length, 3, 'one world write for each record');
    const stuckRuns = Object.values(world.ledger.state.requests).filter(
      ({ operationId }) => operationId === 'StuckOperation01'
    );
    assert.ok(stuckRuns.length <= 2, 'at most one attempt of the stuck record per tab');
    assert.ok(triggered.length < 200, 'the checks end');
    assert.equal(world.pages.has(CLAIM), false);
    assert.equal(new Set(statuses(world)).has('processing'), false);
    assert.equal(world.ledger.state.reconciliations.length, 1);
  });

  it('hands off: the new GM waits while the old one writes, then releases and settles', async () => {
    const fixture = tabsWorld(['gm', 'gm2']);
    const { world, hero, tabs } = fixture;
    const [old, next] = tabs;
    let reached;
    let resume;
    const atWrite = new Promise((resolve) => (reached = resolve));
    const paused = new Promise((resolve) => (resume = resolve));
    world.hooks.beforeUpdate = async () => {
      world.hooks.beforeUpdate = null;
      reached();
      await paused;
    };
    fixture.armed = true;
    const plan = rewardPlan([award()]);
    const submitted = old.companion.submit({ operationId: OPERATION_ID, plan });
    await atWrite;
    world.elect('gm2');
    const before = structuredClone(world.ledger.state);

    const waiting = await next.companion.recover();
    assert.deepEqual([waiting.status, waiting.reason], ['blocked', 'claim-held']);
    assert.deepEqual(world.ledger.state, before, 'the new GM writes nothing meanwhile');
    resume();
    await submitted;
    await fixture.settle();

    const entries = world.ledger.state.reconciliations;
    assert.deepEqual(
      entries.map(({ origin }) => origin),
      ['companionRecovery']
    );
    assert.equal(world.record().state, 'reviewRequired');
    const pages = [...world.pages.keys()];
    assert.deepEqual([pages, hero.createCalls.length], [[OPERATION_ID], 0]);
  });

  it('keeps an answer about the incoming request to itself, and answers anything else', async () => {
    const { world, tabs } = tabsWorld(['gm']);
    const [tab] = tabs;
    const request = (requestId) => ({
      kind: COMPANION_OPERATION_SOCKET_KIND.REQUEST,
      operationId: OPERATION_ID,
      plan: rewardPlan([award()]),
      requestId,
      sessionId: 'peer',
    });
    const prior = { kind: 'command', operationId: OPERATION_ID, senderId: 'gm', sessionId: 'peer' };
    const response = { success: false, reason: 'request-not-replayable' };
    const requests = { released: { ...prior, status: 'reconciled', response } };
    world.ledger.state = { ...world.ledger.state, requests };
    assert.equal(await tab.companion.handleSocketMessage(request('released'), 'gm'), null);

    const users = new Map([['gm', { id: 'gm', isGM: true }]]);
    const retainedFor = createCompanionOperationAuthority({
      authority: {
        run: async () => ({ success: false, reason: 'recovery-required' }),
        availability: () => ({ available: false, retained: { requestId: 'retained' } }),
      },
      createStore: createCompanionOperationStore,
      currentUser: () => users.get('gm'),
      activeGM: () => users.get('gm'),
      getUser: (id) => users.get(id) ?? null,
      emit: () => {},
      randomId: () => 'session',
      clock: () => 1,
    });
    assert.equal(await retainedFor.handleSocketMessage(request('retained'), 'gm'), null);
    const other = await retainedFor.handleSocketMessage(request('other'), 'gm');
    assert.equal(other?.response?.reason, 'recovery-required');
  });

  it('runs a duplicate request whose reconciled record was pruned as an equal resubmission', async () => {
    const { world, hero, tabs } = tabsWorld(['gm']);
    const [tab] = tabs;
    const plan = rewardPlan([award()]);
    await tab.companion.submit({ operationId: OPERATION_ID, plan });
    const record = world.record();
    world.ledger.state = { ...world.ledger.state, requests: {} };

    const payload = { operationId: OPERATION_ID, plan, requestId: 'pruned', sessionId: 'peer' };
    const answer = await tab.companion.handleSubmission(payload, 'gm');
    assert.deepEqual([answer.status, answer.continued], ['duplicate', false]);
    assert.deepEqual([world.record(), hero.createCalls.length], [record, 1]);
  });

  it('never lets another tab of the issuing GM release its claim inside the live window', async (t) => {
    const { world, tabs } = tabsWorld(['gm', 'gm']);
    const [first, second] = tabs;
    const claimId = await retain(world, first);
    const before = structuredClone(world.ledger.state);
    const deletes = t.mock.method(world.pages, 'delete');

    const waiting = await second.companion.recover();
    assert.deepEqual(
      [waiting.status, waiting.reason, waiting.released],
      ['blocked', 'claim-held', []]
    );
    assert.deepEqual(
      [world.ledger.state, deletes.mock.callCount()],
      [before, 0],
      'X1 and X2 need this'
    );
    const own = await first.companion.recover();
    assert.deepEqual([own.released, world.pages.has(CLAIM)], [[claimId], false]);
  });

  it('after a reload, waits out the live window, then its own wake-up releases and runs the waiting work', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { world, tabs } = tabsWorld(['gm', 'gm']);
    const [before, reloaded] = tabs;
    await accept(world, 'WaitingOperati01');
    const claimId = await retain(world, before);
    const early = await reloaded.companion.recover();
    assert.deepEqual(
      [early.reason, world.record('WaitingOperati01').state],
      ['claim-held', 'accepted']
    );

    world.passTime(LIVE + 1);
    t.mock.timers.tick(LIVE + 1);
    const woken = await reloaded.companion.recover();
    assert.equal(woken.status, 'deferred', 'the wake-up was already checking');
    assert.equal(world.ledger.state.reconciliations.at(-1).claimId, claimId);
    assert.deepEqual(
      [world.pages.has(CLAIM), world.record('WaitingOperati01').state],
      [false, 'completed']
    );
  });

  const clearers = [
    [
      'the election is lost',
      async (world, tab) => {
        world.elect('gm2');
        await tab.companion.recover();
        world.elect('gm');
      },
    ],
    [
      'the claim is gone',
      async (_world, tab, claimId) => {
        await tab.authority.reconcile({ claimId, disposition: 'reconciled' });
        await tab.companion.recover();
      },
    ],
  ];
  for (const [label, clear] of clearers) {
    it(`drops the wake-up once ${label}`, async (t) => {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      const { world, tabs } = tabsWorld(['gm', 'gm']);
      const [before, reloaded] = tabs;
      const claimId = await retain(world, before);
      assert.equal((await reloaded.companion.recover()).reason, 'claim-held');
      await clear(world, reloaded, claimId);
      world.passTime(LIVE + 1);
      t.mock.timers.tick(LIVE + 1);
      assert.notEqual((await reloaded.companion.recover()).status, 'deferred');
    });
  }
});
