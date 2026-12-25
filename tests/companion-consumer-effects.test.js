/**
 * The consumer effect kind over the real record, store, executor, Journal run authority, companion
 * authority and recovery pass: a handler is another module's code, so each test drives one of its
 * answers, its absence, or its return after a reload, and counts what it was asked to do.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  COMPANION_CONSUMER_DATA_MAX,
  COMPANION_CONSUMER_RECEIPT_MAX,
  createConsumerEffectRegistry,
} from '../src/systems/companionConsumerEffects.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS } from '../src/systems/journalRunAuthority.js';

import { HERO, SYSTEM, award, waive } from './helpers/companionCommandWorld.js';
import {
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';

const OTHER_ID = 'ZyXwVuTsRqPoNm01';
const APPLIED = Object.freeze({ status: 'applied', receipt: { projected: 2 } });
const DATA = Object.freeze({ rows: [1, 2] });
/** A receipt `levels` objects deep, and one whose shared arrays walk as 64^12 nodes. */
const nested = (levels) => (levels === 0 ? 1 : { a: nested(levels - 1) });
const shared = () => {
  let rows = [];
  for (let level = 0; level < 12; level += 1) rows = Array.from({ length: 64 }, () => rows);
  return { rows };
};
/** Receipts that pass a key check but not the store's own rules, or not its walk budget. */
const HOSTILE = [
  { constructor: 'Projection' },
  { prototype: true },
  JSON.parse('{"__proto__": 1}'),
  nested(16),
  new Map([['a', 1]]),
  { at: new Date(0) },
  { value: NaN },
  shared(),
];
const consumer = (effectId = 'project', version = 1) => [
  effectId,
  'consumerEffect',
  { module: 'premium', handler: 'projection', version, data: structuredClone(DATA) },
];

/**
 * A handler for `version` whose `apply` and `probe` answer from `answers` (an Error is thrown, a
 * function is called), defaulting to applied and uncertain; every call is logged.
 */
function handlerOf({ version = 1, replay, validate = () => true } = {}) {
  const calls = { validate: [], apply: [], probe: [] };
  const answers = { apply: [], probe: [] };
  const answer = async (name, args) => {
    calls[name].push(structuredClone({ data: args.data, marker: args.marker }));
    const next = answers[name].shift() ?? (name === 'apply' ? APPLIED : { status: 'uncertain' });
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(args) : next;
  };
  const entry = {
    module: 'premium',
    handler: 'projection',
    version,
    replay,
    validate: (data) => {
      calls.validate.push(structuredClone(data));
      return validate(data);
    },
    apply: (args) => answer('apply', args),
    probe: (args) => answer('probe', args),
  };
  return { entry, calls, answers };
}

/** One browser over `fixture`'s world: a fresh authority and executor over `registry`. */
function boot(fixture, registry = createConsumerEffectRegistry(), realm = {}) {
  const { world, hero } = fixture;
  const executor = createCompanionOperationEffectExecutor({
    resolveActor: (id) => (id === HERO ? hero : null),
    resolveSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
    resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
    findComponentItems: async (actor, { name }) => actor.items.filter((item) => item.name === name),
    resolveSourceItem: async () => null,
    consumerHandlers: registry,
    clock: world.clock,
  });
  const { companion, authority } = world.realm('gm', { executor, ...realm });
  const counts = { runs: 0 };
  const run = authority.run;
  authority.run = (...args) => {
    counts.runs += 1;
    return run(...args);
  };
  return { registry, executor, companion, counts };
}

function consumerWorld() {
  return { world: rewardWorld(), hero: makeWorldActor(HERO) };
}

const submit = (browser, effects, operationId = OPERATION_ID) =>
  browser.companion.submit({ operationId, plan: rewardPlan(effects) });
const phasesOf = (world) => world.record().effectStates.map(({ phase }) => phase);
const applyOf = (world, index = 0) => world.record().effectStates[index].evidence?.subwrites[0];

/** Fail the write that would record the consumer subwrite as `phase`, once. */
function failOnce(world, index, phase) {
  world.hooks.beforeUpdate = (update) => {
    const key = Object.keys(update).find((path) => path.endsWith('companionOperationRecord'));
    const evidence = key ? update[key].effectStates[index].evidence : null;
    if (evidence?.subwrites[0].phase !== phase) return undefined;
    world.hooks.beforeUpdate = null;
    throw new Error('socket closed');
  };
}

