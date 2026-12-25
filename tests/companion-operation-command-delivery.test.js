/** Delivery of GM commands: resends, tabs, lost replies and unconfirmed writes under the claim. */
import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { createCompanionOperationStore } from '../src/systems/companionOperationStore.js';

import {
  MACROS,
  SYSTEM,
  attest,
  award,
  commandWorld,
  credit,
  deliver,
  phases,
  replayWorld,
  retry,
  slot,
  submitted,
  waive,
} from './helpers/companionCommandWorld.js';
import { CLAIM, OPERATION_ID, applyDocumentUpdate } from './helpers/companionRewardWorld.js';
import { TakeActor, coin, takeSeams } from './helpers/pooled-take-fixtures.js';

before(() => mock.method(console, 'error', () => {}));
after(() => mock.restoreAll());

describe('delivery', () => {
  it('answers a resend duplicate and continues it after a throw that followed the write, and a changed command conflicts', async () => {
    let dies = true;
    const createStore = (deps) => {
      const store = createCompanionOperationStore(deps);
      return {
        read: (id) => store.read(id),
        applyCommand: async (id, input) => {
          const answer = await store.applyCommand(id, input);
          if (dies && !(dies = false)) throw new Error('browser closed');
          return answer;
        },
      };
    };
    const { world, gm, hero } = await replayWorld({ createStore });
    const input = waive(world, ['credit']);
    const died = await deliver(gm, 'gm2', input);
    assert.deepEqual([died.response.status, phases(world)], ['unavailable', ['waived', 'pending']]);

    const resent = await deliver(gm, 'gm2', input);
    assert.deepEqual([resent.response.status, resent.response.continued], ['duplicate', true]);
    assert.equal(world.record().state, 'completedWithOmissions');
    assert.equal(hero.items.length, 1);
    const refreshed = await deliver(gm, 'gm2', {
      ...input,
      expectedRevision: world.record().revision,
    });
    assert.equal(refreshed.response.status, 'duplicate');
    const changed = await deliver(gm, 'gm2', { ...input, effectIds: ['later'] });
    assert.deepEqual(
      [changed.response.status, changed.response.reason],
      ['refused', 'command-id-conflict']
    );
    assert.equal(world.record().audit.length, 1);
    assert.deepEqual(world.record().effectStates.filter(({ waiver }) => waiver).length, 1);
  });

  it("serializes two GMs' commands at one revision: one writes, the other is stale", async () => {
    const { world, gm } = await replayWorld();
    const [local, relayed] = await Promise.all([
      gm.command(waive(world, ['credit'])),
      deliver(gm, 'gm2', waive(world, ['later'])),
    ]);
    const stale = [local, relayed.response].find(({ status }) => status === 'stale');
    assert.deepEqual(Object.keys(stale), ['status', 'operationId', 'record']);
    assert.equal(stale.record.revision, world.record().revision);
    assert.equal(world.record().audit.length, 1);
  });

  it('keeps a second tab silent on the same delivery unless the request record answers it', async () => {
    const fixture = await replayWorld();
    const { world, sent, tab } = fixture;
    const [one, two, relayer] = [tab('gm'), tab('gm'), tab('gm2', { timeoutMs: 60_000 })];
    const settled = relayer.command(waive(world, ['credit']));
    const [{ message: request }] = sent;
    sent.length = 0;
    const during = [];
    world.hooks.beforeUpdate = () => {
      world.hooks.beforeUpdate = null;
      const other = { ...request, requestId: 'other-request' };
      during.push(two.handleSocketMessage(other, 'gm2'), one.recover());
    };
    const first = await one.handleSocketMessage(request, 'gm2');
    assert.equal(first.response.status, 'updated');
    assert.equal(await during[0], null, 'silent while the claim is held');
    assert.equal((await during[1]).status, 'deferred', 'a check waits for the command');
    assert.equal(await relayer.handleSocketMessage(request, 'gm2'), null, 'not elected');

    const copy = await two.handleSocketMessage(request, 'gm2');
    assert.deepEqual(copy.response, first.response);
    const replies = sent.filter(({ message }) => message.requestId === request.requestId);
    const accepted = [];
    for (const { userId, message } of replies) {
      accepted.push(await relayer.handleSocketMessage(message, userId));
    }
    assert.deepEqual(accepted, [true, false]);
    assert.deepEqual(await settled, first.response);

    delete world.ledger.state.requests[request.requestId];
    assert.equal(await two.handleSocketMessage(request, 'gm2'), null, 'request-already-applied');
    assert.equal(world.record().audit.length, 1);
  });

  it('keeps the claim of a command whose executor threw, silent to a second tab, until recovery releases it', async () => {
    const fixture = commandWorld();
    const { world, fabricate, systems, tab } = fixture;
    systems.clear();
    await submitted(fixture, [award('award')]);
    systems.set(SYSTEM.id, SYSTEM);
    const [one, two] = [tab('gm'), tab('gm')];
    fabricate.broken = true;
    const input = retry(world, 'award');
    const thrown = await deliver(one, 'gm2', input, 'retained-request');
    assert.deepEqual([thrown.response.status, thrown.response.recoveryRequired], ['updated', true]);
    assert.equal(world.requests().at(-1).status, 'recoveryRequired');
    assert.equal(await deliver(two, 'gm2', input, 'retained-request'), null);

    fabricate.broken = false;
    await one.recover();
    assert.equal(world.ledger.state.reconciliations.at(-1).origin, 'companionRecovery');
    assert.equal(world.pages.has(CLAIM), false);
    assert.equal(world.record().state, 'completed');
  });
});

