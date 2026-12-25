/**
 * The published registration member over this page's registry, the recovery check it wakes once
 * the ready check is issued, and the status view's `awaitingHandler` and unwrapped receipts.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  companionOperationFacade,
  setConsumerRegistrationWake,
} from '../src/bootstrap/companionOperationFacade.js';
import {
  consumerEffectRegistry,
  createConsumerEffectRegistry,
} from '../src/systems/companionConsumerEffects.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { companionOperationView } from '../src/systems/companionOperationView.js';

import { rewardPlan, rewardWorld } from './helpers/companionRewardWorld.js';
import { HOSTILE_THROWS } from './helpers/hostileThrows.js';

const ACTIVE = 'registration-test';
let triples = 0;
/** A valid registration for a fresh triple of `module`, with `fields` over its defaults. */
const entryOf = (fields = {}, module = ACTIVE) => ({
  module,
  handler: `handler-${++triples}`,
  version: 1,
  validate: () => true,
  apply: async () => ({ status: 'applied', receipt: { done: true } }),
  probe: async () => ({ status: 'uncertain' }),
  ...fields,
});
const tripleOf = ({ module, handler, version }) => ({ module, handler, version });
const consumer = (effectId, entry) => [
  effectId,
  'consumerEffect',
  { ...tripleOf(entry), data: {} },
];

// Detached from `game.fabricate`, as a caller may hold it.
const register = companionOperationFacade.registerConsumerEffectHandler;

/** Set a wake that counts its calls. */
function wakeCounter() {
  const woken = { calls: 0 };
  setConsumerRegistrationWake(() => {
    woken.calls += 1;
  });
  return woken;
}

let saved;
before(() => {
  saved = globalThis.game;
  const modules = { get: (id) => ({ active: id === ACTIVE }) };
  Object.assign(globalThis, { game: { modules, user: { isGM: false } } });
});
after(() => {
  Object.assign(globalThis, { game: saved });
});
afterEach(() => setConsumerRegistrationWake(null));

describe('registerConsumerEffectHandler', () => {
  it('registers once, keeps the first of a triple, and wakes recovery only for a new one', async () => {
    const woken = wakeCounter();
    const first = entryOf();
    const answer = await register(first);
    assert.deepEqual(Object.keys(answer), ['success', 'outcome', 'message', 'messageData']);
    assert.deepEqual([answer.success, answer.outcome], [true, 'registered']);
    const again = await register({ ...first, apply: async () => 1 });
    assert.deepEqual([again.success, again.outcome], [false, 'alreadyRegistered']);
    assert.equal(consumerEffectRegistry.get(tripleOf(first)).apply, first.apply);
    assert.equal(woken.calls, 1);
  });

  it('refuses a malformed or inactive handler, naming the key, with nothing kept or woken', async () => {
    const throwing = Object.defineProperty(entryOf(), 'probe', {
      enumerable: true,
      get: () => assert.fail('a getter'),
    });
    const { proxy: revoked, revoke } = Proxy.revocable({}, {});
    revoke();
    const { module: _module, ...missing } = entryOf();
    const { validate, apply, probe, ...fields } = entryOf();
    const instance = Object.assign(new (class {})(), fields);
    Object.assign(Object.getPrototypeOf(instance), { validate, apply, probe });
    const cases = [
      [null, null],
      [instance, null],
      [revoked, null],
      [{ ...entryOf(), callSite: 'gmAction' }, 'callSite'],
      [missing, 'module'],
      [entryOf({ handler: 'x'.repeat(65) }), 'handler'],
      [entryOf({ version: 0 }), 'version'],
      [entryOf({ version: 1.5 }), 'version'],
      [entryOf({ validate: true }), 'validate'],
      [entryOf({ apply: undefined }), 'apply'],
      [throwing, 'probe'],
      [entryOf({ replay: 'always' }), 'replay'],
    ];
    const woken = wakeCounter();
    for (const [input, key] of cases) {
      const answer = await register(input);
      assert.deepEqual([answer.outcome, answer.messageData], ['invalidHandler', { key }], key);
    }
    const inactive = entryOf({}, 'not-active');
    const refused = await register(inactive);
    assert.deepEqual([refused.success, refused.outcome], [false, 'moduleInactive']);
    assert.equal(consumerEffectRegistry.get(tripleOf(inactive)), null);
    assert.equal(consumerEffectRegistry.get(tripleOf(fields)), null, 'no instance is kept');
    assert.equal(woken.calls, 0);
  });

  it('answers registered and keeps the handler whatever the wake throws', async () => {
    for (const [label, thrown] of HOSTILE_THROWS) {
      setConsumerRegistrationWake(() => {
        throw thrown();
      });
      const entry = entryOf();
      assert.equal((await register(entry)).outcome, 'registered', label);
      assert.equal(consumerEffectRegistry.get(tripleOf(entry)).apply, entry.apply, label);
    }
  });
});

