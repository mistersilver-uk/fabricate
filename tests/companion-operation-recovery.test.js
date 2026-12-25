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
import { JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS } from '../src/systems/journalRunAuthority.js';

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
 * `probe(real, query)` replaces the executor's probe, and `through(real, run, world)` its runs.
 */
function recoveryWorld(options = {}) {
  const { strategy = 'actorProperty', probe = null, fire = () => {}, userId = 'gm' } = options;
  const world = rewardWorld();
  const hero = makeWorldActor('hero', { system: { currency: { gp: 1 } } });
  const macro = { runs: 0, answers: [] };
  const seams = { ...worldSeams(hero, strategy, macro), ...options.seams };
  const real = createCompanionOperationEffectExecutor({ ...seams, clock: world.clock });
  const executor = (run) => (options.through ? options.through(real, run, world) : real(run));
  executor.probe = probe ? (query) => probe(real, query, world) : real.probe;
  const counts = { passes: 0, runs: 0, claims: 0 };
  withSynchronousHooks(world, (name, document, changes) => {
    if (name === 'createJournalEntryPage' && document.id === CLAIM) counts.claims += 1;
    fire(name, document, changes);
  });
  const readLocalLedger = () => {
    counts.passes += 1;
    return world.ledger;
  };
  const { companion, authority } = world.realm(userId, {
    executor,
    readLocalLedger,
    ...options.realm,
  });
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
const RECOVERY = 'companionRecovery';
const origins = (world) => column(world.ledger.state.reconciliations, 'origin');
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
  const withReceipt = { status: 'uncertain', receipt: { itemUuid: 'Item.iron' } };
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
    ['a landed award probed uncertain with a receipt', { probe: async () => withReceipt }, landed],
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

  const reading = (answer) => ({ realm: { createStore: () => ({ read: async () => answer() }) } });
  const twoAccepted = async ({ world }) => {
    await accept(world, [awardOf('e0', 'iron')]);
    await accept(world, [awardOf('e0', 'iron')], 'SecondOperation1');
  };
  const lostAfterProbe = async (real, query, world) => {
    const answer = await real.probe(query);
    world.pages.delete(CLAIM);
    return answer;
  };
  const unrecorded = async (fixture) => {
    await unlanded(fixture);
    fixture.world.hooks.beforeUpdate = () => [];
  };
  const threw = reading(() => Promise.reject(new Error('read failed')));
  const unread = reading(() => ({ status: 'unavailable' }));
  const failed = ['recovery-failed', 'recovery-failed'];
  const stops = [
    ['when the claim is lost after the probe', { probe: lostAfterProbe }, landed, ['claim-lost']],
    ['and keeps no claim when the settle is not recorded', {}, unrecorded, ['settle-unrecorded']],
    ['and releases the claim after an unexpected throw', threw, twoAccepted, failed],
    ['and ends the pass at an unanswered read', unread, twoAccepted, [], 'blocked'],
  ];
  for (const [label, options, arrange, reasons, again = 'idle'] of stops) {
    it(`stops with nothing written ${label}, remembering the revision only if it was read`, async () => {
      const fixture = recoveryWorld(options);
      const { world, companion, counts } = fixture;
      await arrange(fixture);
      const pages = () => structuredClone([...world.pages.values()]);
      const before = pages();

      const report = await companion.recover();
      assert.deepEqual(column(report.operations, 'reason'), reasons);
      const quiet = ({ settled, continued, recoveryRequired }) =>
        !settled && !continued && !recoveryRequired;
      assert.ok(report.operations.every(quiet));
      assert.deepEqual([pages(), counts.runs], [before, Math.max(reasons.length, 1)]);
      assert.equal((await companion.recover()).status, again);
    });
  }
});