/** Run the executor once outside any authority, `held(call)` deciding each claim check. */
async function stage(fixture, browser, held = () => true) {
  const { record } = await fixture.world.store().read(OPERATION_ID);
  return browser.executor({ record, heldClaim: fixture.world.heldClaim(held) });
}

async function accepted(fixture, effects) {
  const plan = rewardPlan(effects);
  const answer = await fixture.world.store().accept({ operationId: OPERATION_ID, plan });
  assert.equal(answer.status, 'accepted');
}

describe('a consumer effect whose handler is not registered', () => {
  it('stops the walk with nothing written, waiting for its exact triple', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const { world, hero } = fixture;
    const later = handlerOf({ version: 2 });
    const browser = boot(fixture);
    browser.registry.add(later.entry);

    const answer = await submit(browser, [award('first'), consumer(), award('third')]);
    assert.equal(answer.recoveryRequired, undefined);
    assert.deepEqual(phasesOf(world), ['applied', 'pending', 'pending']);
    assert.deepEqual([world.record().state, world.record().outcome], ['pending', null]);
    assert.equal(world.record().effectStates[1].evidence, null);
    assert.deepEqual([hero.createCalls.length, later.calls.apply.length], [1, 0]);

    for (let pass = 0; pass < 2; pass += 1) {
      const report = await browser.companion.recover();
      assert.deepEqual(report.awaitingHandler, [OPERATION_ID]);
      assert.deepEqual([report.status, report.operations.length], ['idle', 0]);
    }
    assert.deepEqual([browser.counts.runs, warn.mock.callCount()], [1, 0], 'only the submission');

    const handler = handlerOf();
    browser.registry.add(handler.entry);
    const report = await browser.companion.recover();
    assert.deepEqual(report.awaitingHandler, []);
    assert.equal(world.record().state, 'completed');
    assert.deepEqual([hero.createCalls.length, handler.calls.apply.length], [2, 1]);
    assert.deepEqual(applyOf(world, 1).receipt, { handlerReceipt: APPLIED.receipt });
    assert.deepEqual(applyOf(world, 1).target, {
      module: 'premium',
      handler: 'projection',
      version: 1,
    });
  });

  it('cannot complete or repeat rewards across a restart, and resumes once registered', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const { world, hero } = fixture;
    await submit(boot(fixture), [award('first'), consumer()]);

    const restarted = boot(fixture);
    await restarted.companion.recover();
    assert.deepEqual([restarted.counts.runs, hero.createCalls.length], [0, 1]);
    assert.equal(world.record().state, 'pending');

    const handler = handlerOf();
    restarted.registry.add(handler.entry);
    await restarted.companion.recover();
    assert.equal(world.record().state, 'completed');
    assert.deepEqual([hero.createCalls.length, handler.calls.apply.length], [1, 1]);
  });

  it('keeps a subwrite left applying as it is, and lets a GM waive it while no handler is here', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const { world } = fixture;
    const first = boot(fixture);
    const handler = handlerOf();
    first.registry.add(handler.entry);
    failOnce(world, 0, 'applied');
    const answer = await submit(first, [consumer(), award('later')]);
    assert.equal(answer.recoveryRequired, true);
    assert.equal(applyOf(world).phase, 'applying');

    world.passTime(JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    const restarted = boot(fixture);
    const report = await restarted.companion.recover();
    assert.deepEqual([report.released.length, report.awaitingHandler], [1, [OPERATION_ID]]);
    assert.deepEqual([applyOf(world).phase, applyOf(world).failure], ['applying', null]);
    assert.deepEqual([handler.calls.apply.length, handler.calls.probe.length], [1, 0]);

    const registered = boot(fixture);
    registered.registry.add(handlerOf().entry);
    const refused = await registered.companion.command(waive(world, ['project']));
    assert.deepEqual([refused.status, refused.reason], ['refused', 'not-waivable']);

    const waived = await restarted.companion.command(waive(world, ['project']));
    assert.equal(waived.status, 'updated');
    assert.equal(world.record().state, 'completedWithOmissions');
    const [entry] = world.record().outcome.effects;
    assert.deepEqual(entry.uncertain, [{ subwriteId: 'apply', failure: null }]);
    assert.equal(fixture.hero.createCalls.length, 1, 'the later effect runs once');
  });
});

