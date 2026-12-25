/** GM command rules on a companion operation, through the world bootstrap composes. */
import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { COMPANION_OPERATION_SOCKET_KIND as KIND } from '../src/systems/companionOperationAuthority.js';
import {
  COMPANION_COMMAND_REASON_MAX,
  createCommandUnderClaim,
} from '../src/systems/companionOperationCommands.js';
import {
  COMPANION_COMMAND_AUDIT_MAX,
  observeCompanionOperationRecord,
} from '../src/systems/companionOperationRecord.js';
import { createCompanionOperationStore } from '../src/systems/companionOperationStore.js';

import {
  HERO,
  MACROS,
  SIDE,
  SYSTEM,
  attest,
  award,
  commandWorld,
  credit,
  deliver,
  phases,
  retry,
  slot,
  submitted,
  throwOnCreate,
  waive,
} from './helpers/companionCommandWorld.js';
import { evidenceOf } from './helpers/companionEffectEvidence.js';
import { CLAIM, OPERATION_ID, giveItem, rewardPlan } from './helpers/companionRewardWorld.js';

before(() => mock.method(console, 'error', () => {}));
after(() => mock.restoreAll());

describe('retry', () => {
  it("reruns a credit's failed recipient once, leaving the applied one and the plan byte-equal", async () => {
    const fixture = commandWorld();
    const { world, hero, side } = fixture;
    side.hooks.actorUpdate = () => undefined;
    const gm = await submitted(fixture, [credit('credit', [HERO, SIDE])]);
    const before = world.record();
    assert.deepEqual(
      before.effectStates[0].evidence.subwrites.map(({ phase }) => phase),
      ['applied', 'knownFailure']
    );
    delete side.hooks.actorUpdate;

    const answer = await gm.command(retry(world, 'credit'));
    assert.deepEqual([answer.status, answer.command, answer.continued], ['updated', 'retry', true]);
    const after = world.record();
    assert.equal(after.state, 'completed');
    assert.deepEqual(after.plan, before.plan);
    assert.deepEqual(
      after.effectStates[0].evidence.subwrites[0],
      before.effectStates[0].evidence.subwrites[0]
    );
    assert.deepEqual([hero.updates.length, side.updates.length], [1, 2]);
    assert.equal(side._source.system.currency.gp, 4);
    assert.deepEqual(
      after.audit.map(({ command, userId }) => [command, userId]),
      [['retry', 'gm']]
    );
  });

  it('replans an award that failed whole and a macro credit refused before its intent, once each is repaired', async () => {
    const fixture = commandWorld();
    const { world, hero, config, macro, systems } = fixture;
    systems.clear();
    Object.assign(config, {
      spendStrategy: 'macro',
      macros: { ...MACROS, increment: 'Macro.gone' },
    });
    const gm = await submitted(fixture, [award('award'), credit('credit')]);
    const plan = world.record().plan;
    assert.equal(slot(world, 'award').evidence.failure.reason, 'systemNotFound');

    systems.set(SYSTEM.id, SYSTEM);
    assert.equal((await gm.command(retry(world, 'award'))).status, 'updated');
    assert.deepEqual(phases(world), ['applied', 'knownFailure']);
    assert.equal(slot(world, 'credit').evidence.subwrites[0].intent, null);
    assert.equal(macro.runs, 0);

    config.macros.increment = MACROS.increment;
    assert.equal((await gm.command(retry(world, 'credit'))).status, 'updated');
    assert.equal(world.record().state, 'completed');
    assert.deepEqual([macro.runs, hero.createCalls.length], [1, 1]);
    assert.deepEqual(world.record().plan, plan);
  });

  it('fails a partly applied credit planChanged when its strategy was switched, writing nothing', async () => {
    const fixture = commandWorld();
    const { world, side, config, macro } = fixture;
    side.hooks.actorUpdate = () => undefined;
    const gm = await submitted(fixture, [credit('credit', [HERO, SIDE])]);
    delete side.hooks.actorUpdate;
    const applied = slot(world, 'credit').evidence.subwrites[0];
    config.spendStrategy = 'macro';

    const answer = await gm.command(retry(world, 'credit'));
    assert.deepEqual([answer.status, answer.continued], ['updated', true]);
    const [kept, changed] = slot(world, 'credit').evidence.subwrites;
    assert.deepEqual(kept, applied);
    assert.equal(changed.failure.reason, 'planChanged');
    assert.deepEqual([side.updates.length, macro.runs], [1, 0]);
  });
});