describe('a due macro replay, records left alone and no progress', () => {
  it('never calls an executor crash stuck, releases its claim and tries it exactly once more', async () => {
    let calls = 0;
    const executor = () => {
      // A runaway loses the election, so it ends and fails the count below instead of hanging.
      if (++calls > 4) fixture.world.elect(null);
      assert.fail('crash');
    };
    const fixture = recoveryWorld({ realm: { executor } });
    const { world, companion, counts } = fixture;
    await accept(world, [awardOf('e0', 'iron')]);
    const { operations, stuck } = await companion.recover();
    assert.equal(calls, 2);
    const held = world.pages.has(CLAIM);
    assert.deepEqual([operations[0].reason, stuck, held], ['executor-failed', [], false]);
    assert.deepEqual(origins(world), [RECOVERY, RECOVERY]);
    assert.equal(counts.runs, 2);
    assert.equal((await companion.recover()).status, 'idle');
  });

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
    const pair = [awardOf('e0', 'iron'), awardOf('e1', 'iron')];
    const deciding = [pair[0], [...pair[1], ['d1']]];
    const unevidenced = slot('e1', 'applying', null);
    const mixed = [slot('e0', 'applying', effectEvidence('applying')), unevidenced];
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
      [{ state: 'pending', effectStates: mixed }, { effects: pair }],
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

  it('reports and warns a due replay whose intent changed, and never runs its macro again', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const { world, seams, macro, companion } = await thrownCredit();
    seams.getCurrencyConfig().macros = { ...MACROS, increment: 'Macro.renamed' };
    const record = world.record();

    const report = await companion.recover();
    const stuck = [{ operationId: OPERATION_ID, reason: 'replayIntentChanged' }];
    assert.deepEqual([report.stuck, column(report.operations, 'continued')], [stuck, [false]]);
    assert.deepEqual([world.record(), macro.runs, report.replayed], [record, 1, []]);
    assert.equal(warn.mock.callCount(), 1);
    assert.deepEqual(warn.mock.calls[0].arguments[1].stuck, stuck);
  });

  it('takes work never started before stuck resumed records, and attempts each once per session', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const resolveSystem = (id) => {
      if (id === SYSTEM.id) return SYSTEM;
      throw new Error('system manager unavailable');
    };
    const { world, companion, counts } = recoveryWorld({ seams: { resolveSystem } });
    const [, kind, payload] = awardOf('e0', 'iron', 'copper');
    const effects = [['e0', kind, { ...payload, systemId: 'gone' }]];
    const effectStates = [slot('e0', 'applying', evidenceOf(['applied', 'pending']))];
    const ids = Array.from(
      { length: COMPANION_RECOVERY_PASS_MAX },
      (_, n) => `StuckOperation${10 + n}`
    );
    for (const operationId of ids) {
      store(world, recordWith({ state: 'pending', effectStates }, { operationId, effects }));
    }
    const stored = ids.map((id) => world.record(id));
    await accept(world, [awardOf('e0', 'iron')], 'FreshOperation01');

    const report = await companion.recover();
    assert.equal(world.record('FreshOperation01').state, 'completed');
    const stuck = ids.slice(0, -1).map((operationId) => ({ operationId, reason: 'planThrew' }));
    assert.deepEqual([report.more, report.stuck], [true, stuck]);
    assert.deepEqual(warn.mock.calls[0].arguments[1].stuck, stuck);
    const again = await companion.recover();
    assert.deepEqual(column(again.operations, 'operationId'), ids.slice(-1));
    assert.equal((await companion.recover()).status, 'idle');
    assert.deepEqual(
      ids.map((id) => world.record(id)),
      stored
    );
    assert.equal(counts.runs, COMPANION_RECOVERY_PASS_MAX + 1);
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

  it(
    'lets later checks run after a submission that throws while it holds them',
    { timeout: 10_000 },
    async () => {
      const { world, companion } = recoveryWorld();
      await accept(world, [awardOf('e0', 'iron')]);
      let held;
      const submission = companion.recover.during(async () => {
        held = companion.recover();
        throw new Error('submission failed');
      });
      await assert.rejects(submission, /submission failed/);
      assert.deepEqual([(await held).status, world.record().state], ['deferred', 'completed']);
      assert.equal((await companion.recover()).status, 'idle');
    }
  );

  it('needs a GM User as well as the elected id', async () => {
    const { world, companion, counts } = recoveryWorld();
    await accept(world, [awardOf('e0', 'iron')]);
    world.users.set('gm', { id: 'gm', isGM: false });
    assert.deepEqual([(await companion.recover()).status, counts.passes], ['skipped', 0]);
  });

  it('retries a claim lost before the settle once this browser regains the election, not before', async () => {
    const fixture = recoveryWorld({
      probe: async (real, query, world) => {
        const answer = await real.probe(query);
        world.pages.delete(CLAIM);
        return answer;
      },
    });
    const { world, companion, counts } = fixture;
    await landed(fixture);
    const reasons = async () => column((await companion.recover()).operations, 'reason');
    assert.deepEqual(await reasons(), ['claim-lost']);
    assert.deepEqual(await reasons(), [], 'a check while still elected remembers it');
    world.elect('gm2');
    assert.equal((await companion.recover()).status, 'skipped');
    world.elect('gm');
    assert.deepEqual(await reasons(), ['claim-lost']);
    assert.deepEqual([await reasons(), counts.runs], [[], 2]);
  });

  it('is refused by a retained claim, ends the pass, writes nothing and remembers nothing', async () => {
    const { world, authority, companion, counts } = recoveryWorld();
    await accept(world, [awardOf('e0', 'iron')]);
    await accept(world, [awardOf('e0', 'iron')], 'SecondOperation1');
    const crashed = { requestId: 'crashed', senderId: 'gm', sessionId: 's' };
    await authority.run(crashed, async () => ({ status: 'stopped', recoveryRequired: true }));
    const claimId = world.ledger.state.requests.crashed.claimId;
    const snapshot = () =>
      structuredClone({ pages: [...world.pages.values()], state: world.ledger.state });
    const before = snapshot();

    const { status, reason, operations } = await companion.recover();
    assert.deepEqual([status, reason, operations], ['blocked', 'claim-held', []]);
    assert.deepEqual([snapshot(), counts.runs], [before, 2]);

    assert.equal((await authority.reconcile({ claimId, disposition: 'reconciled' })).success, true);
    assert.deepEqual(origins(world), [undefined], "a GM's entry carries no origin");
    assert.equal((await companion.recover()).status, 'recovered');
    assert.equal(world.record('SecondOperation1').state, 'completed');
    assert.equal(counts.runs, 4);
  });
});