describe('apply', () => {
  const wrong = (receipt) => ({ status: 'applied', receipt });
  const cases = [
    ['an applied receipt', APPLIED, 'applied', null],
    [
      'a known failure',
      { status: 'knownFailure', reason: 'slotTaken', detail: { slot: 1 } },
      'knownFailure',
      'slotTaken',
    ],
    ['a throw', new Error('handler failed'), 'uncertain', 'handlerThrew'],
    ['a receipt with a dotted key', wrong({ 'a.b': 1 }), 'uncertain', 'receiptInvalid'],
    ['a receipt with an attestation', wrong({ attestation: 1 }), 'uncertain', 'receiptInvalid'],
    [
      'an oversized receipt',
      wrong({ body: 'x'.repeat(COMPANION_CONSUMER_RECEIPT_MAX) }),
      'uncertain',
      'receiptInvalid',
    ],
    ['a receipt that is not an object', wrong('done'), 'uncertain', 'receiptInvalid'],
    [
      'a known failure without a reason',
      { status: 'knownFailure' },
      'uncertain',
      'handlerIndeterminate',
    ],
    ['any other answer', { status: 'done' }, 'uncertain', 'handlerIndeterminate'],
    ...HOSTILE.map((receipt, index) => [
      `hostile receipt ${index}`,
      wrong(receipt),
      'uncertain',
      'receiptInvalid',
    ]),
    ...['attestedNotApplied', 'recoveryUnproven', 'handlerThrew', 'macroThrew'].map((reason) => [
      `a known failure Core owns (${reason})`,
      { status: 'knownFailure', reason, detail: { attestation: { userId: 'gm' }, prior: {} } },
      'uncertain',
      'handlerIndeterminate',
    ]),
    [
      'a known failure whose detail breaks the rules',
      { status: 'knownFailure', reason: 'slotTaken', detail: { 'a.b': 1 } },
      'uncertain',
      'handlerIndeterminate',
    ],
    [
      'an answer whose getter throws',
      Object.defineProperty({ status: 'applied' }, 'receipt', { get: () => assert.fail('getter') }),
      'uncertain',
      'handlerIndeterminate',
    ],
    ['no answer', () => undefined, 'uncertain', 'handlerIndeterminate'],
  ];
  for (const [label, given, phase, reason] of cases) {
    it(`settles ${label} as ${phase}`, async () => {
      const fixture = consumerWorld();
      const browser = boot(fixture);
      const handler = handlerOf();
      handler.answers.apply.push(given);
      browser.registry.add(handler.entry);
      await accepted(fixture, [consumer()]);
      await stage(fixture, browser);
      const settled = applyOf(fixture.world);
      assert.deepEqual([settled.phase, settled.failure?.reason ?? null], [phase, reason]);
      assert.deepEqual(settled.intent, settled.target);
      assert.equal(handler.calls.apply.length, 1);
    });
  }

  it('settles once: a failed record keeps its attempt count across passes', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf();
    handler.answers.apply.push({ status: 'knownFailure', reason: 'slotTaken' });
    browser.registry.add(handler.entry);
    await submit(browser, [consumer()]);
    await browser.companion.recover();
    await submit(browser, [consumer()]);
    assert.equal(fixture.world.record().state, 'failed');
    assert.equal(handler.calls.apply.length, 1);
  });

  it('fails a payload its handler does not validate, or one that throws, with no apply', async () => {
    for (const [validate, reason] of [
      [() => 'yes', 'invalidPayload'],
      [
        () => {
          throw new Error('bad data');
        },
        'planThrew',
      ],
    ]) {
      const fixture = consumerWorld();
      const browser = boot(fixture);
      const handler = handlerOf({ validate });
      browser.registry.add(handler.entry);
      await accepted(fixture, [consumer()]);
      await stage(fixture, browser);
      const { evidence } = fixture.world.record().effectStates[0];
      assert.deepEqual([evidence.failure.reason, handler.calls.apply.length], [reason, 0]);
    }
  });

  it('refuses data over its cap at submission, and fails a stored one at the walk', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf();
    browser.registry.add(handler.entry);
    const big = { text: 'x'.repeat(COMPANION_CONSUMER_DATA_MAX) };
    const [effectId, kind, payload] = consumer();
    const answer = await submit(browser, [[effectId, kind, { ...payload, data: big }]]);
    assert.deepEqual([answer.status, answer.reason], ['invalidInput', 'data-too-large']);
    assert.equal(fixture.world.record(), null);

    await accepted(fixture, [consumer()]);
    fixture.world.record().plan.effects[0].payload.data = big;
    await stage(fixture, browser);
    const { evidence } = fixture.world.record().effectStates[0];
    assert.deepEqual(
      [evidence.failure.reason, handler.calls.validate.length],
      ['invalidPayload', 0]
    );
  });

  it('never runs apply for an intent the store did not record', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf();
    browser.registry.add(handler.entry);
    await accepted(fixture, [consumer()]);
    fixture.world.hooks.beforeUpdate = () => [];
    const summary = await stage(fixture, browser);
    assert.equal(summary.status, 'stopped');
    assert.equal(handler.calls.apply.length, 0);
  });

  it('persists the answer of an apply that lost the claim, and asks for recovery', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf();
    browser.registry.add(handler.entry);
    await accepted(fixture, [consumer()]);
    const summary = await stage(fixture, browser, (call) => call < 3);
    assert.deepEqual([summary.reason, summary.recoveryRequired], ['claimLost', true]);
    assert.equal(applyOf(fixture.world).phase, 'applied');
  });
});