describe('attest', () => {
  it('stores the attestation on a macro credit and the inspection receipt on a landed award', async () => {
    const fixture = commandWorld();
    const { world, config, macro } = fixture;
    config.spendStrategy = 'macro';
    macro.answers.push(new Error('macro failed'));
    const effects = [award('award'), credit('credit'), award('third', { systemId: 'extra' })];
    const gm = await submitted(fixture, effects);
    const { receipt } = slot(world, 'award').evidence.subwrites[0];
    rewrite(world, (record) => {
      const [stored] = record.effectStates[0].evidence.subwrites;
      Object.assign(stored, {
        phase: 'uncertain',
        receipt: null,
        failure: { reason: 'recoveryUnproven', detail: null },
      });
      record.effectStates[0].phase = 'reviewRequired';
    });

    const credited = await gm.command(attest(world, 'credit', 'r0', 'applied'));
    assert.deepEqual([credited.status, credited.continued], ['updated', false]);
    const attested = slot(world, 'credit').evidence.subwrites[0].receipt;
    assert.deepEqual(Object.keys(attested), ['attestation', 'prior']);
    assert.equal(attested.attestation.userId, 'gm');
    assert.equal(attested.prior.reason, 'macroThrew');

    const awarded = await gm.command(attest(world, 'award', 'r0.a0', 'applied'));
    assert.deepEqual([awarded.status, world.record().state], ['updated', 'failed']);
    fixture.systems.set('extra', SYSTEM);
    assert.equal((await gm.command(retry(world, 'third'))).status, 'updated');
    const record = world.record();
    assert.equal(record.state, 'completed');
    assert.deepEqual(record.effectStates[0].evidence.subwrites[0].receipt, receipt);
    assert.deepEqual(
      record.audit.map(({ reason }) => reason),
      [null, 'Checked the sheet', null]
    );
    assert.deepEqual(record.outcome.effects[1].subwrites, [
      { subwriteId: 'r0', receipt: attested },
    ]);
    assert.equal(macro.runs, 1, 'an attested credit is never replayed');
  });

  it('attests an unproven award notApplied, and a retry then writes it once', async () => {
    const fixture = commandWorld();
    const { world, hero } = fixture;
    throwOnCreate(hero);
    const gm = await submitted(fixture, [award('award')]);
    assert.equal(world.record().state, 'reviewRequired');

    const attested = await gm.command(attest(world, 'award', 'r0.a0', 'notApplied'));
    assert.deepEqual([attested.status, world.record().state], ['updated', 'failed']);
    const { failure } = slot(world, 'award').evidence.subwrites[0];
    assert.equal(failure.reason, 'attestedNotApplied');

    assert.equal((await gm.command(retry(world, 'award'))).status, 'updated');
    const record = world.record();
    assert.equal(record.state, 'completed');
    assert.deepEqual([hero.createCalls.length, hero.items.length], [2, 1]);
    assert.deepEqual(record.audit[1].discarded, [
      {
        effectId: 'award',
        subwriteId: 'r0.a0',
        reason: 'attestedNotApplied',
        attestation: failure.detail.attestation,
      },
    ]);
  });
});

/** Replace the stored record with `change` applied to a copy, as a valid record. */
function rewrite(world, change) {
  const record = structuredClone(world.record());
  change(record);
  const flags = {
    fabricate: { companionOperationRecord: observeCompanionOperationRecord(record) },
  };
  world.pages.set(OPERATION_ID, { id: OPERATION_ID, _id: OPERATION_ID, flags });
}

