/**
 * The published registration member over this page's registry, the recovery check it wakes once
 * the ready check is issued, and the status view's `awaitingHandler` and unwrapped receipts.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { companionOperationFacade } from '../src/bootstrap/companionOperationFacade.js';
import {
  consumerEffectRegistry,
  createConsumerEffectRegistry,
} from '../src/systems/companionConsumerEffects.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { companionOperationView } from '../src/systems/companionOperationView.js';

import { rewardPlan, rewardWorld } from './helpers/companionRewardWorld.js';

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

/** A `game.fabricate` whose wake counts its calls, or is not yet set when `woken` is null. */
function fabricateOf(woken = { calls: 0 }) {
  const wake = woken && (() => (woken.calls += 1));
  return { ...companionOperationFacade, companionRecoveryWake: wake, woken };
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

describe('registerConsumerEffectHandler', () => {
  it('registers once, keeps the first of a triple, and wakes recovery only for a new one', async () => {
    const fabricate = fabricateOf();
    const first = entryOf();
    const answer = await fabricate.registerConsumerEffectHandler(first);
    assert.deepEqual(Object.keys(answer), ['success', 'outcome', 'message', 'messageData']);
    assert.deepEqual([answer.success, answer.outcome], [true, 'registered']);
    const again = await fabricate.registerConsumerEffectHandler({ ...first, apply: async () => 1 });
    assert.deepEqual([again.success, again.outcome], [false, 'alreadyRegistered']);
    assert.equal(consumerEffectRegistry.get(tripleOf(first)).apply, first.apply);
    assert.equal(fabricate.woken.calls, 1);
  });

  it('refuses a malformed or inactive handler, naming the key, with nothing kept or woken', async () => {
    const throwing = Object.defineProperty(entryOf(), 'probe', {
      enumerable: true,
      get: () => assert.fail('a getter'),
    });
    const { proxy: revoked, revoke } = Proxy.revocable({}, {});
    revoke();
    const { module: _module, ...missing } = entryOf();
    const cases = [
      [null, null],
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
    const fabricate = fabricateOf();
    for (const [input, key] of cases) {
      const answer = await fabricate.registerConsumerEffectHandler(input);
      assert.deepEqual([answer.outcome, answer.messageData], ['invalidHandler', { key }], key);
    }
    const inactive = entryOf({}, 'not-active');
    const refused = await fabricate.registerConsumerEffectHandler(inactive);
    assert.deepEqual([refused.success, refused.outcome], [false, 'moduleInactive']);
    assert.equal(consumerEffectRegistry.get(tripleOf(inactive)), null);
    assert.equal(fabricate.woken.calls, 0);
  });

  it('wakes nothing before the ready check is issued, when the check itself sees the registry', async () => {
    const early = fabricateOf(null);
    const answer = await early.registerConsumerEffectHandler(entryOf());
    assert.equal(answer.outcome, 'registered');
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
    const fabricate = {
      ...companionOperationFacade,
      companionRecoveryWake: () => companion.recover(),
    };
    return { world, companion, fabricate, passes };
  }

  it('coalesces registrations in one tick into at most two passes', async () => {
    const { companion, fabricate, passes } = woken();
    await companion.recover();
    passes.count = 0;
    for (let index = 0; index < 10; index += 1) {
      void fabricate.registerConsumerEffectHandler(entryOf());
    }
    await companion.recover();
    assert.ok(passes.count <= 2 && passes.count >= 1, `${passes.count} passes`);
  });

  it('completes a waiting record in the same drain when its handler registers mid-pass', async () => {
    const { world, companion, fabricate } = woken();
    const later = entryOf();
    const waiting = rewardPlan([consumer('later', later)]);
    await world.store().accept({ operationId: 'WaitingOperati01', plan: waiting });
    const registering = entryOf({
      apply: async () => {
        await fabricate.registerConsumerEffectHandler(later);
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