describe('a receipt proven after the apply', () => {
  const BAD = [
    { attestation: 1 },
    { 'a.b': 1 },
    { body: 'x'.repeat(COMPANION_CONSUMER_RECEIPT_MAX) },
    ...HOSTILE,
  ];

  it('is checked by the recovery probe', async (t) => {
    t.mock.method(console, 'warn', () => {});
    for (const receipt of [...BAD, APPLIED.receipt]) {
      const fixture = consumerWorld();
      const browser = boot(fixture);
      const handler = handlerOf();
      handler.answers.probe.push({ status: 'applied', receipt });
      browser.registry.add(handler.entry);
      failOnce(fixture.world, 0, 'applied');
      await submit(browser, [consumer()]);
      await browser.companion.recover();
      const settled = applyOf(fixture.world);
      const proven = receipt === APPLIED.receipt;
      assert.equal(settled.phase, proven ? 'applied' : 'uncertain');
      assert.equal(settled.failure?.reason ?? null, proven ? null : 'recoveryUnproven');
      assert.equal(handler.calls.apply.length, 1, 'the probe proves; it never applies again');
    }
  });

  it('is checked by the inspection, which answers unavailable for a throw or no handler', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf();
    browser.registry.add(handler.entry);
    handler.answers.apply.push(new Error('handler failed'));
    await accepted(fixture, [consumer()]);
    await stage(fixture, browser);
    const where = { record: fixture.world.record(), effectId: 'project', subwriteId: 'apply' };
    const inspect = (executor) => executor.inspect(structuredClone(where));
    for (const receipt of BAD) {
      handler.answers.probe.push({ status: 'applied', receipt });
      assert.equal((await inspect(browser.executor)).status, 'unproven');
    }
    handler.answers.probe.push(APPLIED);
    assert.deepEqual(await inspect(browser.executor), {
      status: 'landed',
      receipt: { handlerReceipt: APPLIED.receipt },
    });
    handler.answers.probe.push(new Error('probe failed'));
    assert.equal((await inspect(browser.executor)).status, 'unavailable');
    assert.equal((await inspect(boot(fixture).executor)).status, 'unavailable');
  });
});