describe('refusals', () => {
  /** `first` applied, `award` waived uncertain, `later` uncertain on the side actor. */
  async function blockedWorld() {
    const fixture = commandWorld();
    const { world, hero, side } = fixture;
    hero.hooks.create = () => {
      if (hero.createCalls.length === 2) throw new Error('socket closed');
    };
    throwOnCreate(side);
    const effects = [award('first'), award('award'), award('later', { actorId: SIDE })];
    const gm = await submitted(fixture, effects);
    const waived = await gm.command(waive(world, ['award']));
    assert.deepEqual(
      [waived.status, phases(world)],
      ['updated', ['applied', 'waived', 'reviewRequired']]
    );
    return { ...fixture, gm };
  }

  it('refuses each with no write, and a read or a recovery check after it writes nothing', async () => {
    const fixture = await blockedWorld();
    const { world, side, gm, writes, fabricate } = fixture;
    const marker = { operationId: OPERATION_ID, effectId: 'later', subwriteId: 'r0.a0' };
    const flags = { fabricate: { companionEffect: marker } };
    giveItem(side, { name: 'later', system: { quantity: 5 }, flags });
    const cases = [
      ['proven-applied', () => attest(world, 'later', 'r0.a0', 'notApplied')],
      ['not-uncertain', () => attest(world, 'first', 'r0.a0', 'applied')],
      ['not-uncertain', () => attest(world, 'award', 'r0.a0', 'applied')],
      ['not-known-failure', () => retry(world, 'later')],
      ['not-waivable', () => waive(world, ['later', 'first'])],
      ['not-waivable', () => waive(world, ['award'])],
      ['unknown-effect', () => retry(world, 'missing')],
      ['probe-unavailable', () => attest(world, 'later', 'r0.a0', 'notApplied'), true],
    ];
    const { revision } = world.record();
    const count = writes.length;
    for (const [reason, input, broken = false] of cases) {
      fabricate.broken = broken;
      const resolved = fabricate.resolved;
      const answer = await gm.command(input());
      fabricate.broken = false;
      assert.deepEqual([answer.status, answer.reason], ['refused', reason], reason);
      assert.equal(answer.record.revision, revision);
      if (reason === 'not-uncertain') assert.equal(fabricate.resolved, resolved, 'no inspection');
    }
    fabricate.onResolve = () => world.pages.delete(CLAIM);
    const lost = await gm.command(attest(world, 'later', 'r0.a0', 'applied'));
    fabricate.onResolve = null;
    assert.deepEqual([lost.status, lost.reason], ['unavailable', 'claim-lost']);
    assert.equal((await world.store().read(OPERATION_ID)).status, 'found');
    await gm.recover();
    assert.deepEqual([writes.length, world.record().revision], [count, revision]);
    assert.equal(world.record().audit.length, 1);
  });

  it('refuses the 33rd retry or attest as audit-full, and a waive after it still writes', async () => {
    const fixture = commandWorld();
    const { world, hero, writes } = fixture;
    hero.hooks.create = () => [];
    const gm = await submitted(fixture, [award('award')]);
    for (let index = 0; index < COMPANION_COMMAND_AUDIT_MAX; index += 1) {
      assert.equal((await gm.command(retry(world, 'award'))).status, 'updated');
    }
    const count = writes.length;
    const capped = await gm.command(retry(world, 'award'));
    assert.deepEqual(
      [capped.status, capped.reason, writes.length],
      ['refused', 'audit-full', count]
    );

    assert.equal((await gm.command(waive(world, ['award']))).status, 'updated');
    assert.equal(world.record().state, 'completedWithOmissions');
    assert.equal(world.record().audit.length, COMPANION_COMMAND_AUDIT_MAX + 1);
  });
});