/**
 * A world whose every ledger and page event wakes the check, simulating the hooks, once `armed`;
 * `triggered` holds each check's answer.
 */
function triggeredWorld(options = {}) {
  const triggered = [];
  const fixture = recoveryWorld({
    ...options,
    fire: () => {
      if (fixture.armed) triggered.push(fixture.companion.recover());
    },
  });
  return Object.assign(fixture, { armed: false, triggered });
}

/** The executor's first run goes through `alter(real, run, world)`, and every later one straight. */
function firstRun(alter) {
  let first = true;
  return (real, run, world) => {
    if (!first) return real(run);
    first = false;
    return alter(real, run, world);
  };
}

/** The executor completes the record, then throws: continuing retains the claim. */
async function lateThrow(real, run) {
  await real(run);
  throw new Error('late');
}

const ownReleases = [
  [
    'a claim lost after the intent was stored',
    (real, run) => {
      let call = 0;
      const claimStillHeld = async () => intentOnly(++call);
      return real({ ...run, heldClaim: { ...run.heldClaim, claimStillHeld } });
    },
    ['reviewRequired', 0],
  ],
  [
    'a receipt never recorded',
    (real, run, world) => {
      world.hooks.beforeUpdate = (update) => {
        const key = Object.keys(update).find((path) => path.endsWith('companionOperationRecord'));
        if (update[key].effectStates[0].evidence.subwrites[0].phase !== 'applied') return;
        world.hooks.beforeUpdate = null;
        throw new Error('socket closed');
      };
      return real(run);
    },
    ['completed', 1],
  ],
  ['an executor throw after the record settled', lateThrow, ['completed', 1]],
];