describe('a handler registered once on throw', () => {
  async function thrown(answers) {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf({ replay: 'onceOnThrow' });
    handler.answers.apply.push(...answers);
    browser.registry.add(handler.entry);
    await submit(browser, [consumer()]);
    assert.equal(applyOf(fixture.world).failure.reason, 'handlerThrew');
    return { ...fixture, browser, handler };
  }

  it('replays a thrown apply once, and only once', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const once = await thrown([new Error('first')]);
    const report = await once.browser.companion.recover();
    assert.deepEqual(report.replayed, [OPERATION_ID]);
    assert.equal(once.world.record().state, 'completed');
    assert.equal(once.handler.calls.apply.length, 2);

    const twice = await thrown([new Error('first'), new Error('second')]);
    await twice.browser.companion.recover();
    await twice.browser.companion.recover();
    assert.equal(twice.world.record().state, 'reviewRequired');
    assert.equal(twice.handler.calls.apply.length, 2);
  });

  it('replays by its stored class after a reload registers it without replay', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = await thrown([new Error('first')]);
    const reloaded = boot(fixture);
    const handler = handlerOf();
    reloaded.registry.add(handler.entry);
    await reloaded.companion.recover();
    assert.equal(fixture.world.record().state, 'completed');
    assert.equal(handler.calls.apply.length, 1);
  });

  it('never replays an interrupted run that stored no error', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf({ replay: 'onceOnThrow' });
    browser.registry.add(handler.entry);
    await accepted(fixture, [consumer()]);
    assert.equal((await stage(fixture, browser, (call) => call < 2)).recoveryRequired, true);
    await browser.companion.recover();
    await browser.companion.recover();
    assert.equal(applyOf(fixture.world).failure.reason, 'recoveryUnproven');
    assert.equal(handler.calls.apply.length, 0);
  });
});

it('hands each handler call its own copy of the data', async () => {
  const fixture = consumerWorld();
  const browser = boot(fixture);
  const handler = handlerOf({
    validate: (data) => {
      data.rows.push(99);
      return true;
    },
  });
  handler.answers.apply.push(({ data }) => {
    data.rows.length = 0;
    return APPLIED;
  });
  browser.registry.add(handler.entry);
  await accepted(fixture, [consumer()]);
  await stage(fixture, browser);
  const where = { record: fixture.world.record(), effectId: 'project', subwriteId: 'apply' };
  await browser.executor.inspect(where);
  assert.deepEqual(handler.calls.apply[0].data, DATA);
  assert.deepEqual(handler.calls.probe[0].data, DATA);
  assert.deepEqual(fixture.world.record().plan.effects[0].payload.data, DATA);
});

describe('a handler that submits from inside apply', () => {
  it('gets an unavailable answer once the queue wait passes, and settles once', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture, undefined, { queueWaitMs: 20 });
    const handler = handlerOf();
    let inner = null;
    handler.answers.apply.push(async () => {
      inner = await submit(browser, [award('nested')], OTHER_ID);
      return APPLIED;
    });
    browser.registry.add(handler.entry);
    await submit(browser, [consumer()]);
    assert.deepEqual([inner.status, inner.reason], ['unavailable', 'queue-timeout']);
    assert.equal(fixture.world.record().state, 'completed');
    assert.equal(handler.calls.apply.length, 1);
  });

  it('queues a second submission made during a slow apply, then accepts it', async () => {
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf();
    let release;
    const slow = new Promise((resolve) => (release = resolve));
    let started;
    const applying = new Promise((resolve) => (started = resolve));
    handler.answers.apply.push(async () => {
      started();
      await slow;
      return APPLIED;
    });
    browser.registry.add(handler.entry);
    const outer = submit(browser, [consumer()]);
    await applying;
    const second = submit(browser, [award('later')], OTHER_ID);
    release();
    assert.equal((await outer).status, 'accepted');
    assert.equal((await second).status, 'accepted');
    assert.equal(fixture.world.record(OTHER_ID).state, 'completed');
    assert.equal(handler.calls.apply.length, 1);
  });
});

