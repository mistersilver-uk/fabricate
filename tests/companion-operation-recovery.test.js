/**
 * The companion recovery pass over the real record, store, effect executor, Journal run authority
 * and companion authority, on a ledger whose hooks fire inside each write. Records are staged as
 * a lost claim or an interrupted run leaves them, then the pass runs as the ready check runs it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import {
  createCompanionOperationRecord,
  observeCompanionOperationRecord,
} from '../src/systems/companionOperationRecord.js';
import { COMPANION_RECOVERY_PASS_MAX } from '../src/systems/companionOperationRecovery.js';

import { effectEvidence, evidenceOf, subwrite } from './helpers/companionEffectEvidence.js';
import {
  CLAIM,
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';
import { withSynchronousHooks } from './helpers/replicatedJournalAuthority.js';

const SYSTEM = Object.freeze({ id: 'sys-1', name: 'Test System' });
const GOLD = { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp' };
const MACROS = { canAfford: 'Macro.afford', decrement: 'Macro.dec', increment: 'Macro.inc' };
const UNPROVEN = { reason: 'recoveryUnproven', detail: null };

const awardOf = (effectId, ...ids) => {
  const awards = ids.map((componentId) => ({ componentId, quantity: 2 }));
  return [
    effectId,
    'componentAward',
    { systemId: SYSTEM.id, recipients: [{ actorId: 'hero', awards }] },
  ];
};
const CREDIT = [
  'e0',
  'currencyCredit',
  { unitId: 'gp', recipients: [{ actorId: 'hero', amount: 3 }] },
];
const cost = { type: 'component', systemId: SYSTEM.id, componentId: 'iron', quantity: 1 };
const TAKE = ['e0', 'pooledHoldingsConsume', { payerActorIds: ['hero'], costs: [cost] }];

/** The world seams every kind reads; a `strategy` other than `actorProperty` brings its own. */
function worldSeams(hero, strategy, macro) {
  const config = { spendStrategy: strategy, units: [{ ...GOLD, contains: [] }], macros: MACROS };
  return {
    resolveActor: (id) => (id === hero.id ? hero : null),
    resolveSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
    resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
    findComponentItems: async (actor, { name }) => actor.items.filter((item) => item.name === name),
    resolveSourceItem: async () => null,
    getCurrencyConfig: () => config,
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
    actorInventoryCoinSpender: { refund: async () => ({ valid: false, wroteNothing: true }) },
    resolveMacro: async () => ({ type: 'script', command: 'return true;' }),
    runMacro: async () => {
      macro.runs += 1;
      const answer = macro.answers.shift() ?? true;
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

/**
 * The elected GM's browser over a hooked world. `counts.passes` is one per local-copy read, so one
 * per pass; `counts.runs` the runs the authority was asked for; `counts.claims` the claim pages.
 * `probe(real, query)` replaces the executor's probe.
 */
function recoveryWorld(options = {}) {
  const { strategy = 'actorProperty', probe = null, fire = () => {}, userId = 'gm' } = options;
  const world = rewardWorld();
  const hero = makeWorldActor('hero', { system: { currency: { gp: 1 } } });
  const macro = { runs: 0, answers: [] };
  const seams = { ...worldSeams(hero, strategy, macro), ...options.seams };
  const real = createCompanionOperationEffectExecutor({ ...seams, clock: world.clock });
  const executor = (run) => real(run);
  executor.probe = probe ? (query) => probe(real, query) : real.probe;
  const counts = { passes: 0, runs: 0, claims: 0 };
  withSynchronousHooks(world, (name, document, changes) => {
    if (name === 'createJournalEntryPage' && document.id === CLAIM) counts.claims += 1;
    fire(name, document, changes);
  });
  const readLocalLedger = () => {
    counts.passes += 1;
    return world.ledger;
  };
  const { companion, authority } = world.realm(userId, { executor, readLocalLedger });
  const run = authority.run;
  authority.run = (...args) => {
    counts.runs += 1;
    return run(...args);
  };
  return { world, hero, macro, seams, real, companion, authority, counts };
}

function store(world, record) {
  const flags = { fabricate: { companionOperationRecord: structuredClone(record) } };
  world.pages.set(record.operationId, { id: record.operationId, _id: record.operationId, flags });
}

async function accept(world, effects, operationId = OPERATION_ID) {
  const plan = rewardPlan(effects);
  assert.equal((await world.store().accept({ operationId, plan })).status, 'accepted');
  return plan;
}

/** Run the executor outside any authority claim, `held(call)` deciding each claim check. */
async function stage({ world, real }, held = () => true) {
  const { record } = await world.store().read(OPERATION_ID);
  return real({ record, heldClaim: world.heldClaim(held) });
}

/** The claim is lost right after the intent is stored, before the world write. */
const intentOnly = (call) => call < 2;

/** The award lands, and its `applied` settlement is never recorded. */
async function landedUnrecorded(fixture) {
  fixture.world.hooks.beforeUpdate = (update) => {
    const key = Object.keys(update).find((path) => path.endsWith('companionOperationRecord'));
    const [first] = update[key].effectStates[0].evidence.subwrites;
    if (first.phase === 'applied') throw new Error('socket closed');
  };
  const summary = await stage(fixture);
  fixture.world.hooks.beforeUpdate = null;
  assert.equal(summary.reason, 'receiptUnrecorded');
}

/** An accepted award whose claim was lost right after its intent was stored. */
async function unlanded(fixture) {
  await accept(fixture.world, [awardOf('e0', 'iron')]);
  assert.equal((await stage(fixture, intentOnly)).recoveryRequired, true);
}

async function landed(fixture) {
  await accept(fixture.world, [awardOf('e0', 'iron')]);
  await landedUnrecorded(fixture);
}

/** A macro credit whose Increment macro threw, left for review and due a replay. */
async function thrownCredit() {
  const fixture = recoveryWorld({ strategy: 'macro' });
  fixture.macro.answers.push(new Error('macro failed'));
  await fixture.companion.submit({ operationId: OPERATION_ID, plan: rewardPlan([CREDIT]) });
  assert.equal(subwritesOf(fixture.world)[0].failure.reason, 'macroThrew');
  return fixture;
}

const column = (list, key) => list.map((entry) => entry[key]);
const subwritesOf = (world, index = 0) => world.record().effectStates[index].evidence.subwrites;

/** A stored record over `effects`, at revision 1 unless `fields` says otherwise. */
function recordWith(
  fields,
  { operationId = OPERATION_ID, effects = [awardOf('e0', 'iron')], decisions = [] } = {}
) {
  const initial = createCompanionOperationRecord(
    { operationId, plan: rewardPlan(effects, decisions) },
    400
  );
  return observeCompanionOperationRecord({ ...initial, revision: 1, updatedAt: 450, ...fields });
}

const slot = (effectId, phase, evidence) => ({ effectId, phase, evidence, waiver: null });

/** An `applying` effect whose one subwrite was left applying, for a kind no probe can prove. */
function applyingRecord([effectId, kind, payload], replayClass, subwriteId, target) {
  const subwrites = [subwrite('applying', subwriteId, { target })];
  const evidence = { ...evidenceOf(['applying'], replayClass), subwrites };
  return recordWith(
    { state: 'pending', effectStates: [slot(effectId, 'applying', evidence)] },
    { effects: [[effectId, kind, payload]] }
  );
}

describe('a pass over work never started or a subwrite left applying', () => {
  it('completes an accepted record once, and a second check does no I/O', async () => {
    const { world, hero, companion, counts } = recoveryWorld();
    await accept(world, [awardOf('e0', 'iron')]);

    const report = await companion.recover();
    assert.deepEqual(
      [report.status, ...column(report.operations, 'continued')],
      ['recovered', true]
    );
    assert.equal(world.record().state, 'completed');
    assert.deepEqual([hero.createCalls.length, counts.runs], [1, 1]);
    assert.equal(world.pages.has(CLAIM), false, 'the pass retains no claim');
    const claims = counts.claims;

    const again = await companion.recover();
    assert.equal(again.status, 'idle');
    assert.deepEqual([hero.createCalls.length, counts.runs, counts.claims], [1, 1, claims]);
  });

  it('settles applied with the probe receipt when the award landed, then runs its sibling', async () => {
    const fixture = recoveryWorld();
    const { world, hero, companion } = fixture;
    await accept(world, [awardOf('e0', 'iron', 'copper')]);
    await landedUnrecorded(fixture);
    assert.deepEqual(column(subwritesOf(world), 'phase'), ['applying', 'pending']);

    const report = await companion.recover();
    assert.deepEqual(column(report.operations, 'settled'), ['applied']);
    const [iron, copper] = hero.items;
    assert.deepEqual(subwritesOf(world)[0].receipt, {
      itemUuid: iron.uuid,
      placed: 2,
      stacked: false,
    });
    assert.equal(world.record().state, 'completed');
    assert.deepEqual(
      hero.createCalls.map(([data]) => data.name),
      [iron.name, copper.name],
      'the landed award is not created again'
    );
  });

  const hand =
    (effect, replayClass, subwriteId, target) =>
    ({ world }) =>
      store(world, applyingRecord(effect, replayClass, subwriteId, target));
  const actor = { actorUuid: 'Actor.hero' };
  const unproven = [
    ['an award that never landed', {}, unlanded],
    [
      'an actorInventory credit',
      { strategy: 'actorInventory' },
      hand(CREDIT, 'structuredObserved', 'r0', actor),
    ],
    ['a macro credit', { strategy: 'macro' }, hand(CREDIT, 'opaqueMacro', 'r0', actor)],
    ['a pooled take', {}, hand(TAKE, 'structuredObserved', 'take', { actorUuids: ['Actor.hero'] })],
    [
      'a landed award whose probe rejects',
      { probe: () => Promise.reject(new Error('down')) },
      landed,
    ],
  ];
  for (const [label, options, arrange] of unproven) {
    it(`settles ${label} uncertain as recoveryUnproven, and nothing runs it again`, async () => {
      const fixture = recoveryWorld(options);
      const { world, hero, macro, companion, counts } = fixture;
      await arrange(fixture);
      const writes = () => [hero.createCalls.length, hero.updates.length, macro.runs];
      const before = writes();

      const report = await companion.recover();
      assert.deepEqual(column(report.operations, 'settled'), ['uncertain']);
      const settled = subwritesOf(world).find(({ failure }) => failure?.reason === UNPROVEN.reason);
      assert.deepEqual([settled.phase, settled.failure], ['uncertain', UNPROVEN]);
      assert.equal(world.record().state, 'reviewRequired');
      assert.deepEqual(writes(), before, 'recovery writes nothing to the world');

      const record = world.record();
      assert.equal((await companion.recover()).status, 'idle');
      const resubmitted = await companion.submit({ operationId: OPERATION_ID, plan: record.plan });
      assert.deepEqual([resubmitted.status, resubmitted.continued], ['duplicate', false]);
      assert.deepEqual(world.record(), record);
      assert.deepEqual(writes(), before);
      assert.equal(counts.runs, 2, 'the pass and the resubmission, and nothing else');
    });
  }

  it('stops with nothing written when the claim is lost after the probe', async () => {
    const fixture = recoveryWorld({
      probe: async (real, query) => {
        const answer = await real.probe(query);
        fixture.world.pages.delete(CLAIM);
        return answer;
      },
    });
    const { world, companion } = fixture;
    await landed(fixture);
    const record = world.record();

    const report = await companion.recover();
    assert.deepEqual(column(report.operations, 'reason'), ['claim-lost']);
    assert.deepEqual(world.record(), record);
  });

  it('stops, keeps no claim and remembers the revision when the settle is not recorded', async () => {
    const fixture = recoveryWorld();
    const { world, companion, counts } = fixture;
    await unlanded(fixture);
    const record = world.record();
    world.hooks.beforeUpdate = () => [];

    const report = await companion.recover();
    const [{ settled, continued, reason, recoveryRequired }] = report.operations;
    const stopped = [settled, continued, reason, recoveryRequired];
    assert.deepEqual(stopped, [null, false, 'settle-unrecorded', undefined]);
    assert.deepEqual(world.record(), record);
    assert.equal(world.pages.has(CLAIM), false);

    assert.equal((await companion.recover()).status, 'idle');
    assert.equal(counts.runs, 1);
  });
});

describe('a due macro replay, records left alone and no progress', () => {
  it('replays a thrown macro credit once, and reports it', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const { world, macro, companion } = await thrownCredit();

    const report = await companion.recover();
    assert.deepEqual(report.replayed, [OPERATION_ID]);
    assert.equal(world.record().state, 'completed');
    assert.equal(macro.runs, 2);
    assert.equal(warn.mock.callCount(), 1);
  });

  it('settles a replayed subwrite left applying as unproven, keeping its one replay', async () => {
    const fixture = await thrownCredit();
    const { world, macro, companion } = fixture;
    assert.equal((await stage(fixture, intentOnly)).recoveryRequired, true);
    assert.equal(subwritesOf(world)[0].replays.length, 1);

    const report = await companion.recover();
    const [replayed] = subwritesOf(world);
    assert.deepEqual(
      [replayed.phase, replayed.failure, replayed.replays.length],
      ['uncertain', UNPROVEN, 1]
    );
    assert.deepEqual(report.replayed, []);
    assert.equal(macro.runs, 1, 'the macro never runs again');
    assert.equal((await companion.recover()).status, 'idle');
  });

  it('runs, claims and writes nothing for them, reporting invalid evidence and warning once', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const { world, companion, counts } = recoveryWorld();
    const id = (n) => `LeftAloneOp0000${n}`;
    const applied = slot('e0', 'applied', effectEvidence('applied'));
    const completed = { state: 'completed', effectStates: [applied], outcome: { effects: [] } };
    const evidenced = (state, phase) => ({
      state,
      effectStates: [slot('e0', phase, effectEvidence(phase))],
    });
    const deciding = [awardOf('e0', 'iron'), [...awardOf('e1', 'iron'), ['d1']]];
    const awaiting = [applied, slot('e1', 'pending', null)];
    const records = [
      [evidenced('failed', 'knownFailure')],
      [evidenced('reviewRequired', 'reviewRequired')],
      [completed],
      [{ ...completed, archive: { hiddenAt: 460, hiddenBy: 'gm' } }],
      [
        { state: 'awaitingDecision', effectStates: awaiting },
        { effects: deciding, decisions: ['d1'] },
      ],
      [{ state: 'pending', effectStates: [slot('e0', 'applying', null)] }],
    ].map(([fields, options], n) => recordWith(fields, { operationId: id(n + 1), ...options }));
    for (const record of records) store(world, record);
    store(world, { operationId: id(7), state: 'pending' });
    const pages = structuredClone([...world.pages.values()]);

    const report = await companion.recover();
    assert.equal(report.status, 'idle');
    assert.deepEqual(report.invalidStored, [id(7)]);
    assert.deepEqual([counts.runs, counts.claims], [0, 0]);
    assert.deepEqual(structuredClone([...world.pages.values()]), pages);
    assert.equal(warn.mock.callCount(), 1);
    assert.deepEqual(warn.mock.calls[0].arguments[1].inFlight, [id(6)]);

    assert.equal((await companion.recover()).status, 'idle');
    assert.equal(warn.mock.callCount(), 1, 'each is warned once per session');
  });

  it('attempts a resumed planThrew record once per session', async () => {
    const resolveSystem = () => {
      throw new Error('system manager unavailable');
    };
    const { world, companion, counts } = recoveryWorld({ seams: { resolveSystem } });
    const evidence = evidenceOf(['applied', 'pending']);
    const effectStates = [slot('e0', 'applying', evidence)];
    const effects = [awardOf('e0', 'iron', 'copper')];
    store(world, recordWith({ state: 'pending', effectStates }, { effects }));
    const record = world.record();

    assert.equal((await companion.recover()).status, 'recovered');
    assert.deepEqual(world.record(), record);
    assert.equal((await companion.recover()).status, 'idle');
    assert.equal(counts.runs, 1);
  });
});

describe('the bound, the turns and the election', () => {
  it('takes the oldest sixteen actionable records and warns about the rest', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const { world, companion, counts } = recoveryWorld();
    const ids = Array.from({ length: 20 }, (_, n) => `BoundOperation${10 + n}`);
    for (const [n, operationId] of [...ids.entries()].toReversed()) {
      const plan = rewardPlan([awardOf('e0', 'iron')]);
      store(world, createCompanionOperationRecord({ operationId, plan }, 100 + n));
    }

    const report = await companion.recover();
    const taken = column(report.operations, 'operationId');
    assert.deepEqual(taken, ids.slice(0, COMPANION_RECOVERY_PASS_MAX));
    assert.deepEqual([report.more, counts.runs, warn.mock.callCount()], [true, 16, 1]);
  });

  it('marks one rerun for every trigger during a pass, and runs it after that turn', async () => {
    const triggered = [];
    const fixture = recoveryWorld({
      fire: (name) => {
        if (name === 'updateJournalEntryPage') triggered.push(fixture.companion.recover());
      },
    });
    const { world, companion, counts } = fixture;
    await accept(world, [awardOf('e0', 'iron')]);

    const report = await companion.recover();
    assert.equal(report.status, 'recovered');
    assert.ok(triggered.length > 1, 'the run wrote the record more than once');
    const statuses = new Set(column(await Promise.all(triggered), 'status'));
    assert.deepEqual(statuses, new Set(['deferred']));
    assert.equal(counts.passes, 2, 'one pass and exactly one rerun');
    assert.equal(counts.runs, 1);
  });

  it("runs only on the browser of Foundry's elected GM User", async () => {
    for (const userId of ['player', 'gm2']) {
      const { world, companion, counts } = recoveryWorld({ userId });
      await accept(world, [awardOf('e0', 'iron')]);
      assert.equal((await companion.recover()).status, 'skipped');
      assert.deepEqual([counts.passes, counts.runs], [0, 0]);
      world.elect(userId);
      const elected = await companion.recover();
      assert.equal(elected.status, userId === 'gm2' ? 'recovered' : 'skipped');
    }
  });

  it('is refused by a retained claim, writes nothing and remembers nothing', async () => {
    const { world, authority, companion, counts } = recoveryWorld();
    await accept(world, [awardOf('e0', 'iron')]);
    const crashed = { requestId: 'crashed', senderId: 'gm', sessionId: 's' };
    await authority.run(crashed, async () => ({ status: 'stopped', recoveryRequired: true }));
    const claimId = world.ledger.state.requests.crashed.claimId;
    const snapshot = () =>
      structuredClone({ pages: [...world.pages.values()], state: world.ledger.state });
    const before = snapshot();

    const { status, reason, operations } = await companion.recover();
    assert.deepEqual([status, reason, operations], ['blocked', 'claim-held', []]);
    assert.deepEqual(snapshot(), before);

    assert.equal((await authority.reconcile({ claimId, disposition: 'reconciled' })).success, true);
    assert.equal((await companion.recover()).status, 'recovered');
    assert.equal(world.record().state, 'completed');
    assert.equal(counts.runs, 3);
  });
});
