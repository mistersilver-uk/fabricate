/**
 * The published operation members, booted as production boots (bind at `init`, compose at
 * `ready`) and called through `game.fabricate` against the lab world's run ledger.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COMPANION_OPERATION_TIMEOUT_MS } from '../src/systems/companionOperationAuthority.js';
import { createCompanionOperationRecord } from '../src/systems/companionOperationRecord.js';

import { ASSISTANT_GM, asLabUser } from './helpers/bootContractProbes.js';
import { applyDocumentUpdate, rewardPlan } from './helpers/companionRewardWorld.js';
import { withFabricateLifecycleReplay } from './helpers/extension-composition-harness.js';

const LEDGER_ID = 'lab-run-authority';
const PLAYER = Object.freeze({ id: 'user-lab-player', isGM: false, active: true });
const RECIPE = 'hb-r-healing';
const ORE = 'sm-iron-ore';
const REQUEST_KIND = 'fabricate.companionOperation.request';
const SLOW = { timeout: 300_000 };

const grant = (effectId, actorId) => [
  effectId,
  'recipeKnowledgeGrant',
  { grantedBy: 'Quest', recipients: [{ actorId, recipeIds: [RECIPE] }] },
];

const award = (effectId, actorId) => [
  effectId,
  'componentAward',
  {
    systemId: 'lab-smithing',
    recipients: [{ actorId, awards: [{ componentId: ORE, quantity: 2 }] }],
  },
];

/** The actor's ore count; its items gain the `_source` a core item has, where an award proves its write. */
function oreOf(actorId) {
  const actor = globalThis.game.actors.get(actorId);
  for (const item of actor.items) {
    Object.defineProperty(item, '_source', { get: () => item, configurable: true });
  }
  return () => actor.items.find((item) => item.name === 'Iron Ore').system.quantity;
}

/** Count the learned-recipe writes `actorId` receives. */
function writesTo(actorId) {
  const actor = globalThis.game.actors.get(actorId);
  const counter = { count: 0 };
  for (const method of ['setFlag', 'update']) {
    const real = actor[method].bind(actor);
    actor[method] = (...args) => {
      counter.count += 1;
      return real(...args);
    };
  }
  return counter;
}

/** Record every ledger page created, page write and authoritative read, and each relayed request. */
function instrument(ledger) {
  const io = { created: [], writes: 0, reads: 0, sent: [] };
  const create = ledger.createEmbeddedDocuments;
  ledger.createEmbeddedDocuments = (type, sources, options) => {
    io.created.push(...sources.map(({ _id }) => _id));
    return create(type, sources, options);
  };
  ledger.updateEmbeddedDocuments = async (_type, updates) => {
    io.writes += 1;
    return updates.map((update) => {
      const page = ledger.pages.get(update._id);
      applyDocumentUpdate(page, update);
      return page;
    });
  };
  globalThis.CONFIG.DatabaseBackend = {
    get: async () => {
      io.reads += 1;
      return [ledger];
    },
  };
  const { socket } = globalThis.game;
  const emit = socket.emit.bind(socket);
  socket.emit = (channel, payload, options) => {
    if (payload?.kind === REQUEST_KIND) io.sent.push(payload);
    return emit(channel, payload, options);
  };
  return io;
}