describe('a handler that throws or waits', () => {
  it('stores a thrown message as capped text, whatever was thrown', async () => {
    const long = 'x'.repeat(COMPANION_CONSUMER_RECEIPT_MAX + 10);
    const thrown = [{ message: { nested: true } }, Object.create(null), new Error(long)];
    for (const error of thrown) {
      const fixture = consumerWorld();
      const browser = boot(fixture);
      const handler = handlerOf();
      handler.answers.apply.push(() => Promise.reject(error));
      browser.registry.add(handler.entry);
      await accepted(fixture, [consumer()]);
      await stage(fixture, browser);
      const { failure } = applyOf(fixture.world);
      assert.equal(failure.reason, 'handlerThrew');
      assert.equal(typeof failure.detail, 'string');
      assert.ok(failure.detail.length <= COMPANION_CONSUMER_RECEIPT_MAX);
    }
  });

  it('never replays a throw made after the claim was lost', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const browser = boot(fixture);
    const handler = handlerOf({ replay: 'onceOnThrow' });
    handler.answers.apply.push(async ({ claimHeld }) => {
      if (!(await claimHeld())) throw new Error('the claim was lost mid-write');
      return APPLIED;
    });
    browser.registry.add(handler.entry);
    await accepted(fixture, [consumer()]);
    assert.equal((await stage(fixture, browser, (call) => call < 3)).recoveryRequired, true);
    await browser.companion.recover();
    await browser.companion.recover();
    assert.equal(fixture.world.record().state, 'reviewRequired');
    assert.equal(applyOf(fixture.world).failure.reason, 'recoveryUnproven');
    assert.equal(handler.calls.apply.length, 1);
  });

  it('waits with no claim for a due replay whose handler is missing, then resumes it', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const first = boot(fixture);
    const handler = handlerOf({ replay: 'onceOnThrow' });
    handler.answers.apply.push(new Error('first'));
    first.registry.add(handler.entry);
    await submit(first, [consumer()]);
    const reloaded = boot(fixture);
    const report = await reloaded.companion.recover();
    assert.deepEqual(report.awaitingHandler, [OPERATION_ID]);
    assert.deepEqual([reloaded.counts.runs, warn.mock.callCount()], [0, 0]);
    const later = handlerOf({ replay: 'onceOnThrow' });
    reloaded.registry.add(later.entry);
    await reloaded.companion.recover();
    assert.equal(fixture.world.record().state, 'completed');
    assert.equal(later.calls.apply.length, 1);
  });

  it('leaves an applying subwrite unwritten when the probe finds no handler', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const { world } = fixture;
    const first = boot(fixture);
    first.registry.add(handlerOf().entry);
    failOnce(world, 0, 'applied');
    await submit(first, [consumer()]);
    world.passTime(JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    const { executor, registry } = boot(fixture);
    // A local copy that does not show the wait: the record is run and probed under a claim.
    const blind = Object.assign((args) => executor(args), executor, { unregistered: () => [] });
    const revision = world.record().revision;
    const browser = boot(fixture, undefined, { executor: blind });
    await browser.companion.recover();
    assert.deepEqual([applyOf(world).phase, applyOf(world).failure], ['applying', null]);
    assert.equal(world.record().revision, revision);
    const returned = handlerOf();
    returned.answers.probe.push(APPLIED);
    registry.add(returned.entry);
    await browser.companion.recover();
    assert.equal(applyOf(world).phase, 'applied', 'the wait was not remembered');

    const refusing = handlerOf({ validate: () => false });
    refusing.answers.probe.push(APPLIED);
    const where = { record: world.record(), effectId: 'project', subwriteId: 'apply' };
    const registered = boot(fixture);
    registered.registry.add(refusing.entry);
    const proven = await registered.executor.probe(structuredClone(where));
    assert.deepEqual([proven.status, refusing.calls.validate.length], ['applied', 0]);
  });

  it('accepts data at its cap, and completes a waive whose consumer effect is not first', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const fixture = consumerWorld();
    const { world } = fixture;
    const browser = boot(fixture);
    browser.registry.add(handlerOf().entry);
    const [effectId, kind, payload] = consumer();
    const data = { text: 'x'.repeat(COMPANION_CONSUMER_DATA_MAX - '{"text":""}'.length) };
    failOnce(world, 1, 'applied');
    const answer = await submit(browser, [award('first'), [effectId, kind, { ...payload, data }]]);
    assert.equal(answer.status, 'accepted');
    world.passTime(JOURNAL_RUN_CLAIM_LIVE_WINDOW_MS + 1);
    const restarted = boot(fixture);
    await restarted.companion.recover();
    assert.equal(applyOf(world, 1).phase, 'applying');
    const waived = await restarted.companion.command(waive(world, ['project']));
    assert.deepEqual([waived.status, world.record().state], ['updated', 'completedWithOmissions']);
  });
});
