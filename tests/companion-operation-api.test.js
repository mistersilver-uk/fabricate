/**
 * The published operation members, booted as production boots (bind at `init`, compose at
 * `ready`) and called through `game.fabricate` against the lab world's run ledger.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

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