describe('releasing a companion operation claim whose run returned recoveryRequired', () => {
  for (const [label, alter, [state, awards]] of ownReleases) {
    it(`releases ${label} after this browser's own submission, then settles the record`, async () => {
      const fixture = triggeredWorld({ through: firstRun(alter) });
      const { world, hero, companion, authority, triggered } = fixture;
      fixture.armed = true;
      await companion.submit({
        operationId: OPERATION_ID,
        plan: rewardPlan([awardOf('e0', 'iron')]),
      });
      assert.ok(triggered.length > 0, 'the recoveryRequired write woke the check');
      assert.deepEqual(
        new Set(column(await Promise.all(triggered), 'status')),
        new Set(['deferred'])
      );

      assert.deepEqual(origins(world), [RECOVERY]);
      const [submitted, ...recovering] = column(world.requests(), 'status');
      assert.deepEqual([submitted, new Set(recovering).has('processing')], ['reconciled', false]);
      const available = authority.availability().available;
      assert.deepEqual([world.pages.has(CLAIM), available], [false, true]);
      assert.deepEqual([world.record().state, hero.createCalls.length], [state, awards]);
    });
  }

  it('leaves a crashed run processing for a GM, and continues once a GM releases it', async () => {
    const fixture = triggeredWorld();
    const { world, companion, authority, triggered } = fixture;
    await unlanded(fixture);
    world.ledger.state = {
      ...world.ledger.state,
      requests: { crashed: { kind: 'command', operationId: OPERATION_ID, status: 'processing' } },
    };
    const claim = {
      journalRunClaimId: 'crash',
      journalRunRequestId: 'crashed',
      journalRunClaimedAt: 1,
    };
    world.pages.set(CLAIM, { id: CLAIM, flags: { fabricate: claim } });
    fixture.armed = true;

    assert.deepEqual(column([await companion.recover()], 'reason'), ['claim-held']);
    assert.deepEqual([world.pages.has(CLAIM), origins(world)], [true, []]);
    assert.equal(
      (await authority.reconcile({ claimId: 'crash', disposition: 'reconciled' })).success,
      true
    );
    await Promise.all(triggered);
    assert.deepEqual(origins(world), [undefined], 'the GM released it, the pass did not');
    assert.equal(world.record().state, 'reviewRequired');
    assert.equal(subwritesOf(world)[0].failure.reason, UNPROVEN.reason);
  });

  const others = [
    ['a Journal run', { kind: 'command', operationId: 'other', status: 'recoveryRequired' }],
    ['a boot recovery', { kind: 'bootRecovery', operationId: null, status: 'recoveryRequired' }],
    [
      'a run still processing',
      { kind: 'command', operationId: OPERATION_ID, status: 'processing' },
    ],
    ['another claim', { kind: 'command', operationId: OPERATION_ID, status: 'recoveryRequired' }],
  ];
  for (const [label, request] of others) {
    it(`never releases the claim of ${label}`, async () => {
      const { world, companion, authority } = recoveryWorld();
      await accept(world, [awardOf('e0', 'iron')]);
      const claimId = label === 'another claim' ? 'stale' : 'held';
      world.ledger.state = { ...world.ledger.state, requests: { other: { ...request, claimId } } };
      const fabricate = {
        journalRunClaimId: 'held',
        journalRunRequestId: 'other',
        journalRunClaimedAt: 1,
      };
      world.pages.set(CLAIM, { id: CLAIM, flags: { fabricate } });
      authority.reconcile = () => assert.fail('no release is attempted');

      const report = await companion.recover();
      assert.deepEqual([report.status, report.released, origins(world)], ['blocked', [], []]);
      assert.equal(world.pages.has(CLAIM), true);
    });
  }

  const refusals = [
    ['a refusal before any write, retried on the next event', 'queue-timeout', 2],
    ['claim-release-failed, never tried again', 'claim-release-failed', 1],
  ];
  for (const [label, reason, attempts] of refusals) {
    it(`ends the pass at ${label}`, async (t) => {
      t.mock.method(console, 'warn', () => {});
      const fixture = recoveryWorld({ through: firstRun(lateThrow) });
      const { world, companion, authority, counts } = fixture;
      await companion.submit({
        operationId: OPERATION_ID,
        plan: rewardPlan([awardOf('e0', 'iron')]),
      });
      await accept(world, [awardOf('e0', 'iron')], 'SecondOperation1');
      const reconcile = authority.reconcile;
      let calls = 0;
      authority.reconcile = (...args) =>
        ++calls === 1 ? Promise.resolve({ success: false, reason }) : reconcile(...args);

      const report = await companion.recover();
      assert.deepEqual(
        [report.status, report.refusedRelease?.reason, counts.runs],
        ['blocked', reason, 1]
      );
      assert.deepEqual([world.pages.has(CLAIM), origins(world)], [true, []]);
      // Both codes reach the view as the public `claim-held`.
      const refused = { operationId: OPERATION_ID, reason: 'claim-held' };
      assert.deepEqual(companion.recoveryStatus().refusedRelease, refused);
      await companion.recover();
      assert.equal(calls, attempts);
      assert.equal(companion.recoveryStatus().refusedRelease === null, attempts === 2);
      const second = world.record('SecondOperation1').state;
      assert.equal(second, attempts === 2 ? 'completed' : 'accepted');
    });
  }

  it('reports no release when the claim was already gone', async () => {
    const { companion, authority } = recoveryWorld({ through: firstRun(lateThrow) });
    await companion.submit({
      operationId: OPERATION_ID,
      plan: rewardPlan([awardOf('e0', 'iron')]),
    });
    const disposition = 'reconciled';
    authority.reconcile = async () => ({ success: true, disposition, alreadyReleased: true });
    assert.deepEqual((await companion.recover()).released, []);
  });

  it('leaves a claim whose release failed to the reap once its live window has passed', async (t) => {
    t.mock.method(console, 'warn', () => {});
    let failing = false;
    const realm = { releaseFails: () => failing };
    const { world, companion, counts } = recoveryWorld({ through: firstRun(lateThrow), realm });
    await companion.submit({
      operationId: OPERATION_ID,
      plan: rewardPlan([awardOf('e0', 'iron')]),
    });
    await accept(world, [awardOf('e0', 'iron')], 'SecondOperation1');
    failing = true;
    const failed = await companion.recover();
    assert.deepEqual(
      [failed.refusedRelease?.reason, origins(world)],
      ['claim-release-failed', [RECOVERY]]
    );
    failing = false;
    const claims = counts.claims;
    // A record update wakes the check while the claim is still live: it ends there, creating none.
    assert.equal((await companion.recover()).reason, 'claim-held');
    assert.deepEqual([counts.claims, world.record('SecondOperation1').state], [claims, 'accepted']);
    world.passTime(JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    assert.equal((await companion.recover()).status, 'recovered');
    assert.deepEqual(
      [world.pages.has(CLAIM), world.record('SecondOperation1').state],
      [false, 'completed']
    );
  });
});