describe('waive', () => {
  it('lets the effect after a waived one run, and records the waiver and what stayed uncertain', async () => {
    const fixture = commandWorld();
    const { world, hero, side } = fixture;
    throwOnCreate(side);
    const gm = await submitted(fixture, [
      award('first'),
      award('blocked', { actorId: SIDE }),
      credit('third'),
    ]);
    const blocked = slot(world, 'blocked').evidence;

    const answer = await gm.command(waive(world, ['blocked']));
    assert.deepEqual([answer.status, answer.continued], ['updated', true]);
    const record = world.record();
    assert.equal(record.state, 'completedWithOmissions');
    assert.equal(hero._source.system.currency.gp, 4);
    assert.deepEqual(slot(world, 'blocked').evidence, blocked);
    const [first, waived, third] = record.outcome.effects;
    assert.deepEqual(Object.keys(first), ['effectId', 'kind', 'subwrites']);
    assert.deepEqual(Object.keys(third), ['effectId', 'kind', 'subwrites']);
    assert.deepEqual(waived.waiver, {
      userId: 'gm',
      at: record.audit[0].at,
      reason: 'Paid by hand',
    });
    assert.deepEqual(waived.uncertain, [
      { subwriteId: 'r0.a0', failure: blocked.subwrites[0].failure },
    ]);
  });

  it('never runs the macro of a waived credit that was due a replay', async () => {
    const fixture = commandWorld();
    const { world, config, macro } = fixture;
    config.spendStrategy = 'macro';
    macro.answers.push(new Error('macro failed'));
    const gm = await submitted(fixture, [credit('credit'), award('later')]);
    fixture.systems.clear();
    assert.equal((await gm.command(waive(world, ['credit']))).status, 'updated');
    await gm.recover();
    assert.deepEqual([world.record().state, macro.runs], ['failed', 1]);
    fixture.systems.set(SYSTEM.id, SYSTEM);
    assert.equal((await gm.command(retry(world, 'later'))).status, 'updated');
    assert.deepEqual([world.record().state, macro.runs], ['completedWithOmissions', 1]);
  });

  it('abandons a failed, a decision-gated and a resumable applying effect in one waive, writing nothing to the world', async () => {
    const fixture = commandWorld();
    const { world, hero } = fixture;
    const effects = [
      award('failed', { systemId: 'gone' }),
      award('resumable'),
      award('gated', { decisions: ['d1'] }),
    ];
    // A plan declaring a decision is refused at submission, so this one is staged as stored.
    const plan = rewardPlan(effects, ['d1']);
    await world.store().accept({ operationId: OPERATION_ID, plan });
    const { record: accepted } = await world.store().read(OPERATION_ID);
    await fixture.executor({ record: accepted, heldClaim: world.heldClaim() });
    const gm = fixture.tab('gm');
    rewrite(world, (record) => {
      const evidence = evidenceOf(['applied', 'pending']);
      record.effectStates[1] = { effectId: 'resumable', phase: 'applying', evidence, waiver: null };
    });
    const touched = [hero.createCalls.length, hero.updates.length];

    const answer = await gm.command(waive(world, ['failed', 'resumable', 'gated']));
    assert.deepEqual([answer.status, world.record().state], ['updated', 'completedWithOmissions']);
    assert.deepEqual([hero.createCalls.length, hero.updates.length], touched);
  });
});