describe('unconfirmed and lost replies', () => {
  /** A macro credit refused before its intent, repaired, then retried with one page fault. */
  async function unconfirmedWorld(fault) {
    const fixture = commandWorld();
    const { world, config } = fixture;
    const reads = { failing: 0 };
    const createStore = (deps) =>
      createCompanionOperationStore({
        ...deps,
        readAuthoritativeLedger: async (id) =>
          reads.failing-- > 0 ? { status: 'unavailable' } : deps.readAuthoritativeLedger(id),
      });
    Object.assign(config, { spendStrategy: 'macro', macros: { ...MACROS, increment: 'Gone' } });
    await submitted(fixture, [credit('credit')]);
    config.macros.increment = MACROS.increment;
    const late = [];
    world.hooks.beforeUpdate = (update) => {
      world.hooks.beforeUpdate = null;
      fault(update, { world, reads, late });
      throw new Error('acknowledgement lost');
    };
    const gm = fixture.tab('gm', { createStore });
    return { ...fixture, gm, late, answer: await gm.command(retry(world, 'credit')) };
  }

  it('keeps the claim of a command write it cannot confirm, so a late landing pays once', async () => {
    const unread = (update, { reads, late }) => {
      late.push(update);
      reads.failing = 1;
    };
    const { world, gm, macro, late, answer } = await unconfirmedWorld(unread);
    assert.deepEqual(
      [answer.status, answer.reason, answer.recoveryRequired],
      ['unavailable', 'write-unconfirmed', true]
    );
    assert.equal(world.requests().at(-1).status, 'recoveryRequired');
    const blocked = await gm.command(retry(world, 'credit'));
    assert.deepEqual([blocked.status, macro.runs], ['unavailable', 0]);

    applyDocumentUpdate(world.pages.get(OPERATION_ID), late[0]);
    await gm.recover();
    assert.deepEqual([world.record().state, macro.runs], ['completed', 1]);
    assert.equal(world.pages.has(CLAIM), false);
  });

  it('answers a command write that landed before its acknowledgement was lost as stored', async () => {
    const landed = (update, { world }) =>
      applyDocumentUpdate(world.pages.get(OPERATION_ID), update);
    const { world, macro, answer } = await unconfirmedWorld(landed);
    assert.deepEqual([answer.status, answer.continued], ['updated', true]);
    assert.deepEqual(
      [world.record().state, macro.runs, world.pages.has(CLAIM)],
      ['completed', 1, false]
    );
  });

  it('answers a resend with the same command id duplicate when the election moved before the reply', async () => {
    const { world, sent, tab } = await replayWorld();
    const [elected, relayer] = [tab('gm'), tab('gm2', { timeoutMs: 1 })];
    const input = waive(world, ['credit']);
    const settled = relayer.command(input);
    const [{ message: request }] = sent;
    const reply = await elected.handleSocketMessage(request, 'gm2');
    world.elect('gm2');
    assert.equal(await relayer.handleSocketMessage(reply, 'gm'), false);
    assert.equal((await settled).status, 'pending');

    const resent = await relayer.command(input);
    assert.equal(resent.status, 'duplicate');
    assert.deepEqual(
      [world.record().state, world.record().audit.length],
      ['completedWithOmissions', 1]
    );
  });
});

describe('a pooled take', () => {
  it('replans a take that failed whole, then attests a rolled-back take notApplied and retries it once', async () => {
    const fixture = commandWorld();
    const { world, fabricate } = fixture;
    const log = [];
    const sera = new TakeActor('Sera', log, { gp: 5 });
    let payer = null;
    Object.assign(fabricate, {
      _resolveCraftingActor: (id) => (id === sera.id ? payer : null),
      _worldCurrencySeams: () => takeSeams(),
    });
    const debit = sera.update.bind(sera);
    sera.update = async (payload) => {
      const answer = await debit(payload);
      if (log.length === 1) world.elect('gm2');
      return answer;
    };
    const payload = { payerActorIds: [sera.id], costs: [coin(1), coin(2)] };
    const take = ['take', 'pooledHoldingsConsume', payload];
    const gm = await submitted(fixture, [take]);
    assert.equal(slot(world, 'take').evidence.subwrites.length, 0, 'failed whole');

    payer = sera;
    const lost = await gm.command(retry(world, 'take'));
    assert.deepEqual([lost.status, lost.recoveryRequired], ['updated', true]);
    const { phase, failure } = slot(world, 'take').evidence.subwrites[0];
    assert.deepEqual([phase, failure.detail.rolledBack], ['uncertain', true]);
    world.elect('gm');
    assert.equal((await gm.recover()).released.length, 1);

    const attested = await gm.command(attest(world, 'take', 'take', 'notApplied'));
    assert.equal(attested.status, 'updated');
    assert.equal((await gm.command(retry(world, 'take'))).status, 'updated');
    assert.equal(world.record().state, 'completed');
    assert.deepEqual([sera.totalCopper(), log.length], [200, 4], 'taken once, after one give-back');
  });
});