describe('the wake', () => {
  /** A GM realm over the page registry whose wake runs the real recovery check. */
  function woken() {
    const world = rewardWorld();
    const executor = createCompanionOperationEffectExecutor({
      consumerHandlers: consumerEffectRegistry,
      clock: world.clock,
    });
    const passes = { count: 0 };
    const readLocalLedger = () => ((passes.count += 1), world.ledger);
    const { companion } = world.realm('gm', { executor, readLocalLedger });
    // As the ready hooks set it: the check starts on a later microtask.
    setConsumerRegistrationWake(() => {
      void Promise.resolve().then(() => companion.recover());
    });
    return { world, companion, passes };
  }

  it('coalesces registrations in one tick into at most two passes', async () => {
    const { passes } = woken();
    for (let index = 0; index < 10; index += 1) void register(entryOf());
    for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setImmediate(resolve));
    assert.ok(passes.count <= 2 && passes.count >= 1, `${passes.count} passes`);
  });

  it('completes a waiting record in the same drain when its handler registers mid-pass', async () => {
    const { world, companion } = woken();
    const later = entryOf();
    const waiting = rewardPlan([consumer('later', later)]);
    await world.store().accept({ operationId: 'WaitingOperati01', plan: waiting });
    const registering = entryOf({
      apply: async () => {
        await register(later);
        return { status: 'applied', receipt: { done: true } };
      },
    });
    consumerEffectRegistry.add(registering);
    const plan = rewardPlan([consumer('first', registering)]);
    await world.store().accept({ operationId: 'RegisteringOp001', plan });
    await companion.recover();
    assert.equal(world.record('RegisteringOp001').state, 'completed');
    assert.equal(world.record('WaitingOperati01').state, 'completed');
  });
});

describe('the status view of a consumer effect', () => {
  it('awaits a handler only while unfinished and unregistered, and unwraps its receipt', async () => {
    const world = rewardWorld();
    const registry = createConsumerEffectRegistry();
    const entry = entryOf({ apply: async () => ({ status: 'applied', receipt: { slot: 3 } }) });
    const failing = entryOf({ apply: async () => ({ status: 'knownFailure', reason: 'full' }) });
    const plan = rewardPlan([
      consumer('done', entry),
      consumer('failed', failing),
      consumer('next', entryOf()),
    ]);
    await world.store().accept({ operationId: 'ViewOperation001', plan });
    const view = (handlers = registry) =>
      companionOperationView(world.record('ViewOperation001'), {}, handlers);
    assert.deepEqual(
      view().effects.map(({ awaitingHandler }) => awaitingHandler),
      [true, true, true]
    );

    registry.add(entry);
    registry.add(failing);
    const executor = createCompanionOperationEffectExecutor({
      consumerHandlers: registry,
      clock: world.clock,
    });
    const { record } = await world.store().read('ViewOperation001');
    await executor({ record, heldClaim: world.heldClaim(() => true) });
    // With no handler here, only the unfinished effect waits.
    const { effects } = view(createConsumerEffectRegistry());
    assert.deepEqual(
      effects.map(({ phase, awaitingHandler }) => [phase, awaitingHandler]),
      [
        ['applied', false],
        ['knownFailure', false],
        ['pending', true],
      ]
    );
    assert.deepEqual(effects[0].subwrites[0].receipt, { slot: 3 });
  });
});