describe('input', () => {
  it('refuses a non-GM before any read, and audits the attested sender', async () => {
    const fixture = commandWorld();
    const { world, systems, tab } = fixture;
    systems.clear();
    await submitted(fixture, [award('award')]);
    let stores = 0;
    const createStore = (deps) => ((stores += 1), createCompanionOperationStore(deps));
    const gm = tab('gm', { createStore });
    const requests = world.requests().length;
    for (const answer of [
      (await deliver(gm, 'player', retry(world, 'award'))).response,
      await tab('player').command(retry(world, 'award')),
    ]) {
      assert.deepEqual([answer.status, answer.reason], ['refused', 'gm-required']);
    }
    assert.deepEqual([stores, world.requests().length], [0, requests]);

    const audited = await deliver(gm, 'gm2', retry(world, 'award'), 'audited-request');
    assert.equal(audited.response.status, 'updated');
    const [entry] = world.record().audit;
    assert.deepEqual([entry.userId, entry.requestId], ['gm2', 'audited-request']);
  });

  it('fails closed on a missing or malformed inspection, and maps every store answer', async () => {
    const fixture = commandWorld();
    const { world, hero, executor, writes, tab } = fixture;
    throwOnCreate(hero);
    await submitted(fixture, [award('award')]);
    const inspecting = (inspect) =>
      tab('gm', { executor: Object.assign(executor.bind(), { inspect }) });
    const forged = async () => ({ status: 'landed', receipt: { '-=item': 1 } });
    const cases = [
      [undefined, 'notApplied', 'probe-unavailable'],
      [async () => null, 'notApplied', 'probe-unavailable'],
      [async () => ({ status: 7 }), 'notApplied', 'probe-unavailable'],
      [async () => ({ status: 'recalled' }), 'notApplied', 'probe-unavailable'],
      [forged, 'applied', 'invalid-transition'],
    ];
    const count = writes.length;
    for (const [inspect, attested, reason] of cases) {
      const answer = await inspecting(inspect).command(attest(world, 'award', 'r0.a0', attested));
      assert.deepEqual([answer.status, answer.reason], ['refused', reason], reason);
    }
    assert.equal(writes.length, count);

    const elsewhere = { ...retry(world, 'award'), operationId: 'OtherOperation01' };
    assert.equal((await tab('gm').command(elsewhere)).status, 'notFound');
    const input = retry(world, 'award');
    world.pages.get(OPERATION_ID).flags.fabricate.companionOperationRecord = { recordVersion: 9 };
    assert.equal((await tab('gm').command(input)).status, 'invalidStored');
    const unclaimed = await createCommandUnderClaim({})(
      { input: { operationId: OPERATION_ID } },
      {}
    );
    assert.deepEqual(
      [unclaimed.status, unclaimed.reason],
      ['unavailable', 'claim-context-unavailable']
    );
  });

  it('answers a missing, extra or invalid key invalidInput with nothing written', async () => {
    const fixture = commandWorld();
    const { world, writes, tab } = fixture;
    fixture.systems.clear();
    const gm = await submitted(fixture, [award('award')]);
    const { effectId: _omitted, ...missing } = retry(world, 'award');
    const long = {
      ...waive(world, ['award']),
      reason: 'x'.repeat(COMPANION_COMMAND_REASON_MAX + 1),
    };
    const payloads = [
      missing,
      { ...retry(world, 'award'), note: 'extra' },
      { ...retry(world, 'award'), plan: world.record().plan },
      { ...retry(world, 'award'), payload: {} },
      { ...retry(world, 'award'), userId: 'gm2' },
      { ...retry(world, 'award'), commandId: 'short' },
      { ...waive(world, ['award', 'award']) },
      { ...attest(world, 'award', 'r0.a0', 'maybe') },
      { ...retry(world, 'award'), expectedRevision: -1 },
      long,
    ];
    const count = writes.length;
    for (const payload of payloads) {
      assert.equal((await deliver(gm, 'gm2', payload)).response.status, 'invalidInput');
      assert.equal((await gm.command(payload)).status, 'invalidInput');
    }
    const longRequest = await deliver(gm, 'gm2', retry(world, 'award'), 'r'.repeat(65));
    assert.equal(longRequest.response.status, 'invalidInput');
    assert.equal(writes.length, count);

    const operationId = 'OtherOperation01';
    const plan = world.record().plan;
    const relayed = fixture.sent.length;
    for (const browser of [gm, tab('gm2')]) {
      assert.equal((await browser.command({ operationId, plan })).status, 'invalidInput');
    }
    assert.equal(fixture.sent.length, relayed, 'nothing relayed');
    void tab('gm2', { timeoutMs: 1 }).command({ ...retry(world, 'award'), kind: 'other' });
    assert.equal(fixture.sent.at(-1).message.kind, KIND.REQUEST);
    const submission = { ...retry(world, 'award'), operationId, requestId: 'r', sessionId: 's' };
    assert.equal((await tab('gm').handleSubmission(submission, 'gm')).status, 'invalidInput');
    assert.equal(world.pages.has(operationId), false);
  });
});