/** Boot, then run `work` with `game.fabricate`, the instrumented ledger and its counters. */
function booted(work) {
  return withFabricateLifecycleReplay(async ({ init, ready }) => {
    await init();
    const ledger = globalThis.game.journal.get(LEDGER_ID);
    const io = instrument(ledger);
    await ready();
    const { fabricate } = globalThis.game;
    const recordOf = (id) => ledger.pages.get(id)?.flags?.fabricate?.companionOperationRecord;
    await work({ fabricate, ledger, io, recordOf });
  });
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test(
  'a grant and an award land once, the first plan wins, and the read touches nothing',
  SLOW,
  () =>
    booted(async ({ fabricate, io, recordOf }) => {
      const operationId = 'ApiFirstWins0001';
      const plan = rewardPlan([
        grant('learn', 'lab-actor-brenna'),
        award('ore', 'lab-actor-brenna'),
      ]);
      const ore = oreOf('lab-actor-brenna');
      const before = ore();
      const writes = writesTo('lab-actor-brenna');
      const accepted = await fabricate.submitCompanionOperation({ operationId, plan });
      assert.deepEqual(
        [accepted.outcome, accepted.success, accepted.reason, accepted.operation.state],
        ['operationAccepted', true, null, 'completed']
      );
      assert.deepEqual([writes.count, ore()], [1, before + 2]);
      const stored = JSON.stringify(recordOf(operationId).plan);

      const pageWrites = io.writes;
      const again = await fabricate.submitCompanionOperation({ operationId, plan });
      assert.equal(again.outcome, 'operationDuplicate');
      assert.equal(io.writes, pageWrites, 'an equal resubmission writes nothing');
      const other = rewardPlan([grant('learn', 'lab-actor-idrin')]);
      const conflict = await fabricate.submitCompanionOperation({ operationId, plan: other });
      assert.deepEqual([conflict.outcome, conflict.success], ['operationConflict', false]);
      assert.equal(conflict.operation.operationId, operationId);
      assert.equal(JSON.stringify(recordOf(operationId).plan), stored);
      assert.equal(writes.count, 1, 'the grant landed once');
      assert.equal(ore(), before + 2, 'the award landed once');

      const counts = JSON.stringify(io);
      const read = await fabricate.readCompanionOperation({ operationId });
      assert.deepEqual([read.outcome, read.operation.state], ['read', 'completed']);
      assert.equal(JSON.stringify(io), counts, 'the read creates, reads, writes and sends nothing');
      const missing = await fabricate.readCompanionOperation({ operationId: 'ApiNeverSent0001' });
      assert.equal(missing.outcome, 'operationNotFound');
    })
);

test('a read of work a recovery pass would run starts no pass', SLOW, () =>
  booted(async ({ fabricate, ledger, io, recordOf }) => {
    const operationId = 'ApiReadNoPass001';
    const plan = rewardPlan([grant('learn', 'lab-actor-brenna')]);
    const record = createCompanionOperationRecord({ operationId, plan }, Date.now());
    const flags = { fabricate: { companionOperationRecord: record } };
    await ledger.createEmbeddedDocuments('JournalEntryPage', [{ _id: operationId, flags }], {
      keepId: true,
    });
    const counts = JSON.stringify(io);
    const read = await fabricate.readCompanionOperation({ operationId });
    await settle();
    assert.deepEqual([read.outcome, read.operation.state], ['read', 'accepted']);
    assert.equal(JSON.stringify(io), counts);
    await fabricate.companionOperations.recover();
    assert.equal(recordOf(operationId).state, 'completed', 'the work was there to run');
  })
);

test('the gates answer in order, and bad input is refused before any read', SLOW, () =>
  booted(async ({ fabricate, io }) => {
    const operationId = 'ApiGatedInput001';
    const plan = rewardPlan([grant('learn', 'lab-actor-brenna')]);
    const counts = JSON.stringify(io);
    const reason = async (input, member = 'submitCompanionOperation') =>
      (await fabricate[member](input)).reason;
    assert.equal(await reason({ operationId, plan, callSite: 'gmAction' }), 'unknown-key');
    assert.equal(await reason({ operationId, plan, command: 'retry' }), 'unknown-key');
    const named = await fabricate.retryCompanionOperation({ operationId, command: 'waive' });
    assert.deepEqual([named.reason, named.messageData], ['unknown-key', { key: 'command' }]);
    const attest = await fabricate.attestCompanionOperation({ operationId, callSite: 'gmAction' });
    assert.deepEqual([attest.reason, attest.messageData], ['unknown-key', { key: 'callSite' }]);
    const deep = rewardPlan([
      ['learn', 'recipeKnowledgeGrant', JSON.parse(`${'{"a":'.repeat(17)}1${'}'.repeat(17)}`)],
    ]);
    assert.equal(await reason({ operationId, plan: deep }), 'payload-too-deep');
    const decided = rewardPlan([grant('learn', 'lab-actor-brenna')], ['check']);
    assert.equal(await reason({ operationId, plan: decided }), 'decisions-unsupported');
    for (const key of ['Actor.x', '-=gone', '==whole', '']) {
      const unstorable = rewardPlan([['learn', 'recipeKnowledgeGrant', { [key]: 1 }]]);
      assert.equal(await reason({ operationId, plan: unstorable }), 'unstorable-key', key);
      const relayed = () => reason({ operationId, plan: unstorable });
      assert.equal(
        await asLabUser(ASSISTANT_GM, relayed),
        'unstorable-key',
        'and is never relayed'
      );
    }
    assert.equal(JSON.stringify(io), counts, 'no refusal created, read, wrote or sent anything');

    const player = await asLabUser(PLAYER, () => fabricate.submitCompanionOperation({}));
    assert.equal(player.outcome, 'gmOnly');
    fabricate.ready = false;
    try {
      const early = await asLabUser(PLAYER, () => fabricate.readCompanionOperation({}));
      assert.equal(early.outcome, 'gmOnly', 'a player is refused before readiness is checked');
      const gm = await fabricate.waiveCompanionOperation({ operationId, bogus: true });
      assert.equal(gm.outcome, 'notReady', 'readiness is checked before the input');
    } finally {
      fabricate.ready = true;
    }
    const { companionOperations } = fabricate;
    fabricate.companionOperations = { read: () => assert.fail('a service that throws') };
    const thrown = await fabricate.readCompanionOperation({ operationId });
    fabricate.companionOperations = companionOperations;
    assert.deepEqual(
      [thrown.outcome, thrown.reason],
      ['operationUnavailable', 'authority-unavailable']
    );
  })
);

test('a lost answer is unknown, and a resend under the same id is a duplicate', SLOW, (t) =>
  booted(async ({ fabricate, ledger, io }) => {
    const { users } = globalThis.game;
    const known = users.get.bind(users);
    t.mock.method(users, 'get', (id) => (id === ASSISTANT_GM.id ? ASSISTANT_GM : known(id)));
    const relayed = async (member, input) => {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      const { game } = globalThis;
      const gm = game.user;
      game.user = ASSISTANT_GM;
      const answer = fabricate[member](input);
      game.user = gm;
      await settle();
      // The elected GM runs it, but its reply never arrives.
      await fabricate.companionOperations.handleSocketMessage(io.sent.at(-1), ASSISTANT_GM.id);
      t.mock.timers.tick(COMPANION_OPERATION_TIMEOUT_MS);
      t.mock.timers.reset();
      return answer;
    };
    const decided = rewardPlan([grant('learn', 'lab-actor-brenna')], ['check']);
    const envelope = { requestId: 'ApiRelayRequest1', sessionId: 'ApiRelaySession1' };
    const submission = { ...envelope, operationId: 'ApiRelayDecided1', plan: decided };
    const direct = await fabricate.companionOperations.handleSubmission(
      submission,
      ASSISTANT_GM.id
    );
    assert.deepEqual([direct.status, direct.reason], ['invalidInput', 'decisions-unsupported']);
    assert.equal(ledger.pages.has('ApiRelayDecided1'), false, 'a relayed decision is refused too');
    const plan = rewardPlan([grant('learn', 'lab-actor-brenna')]);
    const unknown = await relayed('submitCompanionOperation', {
      operationId: 'ApiLostAnswer001',
      plan,
    });
    assert.deepEqual([unknown.outcome, unknown.reason], ['outcomeUnknown', 'timeout']);
    const resent = await fabricate.submitCompanionOperation({
      operationId: 'ApiLostAnswer001',
      plan,
    });
    assert.equal(resent.outcome, 'operationDuplicate');

    const failing = await fabricate.submitCompanionOperation({
      operationId: 'ApiLostCommand01',
      plan: rewardPlan([grant('lost', 'lab-actor-gone')]),
    });
    assert.equal(failing.operation.state, 'failed');
    const command = {
      operationId: 'ApiLostCommand01',
      commandId: 'ApiWaiveCommand1',
      expectedRevision: failing.operation.revision,
      effectIds: ['lost'],
      reason: 'the actor left',
    };
    assert.equal((await relayed('waiveCompanionOperation', command)).outcome, 'outcomeUnknown');
    const again = await fabricate.waiveCompanionOperation(command);
    assert.deepEqual(
      [again.outcome, again.operation.state],
      ['commandDuplicate', 'completedWithOmissions']
    );
    assert.equal(again.operation.audit.at(-1).userId, ASSISTANT_GM.id, 'the relayer is audited');

    const { companionOperations } = fabricate;
    fabricate.companionOperations = {
      ...companionOperations,
      submit: async (fields) => {
        await companionOperations.submit(fields);
        throw new Error('the answer was lost');
      },
    };
    const late = { operationId: 'ApiThrownLate001', plan };
    const thrown = await fabricate.submitCompanionOperation(late);
    fabricate.companionOperations = companionOperations;
    assert.deepEqual(
      [thrown.outcome, thrown.reason],
      ['operationUnavailable', 'authority-unavailable']
    );
    assert.equal((await fabricate.submitCompanionOperation(late)).outcome, 'operationDuplicate');
    const pages = io.created.filter((id) => id === 'ApiThrownLate001');
    assert.equal(pages.length, 1, 'the resend made no second page');
    assert.ok(ledger.pages.has('ApiThrownLate001'));
  })
);

test(
  'a retry reruns only the failed effect; each command names itself and says why it is refused',
  SLOW,
  () =>
    booted(async ({ fabricate }) => {
      const operationId = 'ApiCommandsRun01';
      const plan = rewardPlan([
        award('first', 'lab-actor-brenna'),
        grant('later', 'lab-actor-vosk'),
      ]);
      const ore = oreOf('lab-actor-brenna');
      const before = ore();
      const { actors } = globalThis.game;
      const get = actors.get;
      actors.get = (id) => (id === 'lab-actor-vosk' ? undefined : get.call(actors, id));
      let failed;
      try {
        failed = await fabricate.submitCompanionOperation({ operationId, plan });
      } finally {
        actors.get = get;
      }
      assert.deepEqual([failed.outcome, failed.operation.state], ['operationAccepted', 'failed']);
      const base = { operationId, expectedRevision: failed.operation.revision };

      const stale = await fabricate.retryCompanionOperation({
        ...base,
        commandId: 'ApiStaleRetry001',
        expectedRevision: base.expectedRevision + 1,
        effectId: 'later',
      });
      assert.deepEqual([stale.outcome, stale.operation.state], ['staleRevision', 'failed']);
      const refused = await fabricate.attestCompanionOperation({
        ...base,
        commandId: 'ApiAttestRefuse1',
        effectId: 'first',
        subwriteId: failed.operation.effects[0].subwrites[0].subwriteId,
        attested: 'applied',
        reason: 'checked the sheet',
      });
      assert.deepEqual([refused.outcome, refused.reason], ['commandRefused', 'not-uncertain']);
      const later = writesTo('lab-actor-vosk');
      const retried = await fabricate.retryCompanionOperation({
        ...base,
        commandId: 'ApiRetryLater001',
        effectId: 'later',
      });
      assert.deepEqual(
        [retried.outcome, retried.operation.state],
        ['commandRecorded', 'completed']
      );
      assert.equal(retried.operation.audit.at(-1).command, 'retry');
      assert.deepEqual(
        [ore(), later.count],
        [before + 2, 1],
        'the applied award did not run again'
      );
    })
);

test('a thrown credit macro replays once on a resubmission, and the view lists it', SLOW, (t) =>
  booted(async ({ fabricate }) => {
    const MACRO = 'Macro.api-credit';
    const { fromUuid } = globalThis;
    const runs = [];
    // The macro body is source text, so it reaches the count through a global it can name.
    Object.defineProperty(globalThis, 'apiCreditRuns', { value: runs, configurable: true });
    const command = 'globalThis.apiCreditRuns.push(1); throw new Error("the macro failed");';
    t.mock.method(globalThis, 'fromUuid', async (uuid) =>
      uuid === MACRO ? { uuid, type: 'script', name: 'Credit', command } : fromUuid(uuid)
    );
    const store = fabricate.currencyConfigStore;
    const get = store.get.bind(store);
    const macros = { canAfford: MACRO, increment: MACRO, decrement: MACRO, balance: MACRO };
    store.get = () => ({ ...get(), spendStrategy: 'macro', macros });
    try {
      const operationId = 'ApiMacroReplay01';
      const credit = { unitId: 'cp', recipients: [{ actorId: 'lab-actor-brenna', amount: 3 }] };
      const plan = rewardPlan([['coin', 'currencyCredit', credit]]);
      const thrown = await fabricate.submitCompanionOperation({ operationId, plan });
      assert.deepEqual(
        [thrown.outcome, thrown.operation.state, runs.length],
        ['operationAccepted', 'reviewRequired', 1]
      );
      const replayed = await fabricate.submitCompanionOperation({ operationId, plan });
      assert.deepEqual(
        [replayed.outcome, replayed.operation.state, runs.length],
        ['operationDuplicate', 'reviewRequired', 2]
      );
      assert.deepEqual(replayed.operation.replayed, [
        { effectId: 'coin', subwriteId: replayed.operation.effects[0].subwrites[0].subwriteId },
      ]);
      await fabricate.submitCompanionOperation({ operationId, plan });
      assert.equal(runs.length, 2, 'the macro replays once, never on every resubmission');
    } finally {
      store.get = get;
      delete globalThis.apiCreditRuns;
    }
  })
);

test('an award, a credit and a take run with no legacy writer and no notice', SLOW, () =>
  booted(async ({ fabricate }) => {
    const notices = [];
    const legacy = () => assert.fail('an effect called a legacy writer');
    Object.assign(fabricate, {
      _deprecationNotice: (...args) => {
        notices.push(args);
      },
      awardComponents: legacy,
      creditCurrency: legacy,
      consumePooledHoldings: legacy,
    });
    const actorId = 'lab-actor-brenna';
    const take = { type: 'component', systemId: 'lab-smithing', componentId: ORE, quantity: 1 };
    const plan = rewardPlan([
      award('ore', actorId),
      ['coin', 'currencyCredit', { unitId: 'cp', recipients: [{ actorId, amount: 3 }] }],
      ['cost', 'pooledHoldingsConsume', { payerActorIds: [actorId], costs: [take] }],
    ]);
    oreOf(actorId);
    const operationId = 'ApiNoLegacy00001';
    const answer = await fabricate.submitCompanionOperation({ operationId, plan });
    assert.equal(answer.outcome, 'operationAccepted', answer.reason);
    const { effects, state } = answer.operation;
    assert.deepEqual(
      effects.map(({ phase }) => phase),
      ['applied', 'applied', 'applied'],
      JSON.stringify(effects.map(({ failure }) => failure))
    );
    assert.equal(state, 'completed');
    assert.deepEqual(notices, []);
  })
);
